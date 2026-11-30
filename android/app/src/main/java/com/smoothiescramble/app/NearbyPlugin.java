package com.smoothiescramble.app;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.system.Os;
import android.system.OsConstants;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Devices on the same Wi-Fi finding each other and passing short lines of text, with no internet. One device
 * hosts; the others find it by its announcement on the network and connect to it. It speaks the same way as the
 * iPhone and iPad app: the same service name, and one line of text for each message.
 */
@CapacitorPlugin(name = "Nearby")
public class NearbyPlugin extends Plugin {

    private static final String SERVICE = "_smoothierace._tcp";
    /** A line longer than this is not one of ours: whoever sent it is dropped. */
    private static final int LONGEST_LINE = 64 * 1024;
    private static final int CONNECT_WAIT = 8000;
    /** A device that has taken nothing in for this long has gone, in milliseconds. */
    private static final int SILENCE = 5000;
    /** More lines than this waiting to go to one device, and it is not listening any more. */
    private static final int MOST_WAITING = 300;

    private static final class Peer {

        final Socket socket;
        /** Lines go out one at a time, in order, without holding anyone else up if this device is slow. */
        final ExecutorService out = Executors.newSingleThreadExecutor();
        final AtomicInteger waiting = new AtomicInteger();

        Peer(Socket socket) {
            this.socket = socket;
        }

        void close() {
            out.shutdownNow();
            try {
                socket.close();
            } catch (IOException ignored) {}
        }
    }

    /** Everything below runs on this one thread, apart from the waiting on sockets. */
    private final ExecutorService queue = Executors.newSingleThreadExecutor();
    private NsdManager nsd;
    private ServerSocket server;
    private NsdManager.RegistrationListener announcing;
    private NsdManager.DiscoveryListener looking;
    private final Map<String, NsdServiceInfo> found = new LinkedHashMap<>();
    private final Map<String, Peer> peers = new HashMap<>();
    /** Goes up each time everything is stopped, so an answer that comes back late knows it is late. */
    private int session = 0;

    @Override
    public void load() {
        nsd = (NsdManager) getContext().getSystemService(Context.NSD_SERVICE);
    }

    @Override
    protected void handleOnDestroy() {
        queue.execute(this::stop);
    }

    @PluginMethod
    public void host(PluginCall call) {
        String name = call.getString("name", "Player");
        queue.execute(() -> {
            stop();
            int mine = session;
            try {
                ServerSocket listening = new ServerSocket(0);
                server = listening;
                new Thread(() -> accept(listening, mine)).start();

                NsdServiceInfo info = new NsdServiceInfo();
                info.setServiceName(name);
                info.setServiceType(SERVICE);
                info.setPort(listening.getLocalPort());
                announcing = new NsdManager.RegistrationListener() {
                    @Override
                    public void onRegistrationFailed(NsdServiceInfo service, int error) {
                        queue.execute(() -> {
                            if (mine == session) fail();
                        });
                    }

                    @Override
                    public void onUnregistrationFailed(NsdServiceInfo service, int error) {}

                    @Override
                    public void onServiceRegistered(NsdServiceInfo service) {}

                    @Override
                    public void onServiceUnregistered(NsdServiceInfo service) {}
                };
                nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, announcing);
                call.resolve();
            } catch (Exception error) {
                stop();
                call.reject(String.valueOf(error.getMessage()));
            }
        });
    }

    private void accept(ServerSocket listening, int mine) {
        while (true) {
            try {
                Socket socket = listening.accept();
                queue.execute(() -> {
                    if (mine == session) adopt(socket, UUID.randomUUID().toString());
                    else close(socket);
                });
            } catch (IOException closed) {
                return;
            }
        }
    }

    @PluginMethod
    public void browse(PluginCall call) {
        queue.execute(() -> {
            stop();
            int mine = session;
            looking = new NsdManager.DiscoveryListener() {
                @Override
                public void onStartDiscoveryFailed(String type, int error) {
                    queue.execute(() -> {
                        if (mine != session) return;
                        // It never started, so there is nothing to stop.
                        looking = null;
                        fail();
                    });
                }

                @Override
                public void onStopDiscoveryFailed(String type, int error) {}

                @Override
                public void onDiscoveryStarted(String type) {}

                @Override
                public void onDiscoveryStopped(String type) {}

                @Override
                public void onServiceFound(NsdServiceInfo service) {
                    queue.execute(() -> {
                        if (mine != session) return;
                        found.put(service.getServiceName(), service);
                        hosts();
                    });
                }

                @Override
                public void onServiceLost(NsdServiceInfo service) {
                    queue.execute(() -> {
                        if (mine != session) return;
                        found.remove(service.getServiceName());
                        hosts();
                    });
                }
            };
            try {
                nsd.discoverServices(SERVICE, NsdManager.PROTOCOL_DNS_SD, looking);
                call.resolve();
            } catch (Exception error) {
                looking = null;
                call.reject(String.valueOf(error.getMessage()));
            }
        });
    }

    private void hosts() {
        JSArray hosts = new JSArray();
        for (String name : found.keySet()) hosts.put(new JSObject().put("id", name).put("name", name));
        notifyListeners("hosts", new JSObject().put("hosts", hosts));
    }

    @PluginMethod
    public void join(PluginCall call) {
        String id = call.getString("id", "");
        queue.execute(() -> {
            NsdServiceInfo service = found.get(id);
            if (service == null) {
                call.reject("That game has gone");
                return;
            }
            stopLooking();
            int mine = session;
            call.resolve();
            // Where the game is on the network is asked for only now, and may not be answered.
            try {
                nsd.resolveService(
                    service,
                    new NsdManager.ResolveListener() {
                        @Override
                        public void onResolveFailed(NsdServiceInfo info, int error) {
                            queue.execute(() -> {
                                if (mine == session) gone("host");
                            });
                        }

                        @Override
                        public void onServiceResolved(NsdServiceInfo info) {
                            new Thread(() -> connect(info, mine)).start();
                        }
                    }
                );
            } catch (Exception error) {
                gone("host");
            }
        });
    }

    /** Every way to reach a game, the plain kind of address first: the other kind cannot always be connected to. */
    private static List<InetAddress> addresses(NsdServiceInfo info) {
        List<InetAddress> all = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) all.addAll(info.getHostAddresses());
        else if (info.getHost() != null) all.add(info.getHost());
        List<InetAddress> sorted = new ArrayList<>();
        for (InetAddress each : all) if (each instanceof Inet4Address) sorted.add(each);
        for (InetAddress each : all) if (!(each instanceof Inet4Address)) sorted.add(each);
        return sorted;
    }

    private void connect(NsdServiceInfo info, int mine) {
        for (InetAddress address : addresses(info)) {
            Socket socket = new Socket();
            try {
                socket.connect(new InetSocketAddress(address, info.getPort()), CONNECT_WAIT);
                queue.execute(() -> {
                    if (mine == session) adopt(socket, "host");
                    else close(socket);
                });
                return;
            } catch (IOException error) {
                close(socket);
            }
        }
        queue.execute(() -> {
            if (mine == session) gone("host");
        });
    }

    @PluginMethod
    public void send(PluginCall call) {
        String text = call.getString("text");
        if (text == null) {
            call.reject("Nothing to send");
            return;
        }
        byte[] line = (text.replace("\n", " ") + "\n").getBytes(StandardCharsets.UTF_8);
        String to = call.getString("to");
        queue.execute(() -> {
            for (Map.Entry<String, Peer> each : new ArrayList<>(peers.entrySet())) {
                if (to != null && !to.equals(each.getKey())) continue;
                String id = each.getKey();
                Peer peer = each.getValue();
                if (peer.waiting.incrementAndGet() > MOST_WAITING) {
                    drop(id, peer);
                    continue;
                }
                peer.out.execute(() -> {
                    try {
                        peer.socket.getOutputStream().write(line);
                        peer.waiting.decrementAndGet();
                    } catch (IOException error) {
                        queue.execute(() -> drop(id, peer));
                    }
                });
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void leave(PluginCall call) {
        queue.execute(() -> {
            stop();
            call.resolve();
        });
    }

    private void stopLooking() {
        if (looking != null) {
            try {
                nsd.stopServiceDiscovery(looking);
            } catch (Exception ignored) {}
            looking = null;
        }
    }

    /** Stop hosting, looking and talking. Nothing is announced: whoever asked knows. */
    private void stop() {
        session++;
        if (announcing != null) {
            try {
                nsd.unregisterService(announcing);
            } catch (Exception ignored) {}
            announcing = null;
        }
        if (server != null) {
            try {
                server.close();
            } catch (IOException ignored) {}
            server = null;
        }
        stopLooking();
        found.clear();
        ArrayList<Peer> old = new ArrayList<>(peers.values());
        peers.clear();
        for (Peer peer : old) peer.close();
    }

    private void adopt(Socket socket, String id) {
        try {
            // Positions are small and frequent: send each at once.
            socket.setTcpNoDelay(true);
            socket.setKeepAlive(true);
        } catch (IOException ignored) {}
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) quickToNotice(socket);
        Peer peer = new Peer(socket);
        peers.put(id, peer);
        notifyListeners("peer", new JSObject().put("id", id).put("joined", true));
        new Thread(() -> receive(peer, id)).start();
    }

    /**
     * Notice within seconds, not hours, when the other end has gone without saying so: while lines are being sent,
     * by their going unanswered; while nothing is, by asking after two quiet seconds and then each second.
     */
    private static void quickToNotice(Socket socket) {
        // Linux's own numbers for how soon to ask, how often and how many times: Android has no names for them.
        final int idle = 4, interval = 5, count = 6;
        try (ParcelFileDescriptor descriptor = ParcelFileDescriptor.fromSocket(socket)) {
            Os.setsockoptInt(descriptor.getFileDescriptor(), OsConstants.IPPROTO_TCP, OsConstants.TCP_USER_TIMEOUT, SILENCE);
            Os.setsockoptInt(descriptor.getFileDescriptor(), OsConstants.IPPROTO_TCP, idle, 2);
            Os.setsockoptInt(descriptor.getFileDescriptor(), OsConstants.IPPROTO_TCP, interval, 1);
            Os.setsockoptInt(descriptor.getFileDescriptor(), OsConstants.IPPROTO_TCP, count, 3);
        } catch (Throwable ignored) {}
    }

    private void gone(String id) {
        notifyListeners("peer", new JSObject().put("id", id).put("joined", false));
    }

    private void drop(String id, Peer peer) {
        if (peers.get(id) != peer) return;
        peers.remove(id);
        peer.close();
        gone(id);
    }

    private void receive(Peer peer, String id) {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        byte[] chunk = new byte[16 * 1024];
        try {
            InputStream in = peer.socket.getInputStream();
            int count;
            while ((count = in.read(chunk)) >= 0) {
                for (int i = 0; i < count; i++) {
                    if (chunk[i] != '\n') {
                        line.write(chunk[i]);
                        continue;
                    }
                    String text = new String(line.toByteArray(), StandardCharsets.UTF_8);
                    line.reset();
                    if (text.isEmpty()) continue;
                    queue.execute(() -> {
                        if (peers.get(id) == peer) notifyListeners("message", new JSObject().put("from", id).put("text", text));
                    });
                }
                if (line.size() > LONGEST_LINE) break;
            }
        } catch (IOException ignored) {}
        queue.execute(() -> drop(id, peer));
    }

    private void fail() {
        stop();
        notifyListeners("failed", new JSObject().put("why", "error"));
    }

    private static void close(Socket socket) {
        try {
            socket.close();
        } catch (IOException ignored) {}
    }
}
