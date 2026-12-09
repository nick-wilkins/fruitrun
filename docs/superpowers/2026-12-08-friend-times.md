# Friend times, a leaderboard per track, keeping a run on finish

Date: 2026-12-08. Branch `main` (Nick). Owner: Claude, implementing in session; one independent review at the end.

## Why

Children compare times with friends. A short code carries a time from one device to another, typed, read out or
pasted from WhatsApp, with no server: the App Store and Play privacy answers stay "Data Not Collected".

## Nick's decisions

- A code carries a time, not a ghost. No server, no online leaderboard.
- The friend's name is typed by whoever adds the code; it is not in the code.
- Each track's Best times becomes a leaderboard: your five best and your friends' times.
- Times, stars and the ghost are kept when the line is crossed. Fruit is still only kept by blending (option 1).
- Times show to the hundredth everywhere except the clock during a run, which stays at tenths.
- Screens shorter than 667 by 375 are not covered.

## Approaches considered

- The whole ghost packed into a pasted code: 640 to 1,550 characters (measured). Dropped: not typeable.
- Ghosts on a server behind a 12-character code, kept 30 days: dropped for the server, the privacy and store-label
  changes, and children's names leaving the device.
- Chosen: an 8-character code holding the time, decoded on the device.

## Design

- **The code**, `src/core/friends.ts`: 40 bits as 8 Crockford base-32 characters shown as `XXXX-XXXX`. 2 bits
  version, 7 bits level `n`, 5 bits course layout (`COURSES`), 16 bits time in hundredths, 10 bits check. Read
  case-blind, ignoring spaces and dashes, with O as 0 and I or L as 1, and found inside a longer pasted message.
- **Checks when adding**, in order: unreadable or failed check ("That code doesn't look right"); time faster than
  half the five-star time (same message); set on an older layout of the track; a track not reached yet (named,
  with its world); on a track card, a code for another track (named, with "Take me there" if it is open). Tracks
  are never paid for, so there is no locked case.
- **Kept** in the player's save as `friends: Record<levelId, { name, time, courses }[]>`. The same name (ignoring
  case) replaces its old time. Names are cleaned like player names (12 letters). Times on an older layout are not
  shown. A friend's time can be removed from the leaderboard.
- **Sending**: "Share my time" in the leaderboard (for your best) shows the code large, with the track and time.
  Its Share button sits behind the grown-up gate and uses the share sheet, or copies the message where there is
  none: `I did Plum Path in 0:57.82 in Smoothie Scramble 🍑 Can you beat it? Code: 7K2M-QX4D`.
- **Adding**: "Add a friend's time" on each track card and in the map's top bar ("Friends").
- **Showing**: the track card's Best times button opens the leaderboard, ranked, friends' rows named and coloured.
  A solo run shows "Beat Sam: 0:57.82" (the quickest friend) under the clock. The results card adds a line: "You
  beat Sam by 1.24s!" or "Sam is still 0.80s ahead".
- **Keep on finish**: crossing the line keeps the save as the run left it except the fruit and ingredients won,
  and writes the ghost if it is a new best. Blend (or Cup points) adds the fruit. The note under the buttons says
  so.
- **Hundredths**: `formatTime(seconds, hundredths)`, cut not rounded. Friends are compared in whole hundredths.

## Global Constraints

- No file-path header comments or task-restating docblocks; comments are plain-English one-liners saying why.
- New behavioural tests are shown failing before the code and passing after. Mocks declare expected calls.
- Commits use explicit paths, never `git add -A`, `git add .` or `git commit -a`.
- Browser checks run with sound off, in a browser profile of their own.
- Nothing typed by a child leaves the device except through the grown-up gate's Share.
- An existing save must load unchanged; a save without `friends` is fine.
- Store uploads are Nick's.

## Tasks

1. Hundredths: `formatTime` gains `hundredths`; results card, leaderboard, Book and race order use it; HUD clock
   and star targets stay at tenths.
2. Keep on finish: `keepOnFinish(before, after): Save` in `src/core/progress.ts` (after's save with before's
   inventory); `src/main.ts` keeps it and the ghost at the line; blend keeps the whole draft. Retry note copy.
   Test: a finished run then a retry keeps time, stars and opened levels, not fruit.
3. Codes and friend times: `src/core/friends.ts` with `friendCode`, `readFriendCode`, `checkFriendCode`,
   `addFriendTime`, `removeFriendTime`, `friendTimes`. Tests: round trip; typo caught; pasted message; each check;
   same name replaces.
4. Screens: leaderboard, share, add-a-code dialogs (`src/ui/friends.ts`), level card and top bar entries, HUD
   target line, results line, styles.
5. Runtime verification.

## Runtime verification

Recorded below with PASS or FAIL: `npm test`, `npx tsc --noEmit`, `npm run build`, and the real screens in Chrome
at 667 by 375 with sound off.

## Results
Commits `8ae8331` (hundredths, keep on finish), `09c8cb1` (codes), `21397db` (screens).

- RED `tests/progress.test.ts` keepOnFinish: `keepOnFinish is not a function`; GREEN 24 passed.
- RED `tests/friends.test.ts`: cannot find `../src/core/friends`; GREEN 11 passed.
- PASS `npm test`: 18 files, 1038 tests. PASS `npx tsc --noEmit`. PASS `npm run build`.
- Runtime, Chrome at 667 by 375, sound off, throwaway player "Tester" in its own browser profile:
  - PASS level 1 finished hands-free in 0:41.86: before any button the stored roster held the level (4 stars,
    one time) and the ghost entry was written; the inventory was still empty. Retry kept the time.
  - PASS results card shows 0:41.86 and "Your time and stars are saved. The fruit is only kept if you blend."
  - PASS adding codes on Apple Orchard's leaderboard: a mistyped code said it doesn't look right; a Blossom Village
    code named "Lime Stall in Blossom Village" and not reached; a Banana Bend code said another track with
    "Take me there"; no name asked for one; with "Sam" it was kept (0:40.12), toasted, and the card reopened.
  - PASS leaderboard: Sam 0:40.12 first in green with a remove button, then You 0:41.86 with the day.
  - PASS share: the code shown large; "Send it" asked the grown-up sum; after it, the message and Share button.
  - PASS a solo run showed "Beat Sam: 0:40.12" under the clock; the results said "Sam is still 1.74s ahead" and
    the card fitted. Blend then added the 4 apples.
- Changed after a look: the track card's row of pills overflowed with a fourth ("Friend"), so adding a friend's
  time is on the card only before the track has a time, and in the leaderboard after. Codes are stirred so those
  for neighbouring tracks and times look unlike each other.
- Not checked: the share sheet itself on a device; the on-screen keyboard over the add dialog on a phone. The
  website's `site/play/` build was not rebuilt (its race order would show hundredths once it is).

## Review

`/code-review medium` over `bfbb816..21397db`, 7 findings:

- Fixed: a full list of 12 friends' times could silently drop a new one, and hidden old-layout times held places.
  Old-layout times now give up their places first; a time too slow to make the list says so. RED/GREEN:
  `expected [] to deeply equal [ 'Sam' ]`, then 12 passed.
- Fixed: Keep and blend (and Cup points) replaced the save with the draft, undoing a sound switch made on the
  results card. They now add only the draft's inventory to the save as it is.
- Fixed: "Take me there" read the code once when offered; it now reads the box when tapped.
- Fixed: a card whose own times are on an old layout had no way to add a friend's time.
- Fixed: removing a friend left the card behind out of date; closing the leaderboard now reopens the card.
- Fixed: the 5-bit layout and 16-bit time limits are noted beside `COURSES` and in the code.
- Not changed: an ingredient picked up counts as seen in the Book even if the run is retried. The save calls
  `seen` "every ingredient ever collected, whether or not any are left", which a retried run still did.
- PASS `npm test` 1039, `npx tsc --noEmit`. Runtime, same browser setup: switching sound on after level 2's finish
  survived Keep and blend, which added the bananas and left apples alone; removing Sam and closing reopened the
  track card with Sam gone.

## Nick's review, 2026-12-09

- Button words sat low (Arial Rounded in Chrome, and the same risk in any rounded font). Words on `.btn` and
  `.best-time` buttons now go in a `.label` span trimmed to the letters (`text-box: trim-both cap alphabetic`, which
  Chrome ignores on a button itself), with the trimmed space given back as margin so buttons keep their size.
  Measured: equal space above and below the letters on the top bar, Play, and the Best and Ghost pills.
  Browsers without `text-box` (iOS before 18.2) are unchanged. `setLabel` keeps it when a button's words change.
- Best and Ghost pills are one height; star targets sit next to their stars; the leaderboard has room under its
  heading.
- The grown-up gate is remembered for ten minutes after it is answered, for every gate. Kept on Send: it opens the
  share sheet, which leaves the app (Apple's Kids rules).
- A code for a track not reached offers "Add for later", which keeps it for that track; "Take me there" replaces
  Add instead of sitting beside it; editing either box brings Add back. Placeholders were already there.
- PASS: Add for later kept Mia on Lime Stall with a toast; a second Send within ten minutes skipped the sum.
