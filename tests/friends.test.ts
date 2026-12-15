import { describe, expect, it } from 'vitest';
import { addFriendTime, checkFriendCode, friendCode, friendTimes, myTimes, readFriendCode, removeFriendTime, timedTracks } from '../src/core/friends';
import { COURSES, completeLevel, newSave } from '../src/core/progress';
import { LEVELS, levelByNumber } from '../src/data/levels';
import { starTimesFor } from '../src/game/courses';

const first = LEVELS[0];
const time = starTimesFor(first)[0] + 3.456;

describe('a friend code', () => {
  it('is eight easy characters that give back the track, layout and time to the hundredth', () => {
    const code = friendCode(first, time);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    expect(readFriendCode(code)).toEqual({ level: first, courses: COURSES, time: Math.floor(time * 100) / 100 });
  });

  it('reads typed in lower case, without the dash, or with O for 0 and I or L for 1', () => {
    const code = friendCode(first, time);
    const loose = code.replace('-', ' ').toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l');
    expect(readFriendCode(loose)?.level).toBe(first);
    expect(readFriendCode(code.replace('-', ''))?.level).toBe(first);
  });

  it('is found inside the message it was shared in', () => {
    const code = friendCode(first, time);
    expect(readFriendCode(`I did ${first.name} in 0:41.86 in Smoothie Scramble 🍎 Can you beat it? Code: ${code}`)?.time).toBe(Math.floor(time * 100) / 100);
  });

  it('turns away a code with one character mistyped', () => {
    const code = friendCode(first, time);
    const swapped = code.slice(0, 2) + (code[2] === 'A' ? 'B' : 'A') + code.slice(3);
    expect(readFriendCode(swapped)).toBeNull();
    expect(readFriendCode('HELLO')).toBeNull();
  });
});

describe('checking a friend code', () => {
  const reached = () => {
    const save = newSave();
    completeLevel(save, first, 60, []);
    return save;
  };

  it('accepts a code for an open track', () => {
    expect(checkFriendCode(reached(), friendCode(first, time))).toMatchObject({ kind: 'ok', level: first });
  });

  it('turns away a time faster than anyone could go', () => {
    expect(checkFriendCode(reached(), friendCode(first, starTimesFor(first)[0] * 0.4)).kind).toBe('bad');
  });

  it('says when the time was set on an older or newer layout of the track', () => {
    expect(checkFriendCode(reached(), friendCode(first, time, 0)).kind).toBe('old');
    expect(checkFriendCode(reached(), friendCode(first, time, COURSES + 1)).kind).toBe('newer');
  });

  it('names a track the player has not reached yet', () => {
    const far = LEVELS[LEVELS.length - 1];
    expect(checkFriendCode(reached(), friendCode(far, starTimesFor(far)[0] + 5))).toMatchObject({ kind: 'shut', level: far });
  });

  it('on a track card, says the code is for another track and whether it is open', () => {
    const save = reached();
    const second = levelByNumber(2);
    expect(checkFriendCode(save, friendCode(first, time), second)).toMatchObject({ kind: 'elsewhere', level: first });
    expect(checkFriendCode(save, friendCode(second, starTimesFor(second)[0] + 5), first)).toMatchObject({ kind: 'elsewhere', level: second });
  });
});

describe('friend times', () => {
  it('are kept per track, quickest first, with a newer time from the same name replacing the old one', () => {
    const save = newSave();
    addFriendTime(save, first, '  Sam ', 50.5, COURSES);
    addFriendTime(save, first, 'Mia', 48.25, COURSES);
    addFriendTime(save, first, 'sam', 52, COURSES);
    expect(friendTimes(save, first)).toEqual([
      { name: 'Mia', time: 48.25, courses: COURSES },
      { name: 'sam', time: 52, courses: COURSES },
    ]);
    removeFriendTime(save, first, 'Mia');
    expect(friendTimes(save, first).map((f) => f.name)).toEqual(['sam']);
  });

  it('make room by dropping times from an old layout, and say when a new time is too slow to keep', () => {
    const save = newSave();
    for (let i = 0; i < 12; i++) addFriendTime(save, first, `Old ${i}`, 40 + i, 0);
    expect(addFriendTime(save, first, 'Sam', 60, COURSES)?.name).toBe('Sam');
    expect(friendTimes(save, first).map((f) => f.name)).toEqual(['Sam']);
    for (let i = 0; i < 11; i++) addFriendTime(save, first, `New ${i}`, 40 + i, COURSES);
    expect(addFriendTime(save, first, 'Slow', 99, COURSES)).toBeNull();
    expect(friendTimes(save, first)).toHaveLength(12);
  });

  it('are not shown once the track has been re-laid since', () => {
    const save = newSave();
    addFriendTime(save, first, 'Sam', 50, 0);
    expect(friendTimes(save, first)).toEqual([]);
  });
});

describe('the tracks on the Friends list', () => {
  it('gives your times quickest first, and none from an older layout', () => {
    const save = newSave();
    expect(myTimes(save, first)).toEqual([]);
    completeLevel(save, first, 60, []);
    completeLevel(save, first, 50, []);
    expect(myTimes(save, first).map((t) => t.time)).toEqual([50, 60]);
    save.levels[first.id].courses = 0;
    expect(myTimes(save, first)).toEqual([]);
  });

  it('lists a world\'s tracks with a time on them: friends\' first, then the last played, leaving out any not reached', () => {
    const save = newSave();
    expect(timedTracks(save, 0)).toEqual([]);
    const second = levelByNumber(2);
    completeLevel(save, second, starTimesFor(second)[0], []);
    completeLevel(save, first, starTimesFor(first)[0], []);
    addFriendTime(save, levelByNumber(3), 'Sam', 50, COURSES);
    addFriendTime(save, LEVELS[LEVELS.length - 1], 'Mia', 50, COURSES);
    expect(timedTracks(save, 0).map((l) => l.n)).toEqual([3, 1, 2]);
    expect(timedTracks(save, 1)).toEqual([]);
    expect(timedTracks(save, 2)).toEqual([]);
  });
});
