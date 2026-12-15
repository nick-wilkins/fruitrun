import { WebGLRenderer } from 'three';
import { musicFor, setMuted, startMusic, unlockAudio } from './audio';
import { asset } from './ui/dom';
import { CUP_RACES, cupById, scoreCupRace, startCup, type Cup } from './core/cups';
import { addPlayer, loadRoster, playing, removePlayer, storeRoster, type Roster } from './core/players';
import { completeLevel, isUnlocked, keepOnFinish, keepSavesIn, newSave, type RunResult, type Save } from './core/progress';
import { catchUp, Party } from './core/nearby';
import { canRace, canStartGame, racesUnlocked, rivalsFor, SEATS, type Difficulty, type Finisher } from './core/race';
import { CLOSED, settle, shopNow, stock } from './core/shop';
import { LEVELS, levelById, type Level } from './data/levels';
import { courseFor, warmCourses } from './game/courses';
import { rivalDrivers } from './game/rivals';
import { Run } from './game/run';
import { timeCourse, type Autopilot } from './game/sim';
import { readGhost } from './game/ghost';
import { friendTimes, myTimes } from './core/friends';
import { askedStore, ghostStore, keepLost, nearby, oldSave, onResume, saveStore, store } from './platform';
import type { App, Screen } from './ui/app';
import { MAX_JUG, SUPER_JUG } from './core/smoothie';
import { blenderScreen } from './ui/blender';
import { bookScreen } from './ui/book';
import { cupsScreen, cupTableScreen } from './ui/cups';
import { el } from './ui/dom';
import { shareCard } from './ui/friends';
import { createHud } from './ui/hud';
import { mapScreen } from './ui/map';
import { menuScreen } from './ui/menu';
import { partyScreen } from './ui/party';
import { wholeOf } from './ui/screen';
import { unlockScreen } from './ui/unlock';
import './style.css';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const ui = document.querySelector<HTMLDivElement>('#ui')!;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });

let run: Run | null = null;
// Held from the start: it cannot be fetched once the surface has gone, which is the only time it is needed.
const surface = renderer.getContext().getExtension('WEBGL_lose_context');
/** When the player first asked for a level while the 3D drawing surface was gone, or 0 if it is not being waited for. */
let waitingSince = 0;
/** How long to wait for the surface to come back before starting the game afresh to get a new one. */
const SURFACE_WAIT = 5000;
/** Kept across a reload, so a device that cannot supply a surface at all is not reloaded over and over. */
const RELOADED = 'fruitrun.reloadedForSurface';
// The device can take the surface away when it is short of memory. A run in progress cannot be drawn, so it ends;
// one that has crossed the line stays, so its result can still be blended.
canvas.addEventListener('webglcontextlost', () => {
  // From a race with friends it is back to the waiting room, still in the game: never out onto the map alone.
  if (run && !run.sim.finished) app.show(racingTogether ? 'party' : 'map');
});
canvas.addEventListener('webglcontextrestored', () => (waitingSince = 0));
let toastTimer = 0;
const toastEl = el('div.toast.hidden');
document.body.append(toastEl);

keepSavesIn(saveStore);
const loaded = await loadRoster(saveStore, oldSave, keepLost);
const roster: Roster = loaded.roster;
/** What the store holds is not safely known, so nothing is saved this session: saving would destroy it. */
const unread = loaded.unread;
stock(CLOSED);
let showing: Screen = 'menu';
/** An approval asked of a grown-up stays open for a day. After that the wait is no longer shown. */
const ASK_LASTS = 24 * 60 * 60 * 1000;
/** Sound on or off before anyone has started: nothing else of it is ever used. */
const nobody = newSave();
const worldOf = (save: Save) => (save.last ? levelById(save.last).world : 0);

/** The run on now is a race with friends. */
let racingTogether = false;
/** Whether anyone was still out racing the last time the game with friends changed. */
let wasRacing = false;
/** Something about the game with friends has changed while a finishing order is up. */
let partyMoved: (() => void) | null = null;

function endRun(): void {
  // Leaving a race with friends before the line takes this marble off their roads.
  if (run && racingTogether && !run.sim.finished) party.out();
  racingTogether = false;
  partyMoved = null;
  run?.dispose();
  run = null;
  canvas.classList.add('hidden');
}

/** The screens behind the unlock. A game with friends is not one: anyone may join, and only starting one is paid for. */
const PAID: Screen[] = ['cups', 'cuptable'];

/** Anything with other marbles in it needs the unlock. Without it, shows where it is offered and answers true. */
function shut(): boolean {
  if (racesUnlocked()) return false;
  app.show('unlock');
  return true;
}

const party = new Party(nearby, 'Player', () => performance.now() / 1000);

const app: App = {
  party,
  get save() {
    return playing(roster)?.save ?? nobody;
  },
  set save(to: Save) {
    const player = playing(roster);
    if (player) player.save = to;
  },
  get hasSave() {
    return roster.players.length > 0;
  },
  roster,
  get player() {
    return playing(roster);
  },
  world: worldOf(playing(roster)?.save ?? nobody),
  cardFor: null,
  persist() {
    if (!unread) storeRoster(roster);
  },
  choose(id: string) {
    if (!roster.players.some((p) => p.id === id)) return;
    roster.current = id;
    app.world = worldOf(app.save);
    setMuted(app.save.muted);
    app.persist();
  },
  join(name: string) {
    const player = addPlayer(roster, name, app.save.muted);
    if (!player) return false;
    if (!unread) ghostStore.clear(player.id, LEVELS.map((l) => l.id));
    app.world = 0;
    app.persist();
    app.show('map');
    return true;
  },
  leave(id: string) {
    removePlayer(roster, id);
    if (!unread) ghostStore.clear(id, LEVELS.map((l) => l.id));
    setMuted(app.save.muted);
    app.world = worldOf(app.save);
    app.persist();
  },
  show(screen: Screen) {
    if (PAID.includes(screen) && !racesUnlocked()) {
      app.wanted = 'cups';
      screen = 'unlock';
    }
    showing = screen;
    // Anywhere but the waiting room is out of the game with friends: nobody plays alone while still counted in.
    if (screen !== 'party' && party.phase !== 'idle') party.leave();
    endRun();
    musicFor(null);
    const build = {
      menu: menuScreen,
      map: mapScreen,
      blender: (a: App) => blenderScreen(a, MAX_JUG),
      superblender: (a: App) => blenderScreen(a, SUPER_JUG),
      book: bookScreen,
      cups: cupsScreen,
      cuptable: cupTableScreen,
      unlock: unlockScreen,
      party: partyScreen,
    }[screen];
    ui.replaceChildren(wholeOf(build(app)));
  },
  cupResult: null,
  wanted: null,
  startCup(cup: Cup, difficulty: Difficulty) {
    if (shut()) return;
    startCup(app.save, cup, difficulty);
    app.persist();
    app.playCup();
  },
  playCup() {
    const entered = app.save.cup;
    const cup = entered && cupById(entered.id);
    if (shut()) return;
    if (!entered || !cup) return app.show('cups');
    app.play(levelById(cup.levels[entered.race]), entered.difficulty, `${cup.name}, race ${entered.race + 1} of ${CUP_RACES}`);
  },
  play(level: Level, race?: Difficulty, cup?: string, together = false) {
    // One race is free to try, and so is joining a friend's game. Anything else with other marbles in it is paid for.
    if (together ? party.phase === 'hosting' && !canStartGame() : race && (cup ? !racesUnlocked() : !canRace(level, race))) {
      app.wanted = together ? 'party' : 'race';
      return app.show('unlock');
    }
    if (!together && party.phase !== 'idle') party.leave();
    if (renderer.getContext().isContextLost()) {
      // The device usually hands the surface back by itself within moments; the ask below only helps where the
      // loss was not the device's own doing. If it is still gone a good while after the first tap, start the
      // game afresh, once, for a new one: everything blended is saved, and a retry gives up its run in any case.
      waitingSince ||= performance.now();
      if (performance.now() - waitingSince > SURFACE_WAIT && !sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, '1');
        location.reload();
        return;
      }
      surface?.restoreContext();
      app.toast('One moment, getting the track ready…');
      return;
    }
    waitingSince = 0;
    sessionStorage.removeItem(RELOADED);
    endRun();
    // A race with friends moves nothing of the player's own, their place on the map included.
    if (!together) app.world = level.world;
    // Everyone has the colour of their seat, the same on every device.
    const friends = together ? party.friends().flatMap((member) => {
      const marble = party.marbles.get(member.id);
      const seat = party.players.indexOf(member);
      return marble ? [{ seat, rival: { ...SEATS[seat], name: member.name }, marble }] : [];
    }) : [];
    const partyCup = together && party.cup ? cupById(party.cup.id) : undefined;
    if (together && partyCup && party.cup) cup = `${partyCup.name}, race ${party.cup.race + 1} of ${party.cup.of}`;
    // The rest of a run is kept at the line; this adds the fruit it won.
    const keepFruit = () => {
      if (!draft) return;
      app.save = { ...app.save, inventory: draft.inventory };
      app.persist();
    };
    const hud = createHud(
      level,
      {
        pause: (paused) => run?.setPaused(paused),
        // Starting again keeps the kind of run it was: a race stays a race, as hard as before. With friends
        // there is no starting again.
        restart: () => app.play(level, race, cup),
        quit: () => {
          // Whoever started the game takes everyone back to the waiting room with them.
          if (together) party.toRoom();
          app.show(together ? 'party' : cup ? 'cups' : 'map');
        },
        blend: () => {
          keepFruit();
          app.show('blender');
        },
        challenge: race || cup || together ? undefined : (turn) => {
          if (!app.save.ticket) {
            app.save.ticket = true;
            app.persist();
          }
          return shareCard(level, myTimes(app.save, level)[0].time, turn);
        },
        ticketDue: () => !app.save.ticket,
        unlock: race && !cup && !together && !racesUnlocked() ? () => {
          keepFruit();
          app.wanted = 'race';
          app.show('unlock');
        } : undefined,
        next: () => {
          if (!draft || !order) return;
          app.save = { ...app.save, inventory: draft.inventory };
          app.cupResult = scoreCupRace(app.save, order);
          app.persist();
          app.show('cuptable');
        },
        muted: () => app.save.muted,
        toggleSound: () => {
          app.save.muted = !app.save.muted;
          setMuted(app.save.muted);
          app.persist();
          return app.save.muted;
        },
      },
      together ? friends.map((friend) => friend.rival) : race ? rivalsFor(race) : [],
      cup,
      // With friends nothing is kept, so there is no goal to show.
      together || (app.save.levels[level.id]?.stars ?? 0) >= level.need || !LEVELS.some((l) => l.after.includes(level.n)),
      together ? { note: `You are the ${SEATS[party.slot()].called} marble!`, color: SEATS[party.slot()].color } : undefined,
      race || cup || together ? undefined : friendTimes(app.save, level)[0],
    );
    ui.replaceChildren(hud.root);
    canvas.classList.remove('hidden');
    let result: RunResult | null = null;
    let draft: Save | null = null;
    let order: Finisher[] | undefined;
    let raced = 0;
    const struck: number[] = [];
    // Marble Roll plays in the dark and on the hardest levels; everywhere else the playlist carries on.
    const dark = level.mood === 'night' || level.mood === 'midnight';
    musicFor(dark || level.difficulty >= 0.85 ? asset('assets/audio/track9.m4a') : null);
    run = new Run(
      renderer,
      courseFor(level),
      level,
      {
        hud: (state) => hud.update(state),
        pickup: (id) => hud.pickup(id),
        finish: (time, bonuses, feats, place) => {
          // A race with friends is for the fun of it: nothing is won, kept or opened by it, on any device.
          if (together) {
            raced = time;
            party.finished(time);
            return hud.finished();
          }
          // The time, stars, place and anything opened are kept at the line, so retrying or leaving loses none
          // of them. The fruit and ingredients won wait in the draft until the player blends.
          const before = app.save;
          draft = structuredClone(before);
          result = completeLevel(draft, level, time, bonuses, feats, place ?? undefined, race);
          app.save = keepOnFinish(before, draft);
          app.persist();
          // A new best time is the run to chase from now on.
          const trace = result.newBest ? run?.trace() : null;
          if (trace && app.player && !unread) ghostStore.set(app.player.id, level.id, trace);
          hud.finished();
        },
        // What this player smashes is gone from friends' roads too.
        // Sent a few times a second, all together: a rack of pins is one message, not ten.
        smash: together ? (index) => void struck.push(index) : undefined,
        // Falling off starts the level again, except where a run is only had once: there the ball is put back.
        fell: () => {
          if (together || cup) {
            app.toast('Oops, you fell off!');
            return false;
          }
          app.toast('Oops, you fell off! Back to the start.');
          window.setTimeout(() => app.play(level, race, cup));
          return true;
        },
        results: (finished) => {
          order = finished ?? undefined;
          if (together && order) {
            hud.raced(raced, order);
            partyMoved = () => {
              // The starter moves everyone on together, once they are all home. If the game has gone, it is each to their own.
              const { phase } = party;
              if (phase !== 'hosting' && phase !== 'joined') hud.racedNext('Done ▶', '');
              else if (party.racing()) hud.racedNext(null, 'Waiting for everyone to finish…');
              else if (phase === 'hosting') hud.racedNext(party.cup ? 'Cup points ▶' : 'Done ▶', '');
              else hud.racedNext(null, `Waiting for ${party.players[0]?.name ?? 'your friend'}…`);
            };
            partyMoved();
          }
          else if (result) hud.results(result, order);
        },
      },
      race ? { rivals: rivalsFor(race), drivers: rivalDrivers(level, race) } : null,
      together ? { slot: party.slot(), friends } : null,
    );
    run.start();
    racingTogether = together;
    if (together) {
      // Tell the others where this marble is, and keep the finishing order on the results card up to date.
      const mine = run;
      let shown = '';
      let was = NaN;
      let raceClock = 0;
      const telling = window.setInterval(() => {
        if (run !== mine) return window.clearInterval(telling);
        const { sim } = mine;
        // A marble that has not moved since the last report is standing still, whatever speed it was doing: paused, say.
        if (!sim.finished) party.report({ lane: sim.lane, s: sim.s, x: sim.x, h: sim.h, v: sim.s === was ? 0 : sim.pace, p: sim.progress() });
        was = sim.s;
        if (struck.length) party.hit(struck.splice(0));
        // Whoever is behind gets a little help, eased in and out over a second or so, so it is never felt as a shove.
        // A friend whose reports have stopped is not counted: where they were says nothing of where they are.
        const clock = performance.now() / 1000;
        const lead = Math.max(0, ...friends.map(({ marble }) => (marble.time !== null ? 1 : marble.gone || marble.quiet(clock) ? 0 : marble.progress)));
        const help = sim.finished ? 0 : catchUp((lead - sim.progress()) * mine.course.finishS, lead, sim.time);
        // By the race's own clock, so it keeps pace however often this runs and stands still while paused.
        sim.help += (help - sim.help) * Math.min(1, Math.max(0, sim.time - raceClock));
        raceClock = sim.time;
        if (!order) return;
        const now = mine.standings();
        const key = JSON.stringify(now);
        if (shown && key !== shown) hud.standings(now);
        shown = key;
      }, 1000 / 15);
    }
    // On a run of your own, your best run here rolls alongside. It is fetched while the countdown plays.
    if (!race && !together && app.player && app.save.ghost !== false) {
      const mine = run;
      void ghostStore
        .get(app.player.id, level.id)
        .then((raw) => {
          const ghost = readGhost(raw, level);
          if (ghost && run === mine) mine.haunt(ghost);
        })
        .catch(() => {});
    }
  },
  get shop() {
    return shopNow();
  },
  async price() {
    if (!shopNow().price) {
      const price = await store.price().catch(() => null);
      if (price) stock({ ...shopNow(), price });
    }
    return shopNow().price;
  },
  async buy() {
    const outcome = await store.buy().catch(() => 'failed' as const);
    stock(settle(shopNow(), outcome));
    if (outcome === 'pending') askedStore.set(Date.now());
    if (outcome === 'bought') askedStore.clear();
    return outcome;
  },
  async restore() {
    const owned = await store.restore().catch(() => null);
    if (owned) owns(true);
    return owned;
  },
  async testerSwitch() {
    const tester = await store.tester().catch(() => null);
    if (!tester) return null;
    owns(await store.lock(!tester.locked));
    return !tester.locked;
  },
  toast(text: string) {
    toastEl.textContent = text;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2200);
  },
};

setMuted(app.save.muted);
// Browsers hold sound back until the player does something, and differ on which event counts.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(type, unlockAudio, { passive: true });
startMusic(['track1.mp3', 'track7.m4a', 'track2.mp3', 'track8.m4a'].map((file) => asset(`assets/audio/${file}`)));
// A phone call or a trip to another app can leave the sound switched off when the game comes back.
onResume(unlockAudio);
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) run?.setPaused(true);
  else if (!document.querySelector('.hud .modal:not(.hidden):not(.clear)')) run?.setPaused(false);
});

party.onChange = () => {
  // The starter, already in the waiting room when the last of the others comes home, brings them in too.
  const racing = party.racing();
  if (wasRacing && !racing && !run) party.toRoom();
  wasRacing = racing;
  if (run) {
    partyMoved?.();
    // The game has gone in the middle of a race: nobody is left racing by themselves without knowing why.
    if (party.phase === 'closed' && racingTogether && !run.sim.finished) app.show('party');
    else if (party.phase === 'closed') app.toast('The game with friends has ended.');
  } else if (showing === 'party') app.show('party');
};
party.onLeft = (name) => {
  app.toast(`${name} has left the game.`);
  // The last friend has gone in the middle of a race: back to the waiting room, where that is plain to see.
  if (run && racingTogether && !run.sim.finished && party.players.length < 2) app.show('party');
};
// The starter has moved on, or picked what is next: anyone still looking at the finishing order goes with them.
party.onRoom = () => {
  if (run && racingTogether && run.sim.finished) app.show('party');
};
// What a friend smashes on their device goes from this road too.
party.onHit = (from, index) => {
  if (racingTogether) run?.smashed(index, party.players.findIndex((player) => player.id === from));
};
// Only someone in the waiting room, or still looking at the last race's finishing order, is taken into a race:
// anyone who has wandered off elsewhere sits it out. So does a device that cannot draw the track just now.
party.onStart = (id) => {
  const level = LEVELS.find((each) => each.id === id);
  const waiting = run ? racingTogether && run.sim.finished : showing === 'party';
  if (!level || !waiting) return false;
  const before = run;
  app.play(level, undefined, undefined, true);
  return run !== null && run !== before;
};

app.show('menu');
void app.price();
/**
 * Take the store's word on whether the unlock is owned. A run under way is left alone, and so is any screen
 * that looks the same either way.
 */
function owns(owned: boolean): void {
  if (owned === shopNow().owned) return;
  stock({ ...shopNow(), owned, pending: owned ? false : shopNow().pending });
  if (owned) askedStore.clear();
  // A game with friends cannot be kept open from behind the lock, though one a friend started can be stayed in.
  else if (party.phase === 'hosting') party.leave();
  if (!run && (['map', 'unlock', 'party', ...PAID] as Screen[]).includes(showing)) app.show(showing);
}
// A grown-up's yes, a purchase on another device or a refund can arrive at any time.
store.onChange(owns);
// What the account owns is kept on the device, so this needs no internet. The game does not wait for it, and it
// is asked again each time the app comes back, in case the first answer never came.
const ask = () => void store.owned().then(owns, () => {});
ask();
onResume(ask);
void askedStore
  .get()
  .then((at) => {
    if (Date.now() - at < ASK_LASTS && !shopNow().owned) stock({ ...shopNow(), pending: true });
  })
  .catch(() => {});

// Lay out courses in the background, starting with the ones the player can reach.
warmCourses([...LEVELS].sort((a, b) => Number(isUnlocked(app.save, b)) - Number(isUnlocked(app.save, a))), () => !run);

if (import.meta.env.DEV) {
  // Console helpers for tuning and testing.
  Object.assign(window, {
    __fr: {
      app,
      get run() {
        return run;
      },
      /** Hands-free finish time for a level: 'smart' takes a good line, 'none' never steers. */
      sim(mode: Autopilot, levelId = 'level-1') {
        const level = levelById(levelId);
        return Number(timeCourse(courseFor(level), level, mode).toFixed(2));
      },
      /** Jump straight into a level, skipping the map and unlocks. */
      play(n: number, race?: Difficulty) {
        app.play(levelById(`level-${n}`), race);
      },
    },
  });
}
