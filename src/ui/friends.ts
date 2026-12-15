import { sfx } from '../audio';
import { addFriendTime, checkFriendCode, friendCode, friendTimes, myTimes, readFriendCode, removeFriendTime, timedTracks } from '../core/friends';
import { ingredient } from '../data/ingredients';
import { WORLDS, type Level } from '../data/levels';
import type { App } from './app';
import { asset, el, formatTime, onTap, setLabel } from './dom';
import { grownUpGate } from './gate';
import { pipSvg } from './pip';

/** Open a level's card on its map: where a friend's time is seen once it has been added. */
export function goToLevel(app: App, level: Level): void {
  app.world = level.world;
  app.cardFor = level.id;
  app.show('map');
}

const day = (on: string) => (on ? new Date(`${on}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

/** The player's five best times on a level and their friends' times, quickest first. */
export function leaderboard(app: App, level: Level, changed = false): HTMLElement {
  // After a friend is removed the track card behind is out of date: closing opens it afresh.
  const close = () => (changed ? goToLevel(app, level) : board.remove());
  const mine = myTimes(app.save, level);
  const rows = [
    ...mine.map((t) => ({ time: t.time, who: 'You', note: day(t.on), friend: false })),
    ...friendTimes(app.save, level).map((f) => ({ time: f.time, who: f.name, note: '', friend: true })),
  ].sort((a, b) => a.time - b.time);
  const board = el(
    'div.modal',
    { onclick: (e: MouseEvent) => e.target === e.currentTarget && close() },
    el(
      'div.card.small.times',
      {},
      el('h2', {}, 'Leaderboard'),
      el('div.kicker', {}, `${level.name}${app.player ? ` · ${app.player.name}` : ''}`),
      el(
        'div.time-list',
        {},
        ...rows.map((row, i) => {
          const remove = row.friend ? el('button.round.small.remove', { ariaLabel: `Remove ${row.who}` }, '✕') : null;
          if (remove)
            onTap(remove, () => {
              sfx.tap();
              removeFriendTime(app.save, level, row.who);
              app.persist();
              board.replaceWith(leaderboard(app, level, true));
            });
          return el(`div.time-row${i === 0 ? '.top' : ''}${row.friend ? '.friend' : ''}`, {}, el('b', {}, `${i + 1}`), el('span', {}, formatTime(row.time, true)), el('em', {}, row.friend ? row.who : row.note ? `You · ${row.note}` : 'You'), remove);
        }),
      ),
      el(
        'div.row',
        {},
        mine.length ? el('button.btn.blue.small', { onclick: () => board.append(shareCard(level, mine[0].time)) }, '📤 Share my time') : null,
        el('button.btn.green.small', { onclick: () => board.append(addCodeCard(app, level)) }, "➕ Add a friend's time"),
      ),
      el('button.btn.purple', { onclick: close }, 'Close'),
    ),
  );
  return board;
}

/** How the player's best stands against the quickest friend's, in the hundredths the times are shown in. */
function standing(mine: number | undefined, friend: { name: string; time: number }): HTMLElement {
  if (mine === undefined) return el('small.behind', {}, `${friend.name} did ${formatTime(friend.time, true)}. Can you beat it?`);
  const gap = Math.floor(mine * 100 + 1e-6) - Math.round(friend.time * 100);
  const by = `${(Math.abs(gap) / 100).toFixed(2)}s`;
  return el(`small${gap > 0 ? '.behind' : ''}`, {}, gap > 0 ? `${friend.name} is ${by} ahead` : gap < 0 ? `You're ${by} ahead of ${friend.name}` : `Level with ${friend.name}`);
}

/** Tracks with times on them, a world at a time, each with a way to share yours, and the way to add a friend's. */
export function friendsCard(app: App): HTMLElement {
  const worlds = WORLDS.map((world, i) => ({ name: world.name, i, tracks: timedTracks(app.save, i) })).filter(({ tracks }) => tracks.length);
  const list = el('div.track-list');
  // The last row fades while there is more below it.
  const fade = () => list.classList.toggle('more', list.scrollHeight - list.clientHeight - list.scrollTop > 4);
  list.addEventListener('scroll', fade, { passive: true });
  const row = (level: Level) => {
    const mine = myTimes(app.save, level)[0];
    const friend = friendTimes(app.save, level)[0];
    const open = el(
      'button.track',
      { ariaLabel: `${level.name} leaderboard` },
      el('img', { src: asset(ingredient(level.fruit).img), alt: '', draggable: false }),
      el('span', {}, level.name, friend ? standing(mine?.time, friend) : null),
      el('b', {}, mine ? formatTime(mine.time, true) : ''),
    );
    onTap(open, () => {
      sfx.tap();
      card.append(leaderboard(app, level));
    });
    const share = mine ? el('button.btn.blue.small.share-icon', { ariaLabel: `Share your time on ${level.name}` }, '📤') : null;
    if (share)
      onTap(share, () => {
        sfx.tap();
        card.append(shareCard(level, mine.time));
      });
    return el('div.track-row', {}, open, share);
  };
  const tabs = worlds.map((world) => el('button.unlock-tab', { onclick: () => (sfx.tap(), show(world)) }, world.name));
  const show = (world: (typeof worlds)[number]) => {
    tabs.forEach((tab, i) => tab.classList.toggle('on', worlds[i] === world));
    list.replaceChildren(...world.tracks.map(row));
    list.scrollTop = 0;
    requestAnimationFrame(fade);
  };
  const card = el(
    'div.modal',
    { onclick: (e: MouseEvent) => e.target === e.currentTarget && card.remove() },
    el(
      'div.card.small.friends-card',
      {},
      el('h2', {}, 'Race your friends'),
      el('p', {}, worlds.length ? 'Share a time, and see if they can beat it!' : 'Finish a track, then share your time here for a friend to beat!'),
      worlds.length > 1 ? el('div.unlock-tabs', {}, ...tabs) : null,
      list,
      el('div.row', {}, el('button.btn.purple', { onclick: () => card.remove() }, 'Close'), el('button.btn.green', { onclick: () => (sfx.tap(), card.append(addCodeCard(app))) }, "➕ Add a friend's code")),
    ),
  );
  if (worlds.length) show(worlds.find(({ i }) => i === app.world) ?? worlds[worlds.length - 1]);
  return card;
}

/** How long the ticket shows the time before it turns over, and until it can be tapped away. */
const TURN = 1100;
const TURNED = 1700;

/** A best time as a ticket with the code on it, to read out or send. With `turn`, it shows the time first and turns over. */
export function shareCard(level: Level, time: number, turn = false): HTMLElement {
  const code = friendCode(level, time);
  const message = `I did ${level.name} in ${formatTime(time, true)} in Smoothie Scramble! Can you beat it? Code: ${code}`;
  // Not every web view has a share sheet: there the message is copied instead.
  const canShare = typeof navigator.share === 'function';
  const sender = (gate: HTMLElement) => {
    const note = el('p.share-note', {}, message);
    const send = el('button.btn.green', {}, canShare ? '📤 Share' : '📋 Copy');
    onTap(send, async () => {
      try {
        if (canShare) await navigator.share({ text: message });
        else {
          await navigator.clipboard.writeText(message);
          setLabel(send, '✓ Copied: paste it in a message');
        }
      } catch {
        // Closing the share sheet without sharing lands here, and needs nothing.
      }
    });
    return el('div.card.small.share-code', {}, el('h2', {}, 'Send this time'), note, el('div.row', {}, send, el('button.btn.purple', { onclick: () => gate.remove() }, 'Done')));
  };
  // It can come up just as the player reaches for a button, so nothing on it takes a tap before it has turned over.
  const shown = performance.now();
  const ready = () => !turn || performance.now() - shown > TURNED;
  const close = () => ready() && card.remove();
  const card = el(
    'div.modal',
    { onclick: (e: MouseEvent) => e.target === e.currentTarget && close() },
    el(
      `div.card.small.share-code${turn ? '.turning' : ''}`,
      { style: `--turn:${TURN}ms` },
      el('h2', {}, 'Challenge a friend!'),
      el('div.kicker', {}, `${level.name} · ${formatTime(time, true)}`),
      el('div.ticket', {}, turn ? el('div.side.front', { ariaHidden: 'true' }, formatTime(time, true)) : null, el('div.side.code', {}, code)),
      el('p', {}, 'They tap Friends, add this code, and try to beat your time!'),
      el('div.row', {}, el('button.btn.purple', { onclick: close }, turn ? 'Not now' : 'Close'), el('button.btn.green', { onclick: () => ready() && card.append(grownUpGate(sender)) }, '📤 Send it')),
      el('div.pip-cheer', { innerHTML: pipSvg('cheer') }),
    ),
  );
  if (turn) window.setTimeout(() => card.isConnected && sfx.reveal(4), TURN);
  return card;
}

/** Type or paste a friend's code, on a level's card (`here`) or from the map. */
export function addCodeCard(app: App, here?: Level): HTMLElement {
  const codeBox = el('input.name.code-box', { type: 'text', placeholder: 'XXXX-XXXX', autocapitalize: 'characters', autocomplete: 'off', spellcheck: false, ariaLabel: 'Friend code' });
  const nameBox = el('input.name', { type: 'text', maxLength: 12, placeholder: "Friend's name", autocapitalize: 'words', autocomplete: 'off', spellcheck: false, ariaLabel: "Friend's name" });
  const note = el('p.friend-note');
  const actions = el('div.actions');
  // In place of Add, when the code cannot be added as it is: Take me there, or Add for later.
  const tell = (text: string, instead?: HTMLElement) => {
    sfx.nope();
    note.textContent = text;
    actions.replaceChildren(instead ?? addButton);
  };
  const place = (level: Level) => `${level.name} in ${WORLDS[level.world].name}`;
  const addButton = el('button.btn.green', {}, 'Add');
  const keep = (level: Level, time: number, courses: number) => {
    const added = addFriendTime(app.save, level, nameBox.value, time, courses);
    if (!added) return tell(`Your leaderboard for ${level.name} is full of quicker friends! Remove one to make room.`);
    app.persist();
    app.toast(`Added ${added.name}'s time on ${level.name}!`);
    goToLevel(app, level);
  };
  onTap(addButton, () => {
    const check = checkFriendCode(app.save, codeBox.value, here);
    if (check.kind === 'bad') return tell("That code doesn't look right. Check it and try again.");
    if (check.kind === 'newer') return tell(`That time is from a newer Smoothie Scramble. Update the game to add it.`);
    if (check.kind === 'old') return tell(`That time was set on an older version of ${check.level.name}, so it can't be added.`);
    if (!nameBox.value.trim()) return tell('Who is it from? Type their name.');
    if (check.kind === 'shut' || (check.kind === 'elsewhere' && !check.open)) {
      const later = el('button.btn.green', {}, 'Add for later');
      onTap(later, () => {
        const found = readFriendCode(codeBox.value);
        if (!found || found.level.id !== check.level.id || !nameBox.value.trim()) return addButton.click();
        const added = addFriendTime(app.save, found.level, nameBox.value, found.time, found.courses);
        if (!added) return tell(`Your leaderboard for ${found.level.name} is full of quicker friends!`);
        app.persist();
        sfx.tap();
        app.toast(`Saved ${added.name}'s time for ${found.level.name}. It'll be there when you get there!`);
        card.remove();
      });
      return tell(`That's for ${place(check.level)}${check.kind === 'elsewhere' ? ', not this track' : ''}. You haven't got there yet, but you can keep it for later.`, later);
    }
    if (check.kind === 'elsewhere') {
      const go = el('button.btn.blue', {}, 'Take me there ▶');
      // Read the box again: it may have been changed since this was offered.
      onTap(go, () => {
        const found = checkFriendCode(app.save, codeBox.value);
        if (found.kind === 'ok' && nameBox.value.trim()) keep(found.level, found.time, found.courses);
        else addButton.click();
      });
      return tell(`That's for ${place(check.level)}, not this track.`, go);
    }
    sfx.tap();
    keep(check.level, check.time, check.courses);
  });
  actions.append(addButton);
  // A changed code or name is checked afresh with Add.
  for (const box of [codeBox, nameBox]) box.addEventListener('input', () => actions.replaceChildren(addButton));
  const card = el(
    'div.modal',
    { onclick: (e: MouseEvent) => e.target === e.currentTarget && card.remove() },
    el(
      'div.card.small.add-code',
      {},
      el('h2', {}, "Add a friend's time"),
      el('div.kicker', {}, here ? here.name : 'Type or paste the code your friend sent'),
      codeBox,
      nameBox,
      note,
      el('div.row', {}, el('button.btn.purple', { onclick: () => card.remove() }, 'Cancel'), actions),
    ),
  );
  return card;
}
