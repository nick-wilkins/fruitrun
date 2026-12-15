import { LEVELS, levelById, levelByNumber, WORLDS, type Level } from '../data/levels';
import { AWARDS, progressOf, type Award } from './awards';
import { isUnlocked, type Save } from './progress';
import { COMBO_GROUPS, COMBOS, type Combo } from './smoothie';

/**
 * The level to play next: the first open one not played, in the world being played if it has one. With none left, one
 * that wants more stars before it opens what comes after it, and failing that the open one with fewest stars.
 */
export function nextLevel(save: Save): Level {
  const world = save.last ? levelById(save.last).world : 0;
  const open = LEVELS.filter((level) => isUnlocked(save, level));
  const fresh = open.filter((level) => !save.levels[level.id]);
  const starsOn = (level: Level) => save.levels[level.id]?.stars ?? 0;
  const inTheWay = open.find((level) => LEVELS.some((after) => after.after.includes(level.n) && !isUnlocked(save, after)));
  return fresh.find((level) => level.world === world) ?? fresh[0] ?? inTheWay ?? open.reduce((least, level) => (starsOn(level) < starsOn(least) ? level : least));
}

/** What a world that is not open is waiting for. */
export function waitsFor(save: Save, world: number): string {
  const gate = levelByNumber(LEVELS.find((level) => level.world === world)!.after[0]);
  // Finishing the world before is not enough by itself: its last level has to be good enough.
  const { name } = WORLDS[gate.world];
  return save.levels[gate.id] ? `Get ${gate.need} stars on level ${gate.label} of ${name}` : `Finish ${name} first`;
}

/** An open level to find an ingredient on: one it is the fruit of, or else one it is strewn along. */
export function levelWith(save: Save, id: string): Level | null {
  const open = LEVELS.filter((level) => isUnlocked(save, level));
  return open.find((level) => level.fruit === id) ?? open.find((level) => level.bonusPool.includes(id)) ?? null;
}

/** Between awards equally near, the headings a player is likeliest to care for first. */
const LEADING = ['Blending', 'Stars and records', 'Levels'];

/** Up to three awards to go for, the nearest to being won first and no two under one heading. */
export function nextAwards(save: Save, racing: boolean): Award[] {
  const { world } = nextLevel(save);
  const near = (award: Award) => progressOf(save, award).count / award.goal;
  const groups = [...new Set([...LEADING, ...AWARDS.map((award) => award.group)])].filter((group) => racing || group !== 'Racing');
  return groups
    .flatMap((group) => {
      const left = AWARDS.filter((award) => award.group === group && !save.awards.includes(award.id));
      // The world being played is the goal most in view.
      const best = left.find((award) => award.world === world) ?? [...left].sort((a, b) => near(b) - near(a))[0];
      return best ? [best] : [];
    })
    .sort((a, b) => near(b) - near(a))
    .slice(0, 3);
}

/** A recipe's main ingredient: the one that is given away. The Everything Smoothie has none. */
export function leadOf(combo: Combo): string | null {
  const first = combo.needs?.[0];
  if (typeof first === 'string') return first;
  return first?.[0] ?? combo.distinct?.pool[0] ?? null;
}

/** The recipe to look for next, under the first heading with any left: one the basket has a start on, if there is one. */
export function nextRecipe(save: Save): Combo | null {
  const left = COMBOS.filter((combo) => !save.combosFound.includes(combo.id));
  const group = COMBO_GROUPS.find((each) => left.some((combo) => combo.group === each));
  const here = left.filter((combo) => combo.group === group);
  return here.find((combo) => (save.inventory[leadOf(combo) ?? ''] ?? 0) > 0) ?? here[0] ?? null;
}

/** A name with its last word hidden but for the first letter, and how many letters that hides. */
export function maskName(name: string): { shown: string; hidden: number } {
  const last = name.lastIndexOf(' ') + 1;
  const letters = name.length - last;
  // A word of one letter would be given away whole.
  const given = letters > 1 ? 1 : 0;
  return { shown: name.slice(0, last + given), hidden: letters - given };
}
