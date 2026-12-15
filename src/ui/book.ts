import { sfx } from '../audio';
import { AWARDS, progressOf, type Award } from '../core/awards';
import { leadOf, levelWith, maskName, nextAwards, nextLevel, nextRecipe, waitsFor } from '../core/book';
import { isUnlocked, legendaryOpen, sameCourse, superBlenderOpen, type Sip } from '../core/progress';
import { DIFFICULTIES, racesUnlocked } from '../core/race';
import { COMBOS, COMBO_GROUPS, RATINGS, type Combo } from '../core/smoothie';
import { CLUES } from '../data/clues';
import { CATEGORY_LABEL, INGREDIENTS, ingredient } from '../data/ingredients';
import { LEVELS, levelById, WORLDS, type Level } from '../data/levels';
import type { App } from './app';
import { asset, el, fadeMore, formatTime, onTap, padlock, raceMedals, stars } from './dom';
import { pipSvg } from './pip';
import { GLASSES, medalSvg, SCENES } from './scenes';
import { STALL, tallStage } from './screen';

type Show = (dialog: HTMLElement) => void;

const CUP = 'assets/smoothie-cup.png';
const STAR = 'assets/ui/star.png';
const NUMBERS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const picture = (path: string, alt = '') => el('img', { src: asset(path), alt, draggable: false });
const bar = (count: number, goal: number) => el('div.book-bar', {}, el('div.fill', { style: `width:${(count / goal) * 100}%` }));
const heading = (name: string, count?: string) => el('div.book-head', {}, el('h3', {}, name), count ? el('span', {}, count) : null);
const worldOpen = (app: App, world: number) => LEVELS.some((l) => l.world === world && isUnlocked(app.save, l));
interface Step {
  label: string;
  go(): void;
}

const playStep = (app: App, level: Level): Step => ({ label: `Play level ${level.label}`, go: () => app.play(level) });
const blendStep = (app: App): Step => ({ label: 'Blend', go: () => app.show('blender') });
const hasFruit = (app: App) => INGREDIENTS.some((item) => item.cat === 'fruit' && (app.save.inventory[item.id] ?? 0) > 0);

/** Where the super blender is switched on. */
const SUPER = levelById('level-14');

/** For what only the super blender can make: to it, or to the level that switches it on, or towards that. */
function superStep(app: App): Step {
  if (superBlenderOpen(app.save)) return { label: 'Super Blender', go: () => app.show('superblender') };
  return playStep(app, isUnlocked(app.save, SUPER) ? SUPER : nextLevel(app.save));
}

/** The button for going after an award: whatever it is that counts towards it. */
function awardStep(app: App, award: Award): Step {
  const map: Step = { label: 'Pick a level', go: () => app.show('map') };
  if (award.id === 'super-blend') return superStep(app);
  if (award.group === 'Blending' || award.id.startsWith('recipes-')) return hasFruit(app) ? blendStep(app) : playStep(app, nextLevel(app.save));
  if (award.group === 'Racing') return award.id.startsWith('cup') ? { label: 'Cups', go: () => app.show('cups') } : map;
  // A best time is beaten on a level already played, and weather is only on some of them.
  if (award.id.startsWith('best-') || award.group === 'Weather') return map;
  return playStep(app, nextLevel(app.save));
}

function stepButton(step: Step): HTMLElement {
  const button = el('button.btn.green', {}, step.label);
  onTap(button, () => {
    sfx.tap();
    step.go();
  });
  return button;
}

/** Pip out in the world being played. */
const view = (app: App, ...beside: Node[]) => el('div.book-view', {}, el('div.scene', { innerHTML: SCENES[nextLevel(app.save).world] }), el('div.book-pip', { innerHTML: pipSvg() }), ...beside);

/** What to do next, at the top of a tab, with the button that does it. */
function nextStep(scene: HTMLElement, title: string, text: string, step: Step, medal?: string): HTMLElement {
  return el(`div.book-panel.book-step${medal ? '.medalled' : ''}`, {}, scene, medal ? el('div.book-medal', {}, picture(medal)) : null, el('div.book-say', {}, el('h4', {}, title), el('p', {}, text)), stepButton(step));
}

/** How much of everything has been found or won, beside what to do next. */
function total(icon: Node, count: number, goal: number, of: string): HTMLElement {
  return el('div.book-lead', {}, icon, el('div', {}, el('b', {}, String(count)), ` of ${goal} ${of}`, bar(count, goal)));
}

/** A smoothie from the book, close up: the glass, what Pip made of it, and what went in. */
function sipCard(sip: Sip): HTMLElement {
  const rating = RATINGS[sip.rating - 1];
  const cups = el('div.cups');
  for (let i = 0; i < 5; i++) cups.append(el('img', { src: asset('assets/smoothie-cup.png'), alt: '', className: i < sip.rating ? '' : 'dim', style: `animation-delay:${i * 0.08}s` }));

  const counts = new Map<string, number>();
  // An ingredient may have left the game since this was blended.
  for (const id of sip.items ?? []) if (INGREDIENTS.some((i) => i.id === id)) counts.set(id, (counts.get(id) ?? 0) + 1);
  const contents = el('div.sip-items');
  for (const [id, n] of counts) {
    const item = ingredient(id);
    contents.append(el('div.sip-item', {}, el('img', { src: asset(item.img), alt: '' }), item.name, n > 1 ? el('b', {}, `×${n}`) : null));
  }

  const dialog = el(
    'div.modal',
    {},
    el(
      'div.card.smoothie.sip-card',
      {},
      el('h2', {}, sip.name, sip.big ? el('em', {}, 'Super') : null),
      el(
        'div.reveal',
        {},
        el(
          `div.taste.reacted.rated-${sip.rating}`,
          {},
          el('div.glassful', { style: `--smoothie:${sip.color}` }, el('div.level'), el('div.straw')),
          el('div.taster', { innerHTML: pipSvg(rating.face) }),
          el('div.verdict', {}, rating.shout),
        ),
        el('div.scorebox', {}, cups, el('div.score', {}, String(sip.points)), el('div.kicker.small', {}, 'smoothie points')),
      ),
      counts.size ? contents : el('p.sip-lost', {}, 'Pip has forgotten what went into this one!'),
      el(
        'div.row',
        {},
        el(
          'button.btn.purple',
          {
            onclick: () => {
              sfx.tap();
              dialog.remove();
            },
          },
          'Close',
        ),
      ),
    ),
  );
  // A tap on the dimmed page behind the card closes it too.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.remove();
  });
  return dialog;
}


/** An award: won, or how far there is to go. `next` is the one the tab is asking for; `lit` is in colour before it is won. */
function awardCard(app: App, award: Award, next = false, lit = next): HTMLElement {
  const { count, goal } = progressOf(app.save, award);
  const won = app.save.awards.includes(award.id);
  const shut = award.world !== undefined && !worldOpen(app, award.world);
  return el(
    `div.book-panel.award${won ? '.won' : ''}${next ? '.next' : ''}`,
    {},
    el(`div.disc${won || lit ? '.on' : ''}`, {}, picture(award.icon)),
    el(
      'div.award-words',
      {},
      el('b', {}, award.name),
      el('p', {}, award.how),
      won
        ? el('div.award-foot', {}, '✓ Won!')
        : shut
          ? el('div.award-foot', {}, el('span.award-lock', { innerHTML: padlock(false) }), waitsFor(app.save, award.world!))
          : el('div.award-foot', {}, bar(count, goal), `${count.toLocaleString('en-GB')} of ${goal.toLocaleString('en-GB')}`),
    ),
  );
}

function trophies(app: App, show: Show): HTMLElement {
  const { save } = app;
  const done = LEVELS.filter((l) => save.levels[l.id]);
  const starCount = done.reduce((sum, l) => sum + save.levels[l.id].stars, 0);
  const fives = done.filter((l) => save.levels[l.id].stars === 5).length;
  const level = nextLevel(save);

  const sips = el('div.sips');
  for (let i = 0; i < 3; i++) {
    const sip = save.history[i];
    const slot = sip ? el('button.disc.on', { ariaLabel: sip.name, style: `background:${sip.color}` }, picture(CUP)) : el('div.disc', {}, picture(CUP));
    if (sip)
      onTap(slot, () => {
        sfx.tap();
        show(sipCard(sip));
      });
    sips.append(slot);
  }
  const step = nextStep(
    view(app),
    save.smoothies ? 'Pip wants another!' : 'Pip is thirsty!',
    hasFruit(app) ? 'There is fruit in your basket, ready to blend.' : `Collect some fruit in ${WORLDS[level.world].name} and get blending.`,
    hasFruit(app) ? blendStep(app) : playStep(app, level),
  );
  step.append(el('div.book-latest', {}, el('h3', {}, 'Latest smoothies'), sips, el('p', {}, save.history.length ? 'Tap one for a closer look' : 'No smoothies yet')));

  const sum = (value: number, label: string) => el('div', {}, el('b', {}, value.toLocaleString('en-GB')), el('span', {}, label));
  const worlds = el('div.book-worlds');
  WORLDS.forEach((world, index) => {
    const levels = LEVELS.filter((l) => l.world === index);
    const open = worldOpen(app, index);
    worlds.append(
      el(
        `div.book-panel.book-world${open ? '' : '.shut'}${index === level.world ? '.next' : ''}`,
        {},
        el('div.scene', { innerHTML: SCENES[index] }),
        open ? null : el('span.round.book-lock', { innerHTML: padlock(false) }),
        el('b', {}, world.name),
        el('p', {}, open ? `${levels.filter((l) => save.levels[l.id]).length} of ${levels.length} levels` : waitsFor(save, index)),
      ),
    );
  });

  const tastes = el('div.book-panel.tastes');
  RATINGS.forEach((rating, i) => {
    const times = save.ratings[i] ?? 0;
    tastes.append(el('div', {}, el(`div.disc${times ? '.on' : ''}`, {}, el('div.face', { innerHTML: pipSvg(rating.face) }), times ? el('b.count', {}, String(times)) : null), rating.name));
  });

  const older = el('div.book-recent');
  for (const sip of save.history.slice(3)) {
    const cups = el('div.mini-cups');
    for (let i = 0; i < 5; i++) cups.append(el('img', { src: asset(CUP), alt: '', className: i < sip.rating ? '' : 'dim' }));
    const row = el('div.sip', { role: 'button' }, el('i', { style: `background:${sip.color}` }), el('span', {}, sip.name, sip.big ? el('em', {}, 'Super') : null), cups, el('b', {}, String(sip.points)));
    onTap(row, () => {
      sfx.tap();
      show(sipCard(sip));
    });
    older.append(row);
  }

  const next = nextAwards(save, racesUnlocked());
  return el(
    'div.book-page.trophies',
    {},
    el(
      'div.book-split',
      {},
      step,
      el(
        'div.book-panel.book-sums',
        {},
        total(picture(STAR), starCount, LEVELS.length * 5, 'stars'),
        el('div.sums', {}, sum(done.length, `levels of\u00a0${LEVELS.length}`), sum(fives, 'five-star runs'), sum(save.points, 'smoothie points'), sum(save.smoothies, 'smoothies made'), sum(save.bestSmoothie?.points ?? 0, 'best smoothie')),
      ),
    ),
    next.length ? heading('Next trophies') : null,
    next.length ? el('div.book-next', {}, ...next.map((award) => awardCard(app, award, false, true))) : null,
    el(
      'div.book-split',
      {},
      el('div', {}, heading('Worlds'), worlds),
      el('div', {}, heading('What Pip thought', `${RATINGS.filter((_, i) => save.ratings[i]).length} of ${RATINGS.length} found`), tastes),
    ),
    save.history.length > 3 ? heading('Older smoothies') : null,
    save.history.length > 3 ? older : null,
  );
}

function awards(app: App): HTMLElement {
  const { save } = app;
  const won = new Set(save.awards);
  const level = nextLevel(save);
  // The first of all is the quickest to win. After that it is whichever is nearest.
  const first = AWARDS.find((award) => award.id === 'first-roll' && !won.has(award.id));
  const next = first ?? nextAwards(save, racesUnlocked())[0];
  const all = won.size >= AWARDS.length;
  const unlock: Step = {
    label: 'Unlock racing',
    go: () => {
      app.wanted = 'race';
      app.show('unlock');
    },
  };
  // With nothing next but some not won, what is left is all racing.
  const step = next ? awardStep(app, next) : all ? playStep(app, level) : unlock;
  const page = el(
    'div.book-page',
    {},
    el(
      'div.book-split.slim',
      {},
      nextStep(
        view(app),
        !next ? (all ? 'Every award won!' : 'Only the racing left!') : won.size ? `Next up: ${next.name}` : 'Win your first award!',
        !next ? (all ? 'Pip is very proud of you.' : 'You have won everything else. The rest are for races and cups.') : next === first ? `Finish any level in ${WORLDS[level.world].name} to earn ${next.name}.` : `${next.how}.`,
        step,
        next?.icon ?? STAR,
      ),
      el('div.book-panel.book-sums', {}, total(el('div.medal-ribbon', { innerHTML: medalSvg }), AWARDS.filter((a) => won.has(a.id)).length, AWARDS.length, 'awards')),
    ),
  );
  for (const group of new Set(AWARDS.map((a) => a.group))) {
    const here = AWARDS.filter((a) => a.group === group);
    page.append(heading(group, `${here.filter((a) => won.has(a.id)).length} of ${here.length} won`), el('div.book-awards', {}, ...here.map((award) => awardCard(app, award, award === next))));
  }
  return page;
}

function recipeCard(app: App, combo: Combo, next: boolean): HTMLElement {
  const found = app.save.combosFound.includes(combo.id);
  const lead = leadOf(combo);
  const clue = CLUES[combo.id];
  const { shown, hidden } = maskName(combo.name);
  const hint = lead ? `${ingredient(lead).name} + ${clue.with}` : clue.with[0].toUpperCase() + clue.with.slice(1);
  return el(
    `div.recipe${found ? '.known' : ''}${next ? '.next' : ''}`,
    {},
    el(`div.disc${found || next ? '.on' : ''}`, {}, el('div.glass-shape', { innerHTML: GLASSES[clue.glass] }), lead ? picture(ingredient(lead).img) : null),
    el('div.award-words', {}, found ? el('b', {}, combo.name) : el('b', { ariaLabel: `${shown}…` }, shown, el('i', {}, '•'.repeat(hidden))), el('p', {}, found ? `+${combo.pts} points` : hint)),
    next ? el('span.recipe-next', {}, 'Next') : null,
  );
}

/** What to do towards the next recipe: blend if the basket has a start on it, or play where its main ingredient is won. */
function recipeStep(app: App, next: Combo | null): HTMLElement {
  const { save } = app;
  const level = nextLevel(save);
  if (!next) return nextStep(view(app), 'Every secret found!', 'You could write your own cookbook now.', hasFruit(app) ? blendStep(app) : playStep(app, level));
  const lead = leadOf(next);
  const group = COMBOS.filter((c) => c.group === next.group);
  const title = `Find your ${group.some((c) => save.combosFound.includes(c.id)) ? 'next' : 'first'} ${next.group} secret`;
  if (!lead) return nextStep(view(app), title, 'Put in as many different things as you can.', superStep(app));
  const item = ingredient(lead);
  const scene = view(app, el('img.book-fruit', { src: asset(item.img), alt: '', draggable: false }));
  // How many of those still to find want it, wherever in the recipe it comes.
  const uses = group.filter((c) => !save.combosFound.includes(c.id) && (c.needs?.some((need) => need === lead || (Array.isArray(need) && need.includes(lead))) || c.distinct?.pool.includes(lead))).length;
  const also = ` It's in ${NUMBERS[uses] ?? uses} of the recipes below.`;
  if (next.big && !superBlenderOpen(save)) return nextStep(scene, title, `These are too big for an ordinary jug. Finish level ${SUPER.label} of ${WORLDS[SUPER.world].name} to switch on the Super Blender.`, superStep(app));
  if (save.inventory[lead]) return nextStep(scene, title, `You have ${item.name} in your basket.${also}`, next.big ? superStep(app) : blendStep(app));
  const at = levelWith(save, lead);
  if (!at) return nextStep(scene, title, `Start with ${item.name}. It grows further on, so keep rolling!`, playStep(app, level));
  const where = `level ${at.label}${at.world === level.world ? '' : ` of ${WORLDS[at.world].name}`}`;
  return nextStep(scene, title, `${at.fruit === lead ? `Start with ${item.name} in ${where}` : `Look out for ${item.name} along ${where}`}.${also}`, playStep(app, at));
}

function recipes(app: App): HTMLElement {
  const { save } = app;
  const found = new Set(save.combosFound);
  const next = nextRecipe(save);
  const page = el('div.book-page.recipes-page', {}, recipeStep(app, next));
  const at = next ? COMBO_GROUPS.indexOf(next.group) : COMBO_GROUPS.length;
  let later = 0;
  COMBO_GROUPS.forEach((group, i) => {
    const combos = COMBOS.filter((c) => c.group === group);
    const known = combos.filter((c) => found.has(c.id)).length;
    // Two groups on from the one being worked through is far enough to look ahead, unless there is something in one already.
    if (i > at + 2 && !known) {
      later += combos.length;
      return;
    }
    const left = combos.length - known;
    const count = !left ? `All ${combos.length} found` : known ? `${known} of ${combos.length} found` : `${left} secrets`;
    const cards = () => el('div.book-recipes', {}, ...[...combos].sort((a, b) => Number(b === next) - Number(a === next) || Number(found.has(b.id)) - Number(found.has(a.id))).map((combo) => recipeCard(app, combo, combo === next)));
    if (i === at) {
      page.append(heading(group, known ? count : `${count} to find`), cards());
      return;
    }
    const fruits = el('span.fold-fruits');
    const leads = new Map<string, boolean>();
    for (const combo of combos) {
      const lead = leadOf(combo);
      if (lead) leads.set(lead, leads.get(lead) || found.has(combo.id));
    }
    for (const [lead, known] of [...leads].slice(0, 6)) fruits.append(el('img', { src: asset(ingredient(lead).img), alt: '', className: known ? 'known' : '', draggable: false }));
    const fold = el('button.fold', { ariaExpanded: 'false' }, el('b', {}, group), fruits, el('span', {}, count), el('i', {}, '▾'));
    let inside: HTMLElement | null = null;
    onTap(fold, () => {
      sfx.tap();
      if (inside) {
        inside.remove();
        inside = null;
      } else {
        inside = cards();
        fold.after(inside);
      }
      fold.ariaExpanded = String(Boolean(inside));
      // Opening or closing one changes whether there is more to scroll to.
      page.parentElement?.dispatchEvent(new Event('scroll'));
    });
    page.append(fold);
  });
  page.append(el('div.fold.sum', {}, el('span', {}, later ? `And ${later} more after these` : ''), el('span', {}, found.size ? `${COMBOS.filter((c) => found.has(c.id)).length} of ${COMBOS.length} secrets found` : `${COMBOS.length} secrets in the book`)));
  return page;
}

function collection(app: App): HTMLElement {
  const { save } = app;
  const seen = new Set(save.seen);
  const level = nextLevel(save);
  const count = INGREDIENTS.filter((i) => seen.has(i.id)).length;
  const full = count === INGREDIENTS.length;
  const page = el(
    'div.book-page',
    {},
    el(
      'div.book-split.slim',
      {},
      nextStep(view(app), full ? 'The shelves are full!' : 'Fill up the shelves!', full ? 'You have found everything there is to blend.' : `Collect fruit in ${WORLDS[level.world].name} to see what's hiding here.`, playStep(app, level)),
      el('div.book-panel.book-sums', {}, total(picture('assets/fruits/apple.png'), count, INGREDIENTS.length, 'ingredients')),
    ),
  );
  for (const cat of new Set(INGREDIENTS.map((item) => item.cat))) {
    const items = INGREDIENTS.filter((item) => item.cat === cat);
    const shelf = el('div.book-panel.shelf-items');
    for (const item of items) {
      const have = save.inventory[item.id] ?? 0;
      shelf.append(
        seen.has(item.id)
          ? el('div.item', {}, el('div.disc.on', {}, picture(item.img, item.name), have ? el('b.count', {}, String(have)) : null), item.name)
          : el('div.item', {}, el('div.disc.unseen', {}, picture(item.img)), '???'),
      );
    }
    page.append(heading(CATEGORY_LABEL[cat], `${items.filter((item) => seen.has(item.id)).length} of ${items.length} found`), shelf);
  }
  return page;
}

/** Stars, best times and places in races, a world at a time. */
function records(app: App): HTMLElement {
  const { save } = app;
  const played = LEVELS.filter((l) => save.levels[l.id]);
  const starsIn = (levels: Level[]) => levels.reduce((sum, l) => sum + (save.levels[l.id]?.stars ?? 0), 0);
  // The one free race leaves a result to show, too.
  const racing = racesUnlocked() || played.some((l) => save.levels[l.id].races);
  const level = nextLevel(save);

  const table = el('div.book-panel.record-world');
  const picks = WORLDS.map((world, index) => {
    const levels = LEVELS.filter((l) => l.world === index);
    const open = worldOpen(app, index);
    const complete = levels.every((l) => save.levels[l.id]);
    const tag = !open ? el('span.tag', { innerHTML: padlock(false) }, 'Locked') : complete ? el('span.tag', {}, '✓ Complete') : index === level.world ? el('span.tag.now', {}, '▶ Playing now') : null;
    const pick = el(
      `button.book-panel.world-pick${open ? '' : '.shut'}`,
      {},
      el('div.scene', { innerHTML: SCENES[index] }),
      tag,
      el('div.world-facts', {}, el('b', {}, world.name), el('span', {}, picture(open ? STAR : 'assets/ui/star-empty.png'), el('b', {}, String(starsIn(levels))), ` of ${levels.length * 5}`), open ? bar(starsIn(levels), levels.length * 5) : el('p', {}, waitsFor(save, index))),
    );
    onTap(pick, () => {
      sfx.tap();
      choose(index);
    });
    return pick;
  });

  const choose = (index: number) => {
    picks.forEach((pick, i) => {
      pick.classList.toggle('on', i === index);
      pick.ariaPressed = String(i === index);
    });
    const levels = LEVELS.filter((l) => l.world === index);
    const done = levels.filter((l) => save.levels[l.id]);
    const won = done.reduce((sum, l) => sum + Object.values(save.levels[l.id].races ?? {}).filter((place) => place === 1).length, 0);
    const open = worldOpen(app, index);
    const play = open ? el('button.btn.green.small', { ariaLabel: `Play ${WORLDS[index].name}` }, '▶ Play') : null;
    if (play)
      onTap(play, () => {
        sfx.tap();
        app.world = index;
        app.show('map');
      });
    // With Legendary there are four places to a row, and no room for their names.
    const crowded = done.some((l) => legendaryOpen(save.levels[l.id]));
    const rows = el(`div.record-rows${racing ? '.racing' : ''}${crowded ? '.crowded' : ''}`);
    if (done.length) rows.append(el('div.record.head', {}, el('span', {}, 'Level'), el('span', {}, 'Name'), el('span', {}, 'Stars'), racing ? el('span', {}, '🏁 Races') : null, el('span', {}, 'Best time')));
    else rows.append(el('p', {}, open ? 'No records yet. Play a level to set your first best time!' : `${waitsFor(save, index)}.`));
    for (const each of done) {
      const record = save.levels[each.id];
      rows.append(
        el(
          'div.record',
          {},
          el('span', {}, String(each.label)),
          el('span.record-name', {}, picture(ingredient(each.fruit).img), each.name),
          stars(record.stars),
          racing ? raceMedals(record.races, DIFFICULTIES.filter(({ id }) => id !== 'legendary' || legendaryOpen(record))) : null,
          el('b', {}, sameCourse(each, record.courses) ? formatTime(record.time, true) : '-'),
        ),
      );
    }
    const fact = (value: number, label: string) => el('span', {}, el('b', {}, String(value)), ` ${label}`);
    table.replaceChildren(
      el('div.record-top', {}, el('h3', {}, WORLDS[index].name), fact(done.length, `of ${levels.length} levels`), fact(done.filter((l) => save.levels[l.id].stars === 5).length, 'five-star runs'), racing ? fact(won, 'races won') : null, play),
      rows,
    );
  };
  choose(level.world);

  return el(
    'div.book-page.records',
    {},
    el(
      'div.book-panel.record-total',
      {},
      picture(STAR),
      el('div', {}, el('b', {}, String(starsIn(LEVELS))), ` of ${LEVELS.length * 5} stars`),
      bar(starsIn(LEVELS), LEVELS.length * 5),
      el('span', {}, `${played.length} of ${LEVELS.length} levels`),
      el('div.record-now', {}, el('span', {}, "You're playing"), WORLDS[level.world].name),
      stepButton(playStep(app, level)),
    ),
    el('div.record-split', {}, el('div.world-picks', {}, ...picks), table),
  );
}

/** The smoothie book: everything the player has done, found and collected. */
export function bookScreen(app: App): HTMLElement {
  const stage = tallStage('book-stage', STALL);
  const pages = { Trophies: trophies, Records: records, Awards: awards, Recipes: recipes, Collection: collection };
  const body = el('div.book-body');
  const fade = fadeMore(body);
  const tabs = el('div.book-tabs');
  const open = (name: keyof typeof pages) => {
    body.replaceChildren(pages[name](app, (dialog) => stage.append(dialog)));
    body.scrollTop = 0;
    fade();
    tabs.querySelectorAll('button').forEach((tab) => tab.classList.toggle('on', tab.textContent === name));
  };
  for (const name of Object.keys(pages) as (keyof typeof pages)[]) {
    const tab = el('button.tab', {}, name);
    onTap(tab, () => {
      sfx.tap();
      open(name);
    });
    tabs.append(tab);
  }
  const close = el('button.round.book-close', { ariaLabel: 'Back to map' }, '✕');
  onTap(close, () => {
    sfx.tap();
    app.show('map');
  });
  stage.append(el('div.book', {}, el('h2', {}, 'Smoothie Book'), tabs, body, close));
  open('Trophies');
  return stage;
}
