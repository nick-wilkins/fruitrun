# Smoothie Scramble (fruitrun)

A kids' marble-run game for iPhone, iPad and Android. Roll Pip down a 3D course, win fruit for a fast time, grab extras on the way, then blend smoothies for points.

Three.js + TypeScript + Vite. Menu, map and blender are DOM/CSS over the supplied art; courses are generated in code.

## Run it

```sh
npm install
npm run dev      # http://localhost:5183, for working on the game in a desktop browser
npm test         # game rules, data and course checks
npm run ios      # build the game and copy it into the iPhone and iPad app
npx cap open ios # open the app in Xcode to run it in a simulator or on a device
npm run android  # build the game and copy it into the Android app
npx cap open android # open the app in Android Studio to run it in an emulator or on a device
```

The whole game is only played in the app. `npm run dev` is for working on it in a browser on this machine. The website serves one race a day, described below, and nothing else of the game.

The website at smoothiescramble.com is the plain pages in `site/` (a page about the game, privacy policy, terms and help), served by `server.mjs` with `npm start`. Pushing to `main` deploys it. Try it here with `PORT=3999 npm start`.

The website's race of the day is at `/play/`: one level of the first world, a new one each day in turn (`src/core/daily.ts`), raced against three computer marbles, three goes a day. The server counts the goes by address, in memory only (`goes.mjs`, asked at `/play/go`). Its page is `web/index.html` and `src/play.ts`. It is built into `site/play/` with `npm run build:play`, and that folder is committed, because the website is served as it stands: run the build and commit the result after changing the game. Its pictures and sounds are not copied; `server.mjs` serves `/play/assets/` from `public/assets/`. `npm run dev:play` runs it at http://localhost:5184/play/ (pictures and sounds are missing there; use `npm start` after a build to see it whole).

The game ships as an iPhone and iPad app (Capacitor, in `ios/`). Everything it needs is inside the app, so it plays with no connection. `fastlane ios beta` sends a build to TestFlight; see `fastlane/Fastfile`.

The same game ships as an Android app (Capacitor, in `android/`). Buying and playing together are two small Java plugins beside `MainActivity`, the twins of the Swift ones; on Android friends must be on the same Wi-Fi. `fastlane android build` makes the signed bundle, `fastlane android beta` sends it to Google Play's internal testing, `fastlane android listing` sends the store words and pictures in `fastlane/metadata/android`. The upload key and its passwords are outside the repo (`~/.gradle/gradle.properties`, `SMOOTHIE_RELEASE_*`), and `fastlane/.env` names the Google Play key (`PLAY_JSON_KEY_PATH`). `docs/superpowers/2026-11-30-google-play.md` has the Play Console steps.

The save lives in the app's own settings store (`src/platform.ts`), not the web view's storage, which a device may clear when it is short of space.

Landscape only. Steer by holding and sliding a finger or the mouse, or with the arrow keys (A/D also work).

## Where things are

- `src/data/` ingredients (28 fruits, 58 extras); `levels.ts` has the three worlds and their 68 levels: where each sits on its map, its fruit, and which level leads to it
- `src/core/` smoothie scoring and save/progress rules (kept in the app's settings store under `fruitrun.save.v1`)
- `src/game/sim.ts` the rules of a run, with no rendering: steering, speed, forks, every obstacle
- `src/game/pieces.ts` the library of course pieces; `courses.ts` the recipe for each level and the generator
- `src/game/themes.ts` the look of each level
- `src/game/track.ts`, `course.ts` track maths and the builder; `world.ts`, `run.ts`, `character.ts` what you see
- `src/ui/` menu, map, HUD/results and blender screens
- `tools/icons.py` makes the app icons for both stores, and Google Play's icon and header, from `tools/source/app-icon.png` and `fastlane/header` (needs Pillow)
- `tools/slice.py` cuts `tools/source/*.png` sticker sheets into `public/assets/` (needs Pillow)

## Changing levels

World 1 levels are a list of piece names in `RECIPES` in `src/game/courses.ts`; levels in worlds 2 and 3 get a recipe written for them automatically. Reorder, swap or add pieces and the generator fits them together; `npm test` proves the result does not hit itself and can be finished. Star times set themselves from a hands-free test run. New piece types go in `src/game/pieces.ts`.

If you change layouts, bump `COURSES` in `src/core/progress.ts` so best times set on the old ones stop counting. Friend codes carry the layout too (`src/core/friends.ts`), so a friend's time from an old layout is turned away; they also carry the level's `n`, so levels must keep their numbers.

In dev, the browser console has `__fr.play(7)` to jump into a level and `__fr.sim('smart', 'level-7')` for a good-line finish time.
