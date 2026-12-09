import { sfx } from '../audio';
import { addFriendTime, checkFriendCode, friendCode, friendTimes, readFriendCode, removeFriendTime } from '../core/friends';
import { sameCourse } from '../core/progress';
import { WORLDS, type Level } from '../data/levels';
import type { App } from './app';
import { el, formatTime, onTap, setLabel } from './dom';
import { grownUpGate } from './gate';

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
  const record = app.save.levels[level.id];
  const mine = record && sameCourse(level, record.courses) ? (record.times ?? [{ time: record.time, on: '' }]) : [];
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

/** A best time as a code to read out, with the grown-ups' way to send it. */
export function shareCard(level: Level, time: number): HTMLElement {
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
  const card = el(
    'div.modal',
    { onclick: (e: MouseEvent) => e.target === e.currentTarget && card.remove() },
    el(
      'div.card.small.share-code',
      {},
      el('h2', {}, 'Your friend code'),
      el('div.kicker', {}, `${level.name} · ${formatTime(time, true)}`),
      el('div.code', {}, code),
      el('p', {}, 'Your friend adds this code to see your time on their leaderboard.'),
      el('div.row', {}, el('button.btn.blue', { onclick: () => card.append(grownUpGate(sender)) }, '📤 Send it'), el('button.btn.purple', { onclick: () => card.remove() }, 'Close')),
    ),
  );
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
