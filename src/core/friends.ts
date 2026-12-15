import { LEVELS, type Level } from '../data/levels';
import { starTimesFor } from '../game/courses';
import { cleanName } from './players';
import { COURSES, isUnlocked, sameCourse, type Save } from './progress';

/** A time a friend set on a track, added from their code, with the name it was added under. */
export interface FriendTime {
  name: string;
  time: number;
  courses: number;
}

export interface FriendCode {
  level: Level;
  courses: number;
  time: number;
}

export type CodeCheck =
  | { kind: 'bad' }
  | { kind: 'old'; level: Level }
  | { kind: 'newer'; level: Level }
  | { kind: 'shut'; level: Level }
  | { kind: 'elsewhere'; level: Level; open: boolean }
  | ({ kind: 'ok' } & FriendCode);

const VERSION = 1;
/** Crockford's letters: no I, L, O or U, so nothing is mistaken for a number or another letter. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const BY_LEVEL = new Map(LEVELS.map((level) => [level.n, level]));
/** The most friends' times a track keeps. */
const MOST = 12;

const SPACE = 1n << 40n;
// Multiplying by an odd number, and back by its inverse, stirs the bits so codes for neighbouring tracks and times
// look nothing alike.
const STIR = 0x9e3779b97bn;
const UNSTIR = 0xcb04c33db3n;

/** Ten bits that change with any change to the rest, so a mistyped character is caught. */
const check = (payload: number) => Math.imul(payload ^ 0x5bd1e995, 0x27d4eb2d) >>> 22;

/** The code a friend types in to see this time: 8 characters, as 7K2M-QX4D. */
export function friendCode(level: Level, time: number, courses = COURSES): string {
  // 16 bits hold up to 655.35 seconds, far past the longest track.
  const hundredths = Math.min(0xffff, Math.floor(time * 100 + 1e-6));
  // 2 bits of version, 7 of track, 5 of layout and 16 of time: 30 bits, then 10 of check, 40 in all.
  const payload = ((VERSION * 128 + level.n) * 32 + (courses & 31)) * 65536 + hundredths;
  let value = (BigInt(payload * 1024 + check(payload)) * STIR) % SPACE;
  let code = '';
  for (let i = 0; i < 8; i++) {
    code = LETTERS[Number(value % 32n)] + code;
    value /= 32n;
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** The track, layout and time in one candidate of 8 characters, or null if it is not a code. */
function decode(candidate: string): FriendCode | null {
  const typed = candidate.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (typed.length !== 8) return null;
  let stirred = 0n;
  for (const letter of typed) {
    const digit = LETTERS.indexOf(letter);
    if (digit === -1) return null;
    stirred = stirred * 32n + BigInt(digit);
  }
  const value = Number((stirred * UNSTIR) % SPACE);
  const payload = Math.floor(value / 1024);
  if (value % 1024 !== check(payload)) return null;
  const hundredths = payload % 65536;
  const courses = Math.floor(payload / 65536) % 32;
  const n = Math.floor(payload / 65536 / 32) % 128;
  const level = BY_LEVEL.get(n);
  if (Math.floor(payload / 65536 / 32 / 128) !== VERSION || !level || hundredths === 0) return null;
  return { level, courses, time: hundredths / 100 };
}

/** The code in what was typed or pasted, which may be the whole message it was shared in. */
export function readFriendCode(text: string): FriendCode | null {
  const candidates = text.match(/(?<![0-9a-z])[0-9a-z]{4}[-\s]?[0-9a-z]{4}(?![0-9a-z])/gi) ?? [];
  // Written the way the game writes it first, so a word in the message never wins over the code.
  candidates.sort((a, b) => Number(b.includes('-')) - Number(a.includes('-')));
  for (const candidate of candidates) {
    const found = decode(candidate);
    if (found) return found;
  }
  return null;
}

/** Whether the code can be added, here on the card of `here` or from the map. */
export function checkFriendCode(save: Save, text: string, here?: Level): CodeCheck {
  const found = readFriendCode(text);
  // Half the five-star time is beyond anyone: a made-up code, not a fast friend.
  if (!found || found.time < starTimesFor(found.level)[0] / 2) return { kind: 'bad' };
  const { level, courses } = found;
  if (courses > COURSES) return { kind: 'newer', level };
  if (!sameCourse(level, courses)) return { kind: 'old', level };
  const open = isUnlocked(save, level);
  if (here && here.id !== level.id) return { kind: 'elsewhere', level, open };
  if (!open) return { kind: 'shut', level };
  return { kind: 'ok', ...found };
}

const kept = (save: Save, level: Level): FriendTime[] => (Array.isArray(save.friends?.[level.id]) ? save.friends[level.id] : []);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** Keep a friend's time on a track, in place of any time kept under that name. Null if the list is full of quicker times. */
export function addFriendTime(save: Save, level: Level, name: string, time: number, courses: number): FriendTime | null {
  const added = { name: name.trim() ? cleanName(name, 0) : 'Friend', time, courses };
  // Times from an old layout are never shown again, so they give up their places first.
  const others = kept(save, level).filter((friend) => !same(friend.name, added.name) && sameCourse(level, friend.courses));
  const list = [...others, added].sort((a, b) => a.time - b.time).slice(0, MOST);
  if (!list.includes(added)) return null;
  save.friends = { ...save.friends, [level.id]: list };
  return added;
}

export function removeFriendTime(save: Save, level: Level, name: string): void {
  save.friends = { ...save.friends, [level.id]: kept(save, level).filter((friend) => !same(friend.name, name)) };
}

/** Friends' times on a track as it is laid now, quickest first. */
export function friendTimes(save: Save, level: Level): FriendTime[] {
  return kept(save, level).filter((friend) => sameCourse(level, friend.courses) && friend.time > 0);
}

/** The player's best times on a track as it is laid now, quickest first. */
export function myTimes(save: Save, level: Level): { time: number; on: string }[] {
  const record = save.levels[level.id];
  return record && sameCourse(level, record.courses) ? (record.times ?? [{ time: record.time, on: '' }]) : [];
}

/** A world's open tracks with a time on them: those with a friend's time, then the last one played, then from the furthest on. */
export function timedTracks(save: Save, world: number): Level[] {
  const raced = (level: Level) => Number(friendTimes(save, level).length > 0);
  return LEVELS.filter((level) => level.world === world && isUnlocked(save, level) && (myTimes(save, level).length || raced(level))).sort(
    (a, b) => raced(b) - raced(a) || Number(b.id === save.last) - Number(a.id === save.last) || b.n - a.n,
  );
}
