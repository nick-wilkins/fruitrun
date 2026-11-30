package com.smoothiescramble.app;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * The one thing for sale: the unlock for races, cups and playing together. Everything is checked on the device
 * by Google Play; nothing is sent anywhere else.
 */
@CapacitorPlugin(name = "Store")
public class StorePlugin extends Plugin implements PurchasesUpdatedListener {

    private static final String PRODUCT_ID = "races_unlock";
    private static final String LOCKED_KEY = "tester.locked";

    /** Only a debug build. Nothing sent to Google Play has the switch. */
    private static final boolean IS_TESTER = BuildConfig.DEBUG;

    private interface Answer<T> {
        void done(@Nullable T value, @Nullable String error);
    }

    private BillingClient client;
    private boolean connecting = false;
    private final List<Runnable> waiting = new ArrayList<>();
    /** The purchase the grown-up is in the middle of, answered when Google Play's sheet closes. */
    private PluginCall buying;

    @Override
    public void load() {
        client = BillingClient.newBuilder(getContext())
            .setListener(this)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection()
            .build();
        connected(() -> {});
    }

    @Override
    protected void handleOnDestroy() {
        client.endConnection();
    }

    private SharedPreferences settings() {
        return getContext().getSharedPreferences("store", Context.MODE_PRIVATE);
    }

    /** A tester has asked to play as if the unlock were not owned. It can only ever shut the unlock, never open it. */
    private boolean testerLocked() {
        return IS_TESTER && settings().getBoolean(LOCKED_KEY, false);
    }

    private void testerLocked(boolean locked) {
        settings().edit().putBoolean(LOCKED_KEY, locked).apply();
    }

    /** Run `then` once Google Play has answered, whether it said yes or no: a call made after a no fails by itself. */
    private synchronized void connected(Runnable then) {
        if (client.isReady()) {
            then.run();
            return;
        }
        waiting.add(then);
        if (connecting) return;
        connecting = true;
        client.startConnection(
            new BillingClientStateListener() {
                @Override
                public void onBillingSetupFinished(@NonNull BillingResult result) {
                    release();
                }

                @Override
                public void onBillingServiceDisconnected() {
                    release();
                }
            }
        );
    }

    private void release() {
        List<Runnable> ready;
        synchronized (this) {
            connecting = false;
            ready = new ArrayList<>(waiting);
            waiting.clear();
        }
        for (Runnable each : ready) each.run();
    }

    private static boolean ok(BillingResult result) {
        return result.getResponseCode() == BillingClient.BillingResponseCode.OK;
    }

    private static String why(BillingResult result) {
        String message = result.getDebugMessage();
        return message.isEmpty() ? "Google Play could not be reached (" + result.getResponseCode() + ")" : message;
    }

    /** Google Play refunds a purchase that is not acknowledged within three days. */
    private void acknowledge(Purchase purchase) {
        if (purchase.isAcknowledged()) return;
        client.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.getPurchaseToken()).build(), (result) -> {});
    }

    private static boolean bought(Purchase purchase) {
        return purchase.getProducts().contains(PRODUCT_ID) && purchase.getPurchaseState() == Purchase.PurchaseState.PURCHASED;
    }

    /** What this Google account owns, as Google Play has it on the device. A refund takes it away again. */
    private void isOwned(Answer<Boolean> answer) {
        connected(() ->
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) -> {
                    if (!ok(result)) {
                        answer.done(null, why(result));
                        return;
                    }
                    boolean owned = false;
                    for (Purchase purchase : purchases) {
                        if (!bought(purchase)) continue;
                        acknowledge(purchase);
                        owned = true;
                    }
                    answer.done(owned && !testerLocked(), null);
                }
            )
        );
    }

    private void find(Answer<ProductDetails> answer) {
        QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
            .setProductId(PRODUCT_ID)
            .setProductType(BillingClient.ProductType.INAPP)
            .build();
        connected(() ->
            client.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(product)).build(),
                (result, found) -> {
                    if (!ok(result)) answer.done(null, why(result));
                    else if (found.getProductDetailsList().isEmpty()) answer.done(null, "The unlock is not in the store");
                    else answer.done(found.getProductDetailsList().get(0), null);
                }
            )
        );
    }

    private static JSObject owned(boolean owned) {
        return new JSObject().put("owned", owned);
    }

    private static JSObject outcome(String outcome) {
        return new JSObject().put("outcome", outcome);
    }

    @PluginMethod
    public void product(PluginCall call) {
        find((product, error) -> {
            ProductDetails.OneTimePurchaseOfferDetails offer = product == null ? null : product.getOneTimePurchaseOfferDetails();
            if (offer == null) call.reject(error == null ? "The unlock is not in the store" : error);
            else call.resolve(new JSObject().put("price", offer.getFormattedPrice()));
        });
    }

    @PluginMethod
    public void owned(PluginCall call) {
        isOwned((owned, error) -> {
            if (owned == null) call.reject(error);
            else call.resolve(owned(owned));
        });
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        find((product, error) -> {
            if (product == null) {
                call.reject(error);
                return;
            }
            BillingFlowParams.ProductDetailsParams item = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(product).build();
            BillingFlowParams flow = BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(item)).build();
            getActivity().runOnUiThread(() -> {
                synchronized (this) {
                    // A second tap while Google Play's sheet is on its way must not take the first one's answer.
                    if (buying != null) {
                        call.resolve(outcome("failed"));
                        return;
                    }
                    buying = call;
                }
                BillingResult started = client.launchBillingFlow(getActivity(), flow);
                if (!ok(started)) onPurchasesUpdated(started, null);
            });
        });
    }

    /**
     * The end of a purchase made here, and also purchases approved later by a grown-up or paid for later in a
     * shop: those arrive with nobody waiting, and are passed on as a change.
     */
    @Override
    public void onPurchasesUpdated(@NonNull BillingResult result, @Nullable List<Purchase> purchases) {
        PluginCall call;
        synchronized (this) {
            call = buying;
            buying = null;
        }
        int code = result.getResponseCode();
        boolean paid = false;
        boolean pending = false;
        if (ok(result) && purchases != null) {
            for (Purchase purchase : purchases) {
                if (!purchase.getProducts().contains(PRODUCT_ID)) continue;
                if (bought(purchase)) {
                    acknowledge(purchase);
                    paid = true;
                } else if (purchase.getPurchaseState() == Purchase.PurchaseState.PENDING) {
                    pending = true;
                }
            }
        }
        if (paid) testerLocked(false);

        if (call == null) {
            // Kept until the page is listening: one can arrive at launch, before it has asked.
            if (paid) notifyListeners("change", owned(true), true);
            return;
        }
        if (paid) call.resolve(outcome("bought"));
        else if (pending) call.resolve(outcome("pending"));
        else if (code == BillingClient.BillingResponseCode.USER_CANCELED) call.resolve(outcome("cancelled"));
        else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
            testerLocked(false);
            isOwned((owned, error) -> call.resolve(outcome(Boolean.TRUE.equals(owned) ? "bought" : "failed")));
        } else call.resolve(outcome("failed"));
    }

    /** Asks the store afresh what this Google account owns. */
    @PluginMethod
    public void restore(PluginCall call) {
        isOwned((owned, error) -> {
            if (owned == null) {
                call.reject(error);
                return;
            }
            testerLocked(false);
            // Asked again, because a tester's switch may have been hiding the answer.
            isOwned((now, again) -> {
                if (now == null) call.reject(again);
                else call.resolve(owned(now));
            });
        });
    }

    /** Whether this is a tester's build, and whether the tester has shut the unlock to play without it. */
    @PluginMethod
    public void tester(PluginCall call) {
        call.resolve(new JSObject().put("tester", IS_TESTER).put("locked", testerLocked()));
    }

    /** For testers only: play as if the unlock were not owned, or go back to what the store says. */
    @PluginMethod
    public void lock(PluginCall call) {
        if (!IS_TESTER) {
            call.reject("Not a tester's build");
            return;
        }
        testerLocked(Boolean.TRUE.equals(call.getBoolean("locked", false)));
        isOwned((owned, error) -> {
            if (owned == null) call.reject(error);
            else call.resolve(owned(owned));
        });
    }
}
