import { describe, expect, it } from 'vitest';
import { AWARDS, progressOf } from '../src/core/awards';
import { leadOf, levelWith, maskName, nextAwards, nextLevel, nextRecipe, waitsFor } from '../src/core/book';
import { completeLevel, isUnlocked, newSave } from '../src/core/progress';
import { COMBOS } from '../src/core/smoothie';
import { CLUES } from '../src/data/clues';
import { LEVELS } from '../src/data/levels';

const award = (id: string) => AWARDS.find((each) => each.id === id)!;

describe('progress towards an award', () => {
  it('counts up to its goal and no further', () => {
    const save = newSave();
    expect(progressOf(save, award('levels-10'))).toEqual({ count: 0, goal: 10 });
    for (const level of LEVELS.slice(0, 12)) completeLevel(save, level, 30, []);
    expect(progressOf(save, award('levels-10'))).toEqual({ count: 10, goal: 10 });
    expect(progressOf(save, award('world-1'))).toEqual({ count: 12, goal: 18 });
  });

  it('counts the kinds of weather finished in, not the runs', () => {
    const save = newSave();
    save.stats = { night: 5, rain: 1 };
    expect(progressOf(save, award('weatherproof'))).toEqual({ count: 2, goal: 4 });
  });
});

describe('the next awards', () => {
  it('offers a new player a first smoothie, five stars and the first world', () => {
    expect(nextAwards(newSave(), false).map((each) => each.id)).toEqual(['smoothies-1', 'five-1', 'world-1']);
  });

  it('puts the nearest first and leaves out the won', () => {
    const save = newSave();
    save.awards = ['smoothies-1'];
    save.smoothies = 9;
    expect(nextAwards(save, false)[0].id).toBe('smoothies-10');
  });

  it('offers racing awards only to someone who can race', () => {
    const save = newSave();
    save.stats = { raceWins: 9 };
    save.awards = ['race-wins-1'];
    expect(nextAwards(save, false).map((each) => each.group)).not.toContain('Racing');
    expect(nextAwards(save, true)[0].id).toBe('race-wins-10');
  });
});

// Laying out every course takes a few seconds, and longer on a busy machine.
describe('the next level', { timeout: 20_000 }, () => {
  it('is the first open one not played, starting with the world being played', () => {
    const save = newSave();
    expect(nextLevel(save).n).toBe(1);
    completeLevel(save, LEVELS[0], 30, []);
    expect(nextLevel(save).n).toBe(2);
  });

  it('is the one with fewest stars once every level has been played', () => {
    const save = newSave();
    for (const level of LEVELS) completeLevel(save, level, 30, []);
    save.levels[LEVELS[6].id].stars = 3;
    expect(nextLevel(save)).toBe(LEVELS[6]);
  });
});

describe('what is still shut', () => {
  it('is never offered: too few stars means playing that level again', () => {
    const save = newSave();
    completeLevel(save, LEVELS[0], 999, []);
    expect(isUnlocked(save, LEVELS[1])).toBe(false);
    expect(nextLevel(save)).toBe(LEVELS[0]);
  });

  it('is opened by the level in the way, before any with fewer stars that lead nowhere new', () => {
    const save = newSave();
    for (const level of LEVELS.filter((l) => l.world === 0)) completeLevel(save, level, 30, []);
    const gate = LEVELS.find((l) => l.n === LEVELS.find((each) => each.world === 1)!.after[0])!;
    save.levels[gate.id].stars = gate.need - 1;
    save.levels[LEVELS[0].id].stars = 1;
    expect(nextLevel(save)).toBe(gate);
    expect(waitsFor(save, 1)).toBe(`Get ${gate.need} stars on level ${gate.label} of Sunny Meadow`);
  });

  it('says to finish the world before, until the level in the way has been played', () => {
    expect(waitsFor(newSave(), 1)).toBe('Finish Sunny Meadow first');
  });
});

describe('where an ingredient is found', () => {
  it('is an open level it is the fruit of, or else one it is strewn along', () => {
    const save = newSave();
    expect(levelWith(save, 'apple')).toBe(LEVELS[0]);
    expect(levelWith(save, 'fig')).toBeNull();
    for (const level of LEVELS.filter((l) => l.world === 0)) completeLevel(save, level, 30, []);
    const found = levelWith(save, 'turmeric')!;
    expect(isUnlocked(save, found) && found.bonusPool.includes('turmeric')).toBe(true);
  });
});

describe('recipes not found yet', () => {
  it('all have a clue, and nothing else has', () => {
    expect(Object.keys(CLUES).sort()).toEqual(COMBOS.map((combo) => combo.id).sort());
  });

  it('show all of their name but the last word', () => {
    expect(maskName('Apple Pie')).toEqual({ shown: 'Apple P', hidden: 2 });
    expect(maskName('PB and J')).toEqual({ shown: 'PB and ', hidden: 1 });
  });

  it('start with one whose main ingredient is already in the basket', () => {
    const save = newSave();
    expect(nextRecipe(save)?.id).toBe('apple-pie');
    save.inventory = { fig: 1 };
    expect(nextRecipe(save)?.id).toBe('fig-honey');
    expect(leadOf(nextRecipe(save)!)).toBe('fig');
    save.combosFound = COMBOS.map((combo) => combo.id);
    expect(nextRecipe(save)).toBeNull();
  });
});
