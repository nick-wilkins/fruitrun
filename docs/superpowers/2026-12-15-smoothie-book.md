# The Smoothie Book, from five Paraframe frames

Date: 2026-12-15. Branch `main` (Nick). Owner: Claude, implementing in session; one independent review.

## Intent

Nick's frames (Paraframe board "Smoothie Scramble": trophies, records, awards, recipes, collection) are the five tabs
of one screen. Each tab opens with what to do next and a button for it, shows progress towards things rather than a
wall of grey, and says what opens a locked world.

## Decisions

- Built in `src/ui/book.ts` from the app's art, Pip, buttons, type and colours. One header for all five tabs: the
  recipes frame alone has a smaller title and plain tabs.
- The frames' drawn scenes, medal and glasses are kept as small SVGs (`src/ui/scenes.ts`): the app has no such art.
- Frames show a new player. Later states: the next step becomes blending when there is fruit in the basket; won,
  found and collected things are in colour; finished recipe groups fold.
- Recipe names and clues in the frame were the designer's placeholders. Ours are in `src/data/clues.ts`, one for each.
- Kept although the frames do not show it: places in races in Records for anyone racing, the older smoothies, how often
  Pip gave each verdict, how many of each ingredient are held.

## Global Constraints

- No file-path header comments or task-restating docblocks.
- New behavioural tests are shown failing before the code and passing after.
- Commits use explicit paths, never `git add -A`, `git add .` or `git commit -a`.
- Browser checks run with sound off, in a browser profile of their own.
- Award ids, names and when they are won do not change: saves hold the ids.

## Tasks

1. Awards count towards a goal; `nextLevel`, `nextAwards`, `nextRecipe`, `maskName` in `src/core/book.ts`; clues.
2. The five tabs and their styles; the old styles go.
3. Runtime verification against the frames at their own sizes, and at 667 by 375 and 844 by 390.

## Results
- RED `tests/book.test.ts`: cannot find `../src/core/book`; GREEN 10 passed.
- PASS `npm test`: 19 files, 1051 tests. PASS `npx tsc --noEmit`. PASS `npm run build`.
- PASS against the frames, Chrome: the frames are cut from a larger window, so each tab was rendered with the book at
  its frame's own size (windows 1713 and 1327 wide) and cut the same way. The book is within a pixel of every frame.
  Also rendered at the frames' raw sizes.
- PASS at 1579 by 946, 1207 by 739, 1203 by 751, 1221 by 742, 1220 by 755, 1100 by 825, 844 by 390 and 667 by 375, as a
  new player, part way and with everything done: nothing runs off sideways or is cut off.
- PASS recipe groups fold and unfold; a locked world has no Play; Play opens that world's map; Play level and Blend go
  where they say; a latest smoothie opens its card; the records table scrolls.
- Not checked on a device.

## Review

`/code-review medium`, 7 findings, all fixed, with RED/GREEN tests for the rules: the next level could be a locked
one; Blend for Super Blender goals went to the ordinary blender; "Every award won!" showed to players with racing
left; the Awards button did not always count towards its award; Recipes could send a player to a level without the
ingredient; honey counted as fruit; a locked world did not say which level wanted more stars. Second pass, 1 finding,
fixed: that hint names the world. Third pass: clean. PASS `npm test` 1055.

"The next level" test lays out every course in 4.9s, and failed once against the 5s limit. It now has 20s.
