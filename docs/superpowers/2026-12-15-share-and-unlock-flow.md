# Sharing times and the unlock, made obvious

Date: 2026-12-15. Branch `main` (Nick). Owner: Claude, implementing in session; one independent review.
Follows `2026-12-08-friend-times.md` and `2026-11-22-free-taste-and-unlock-pitch.md`.

## Intent

Nick: make it plain that times can be shared, put sharing where it is wanted, and make the unlock easier to find and
more tempting. Before this, sharing sat six or more taps from the results card, the map's Friends button could only
add a code, and the free race ended without a word about the unlock.

Nick has design changes of his own to come, so this adds to the existing look and does not restyle it.

## Design

- **The challenge ticket.** The share card becomes a ticket with Pip on it. Once per player, after a solo run that
  sets a best time, it comes up by itself when the stars have landed: the time turns over into the code. Kept in the
  save as `ticket`.
- **Results card, solo runs:** a "Challenge" button between Retry and Keep and blend, sharing the best time on the
  track. It wiggles on a new best. Keep and blend stays the biggest, since the fruit is only kept by blending.
- **Track card:** a Share pill beside Best.
- **Friends on the map** opens a list of tracks with your time, the quickest friend's, and a share button each; a tap
  on a track opens its leaderboard. Adding a code is a button there.
- **After the free race,** without the unlock: a gold button with the place come and "Race on every level", leading to
  the unlock screen. The fruit won is kept on the way.
- **Map, without the unlock:** a gold "Unlock racing" in place of the greyed Cups.
- **Level 1's Race button** carries a FREE flag until the free race has been run.

Approaches considered: a pop-up after every run (nags, and pushing children to buy is against the stores' rules for
children's apps); only adding buttons (does not show that times can be shared). Chosen: one moment, then quiet buttons.

## Global Constraints

- No file-path header comments or task-restating docblocks.
- New behavioural tests are shown failing before the code and passing after. Mocks declare expected calls.
- Commits use explicit paths, never `git add -A`, `git add .` or `git commit -a`.
- Browser checks run with sound off, in a browser profile of their own.
- The share sheet and buying stay behind the grown-up gate.
- An existing save loads unchanged.

## Tasks

1. `myTimes` and `timedTracks` in `src/core/friends.ts`, with tests.
2. Ticket, Friends list, results card, track card, map and styles.
3. Runtime verification at 844 by 390, 667 by 375 and 1100 by 825.

## Results

- RED `tests/friends.test.ts`: `timedTracks is not a function`, then for friends' tracks first
  `expected [ 1, 3, 2 ] to deeply equal [ 3, 1, 2 ]`; GREEN 14 passed.
- PASS `npm test`: 18 files, 1041 tests. PASS `npx tsc --noEmit`. PASS `npm run build`.
- Runtime, Chrome, sound off, throwaway player:
  - PASS first solo finish: the ticket came up by itself, turned over, and was marked as shown. A later race set a
    new best without it.
  - PASS results card at 667 by 375 and 1100 by 825 (widened to 43em there: three buttons overflowed it).
  - PASS track card at 667 by 375 (widened to 38em; the ghost pill is now "👻 On"). FREE went once the race was run.
  - PASS Share, the sum, then the message with the code.
  - PASS after the free race: "You came 1st!" and "You came 3rd! Race on every level" to the unlock screen, with the
    fruit kept.
- Not checked: the share sheet and the ticket's animation on a device. `site/play/` was not rebuilt.

## Nick's review, 2026-12-15

- Play together: the buttons' words had taken the icon's size since the labels of 9 December. Fixed, with more
  padding, smaller icons and a wider card.
- Friends list: a tab per world, friends' tracks first with who is ahead, a half row and fade when there is more, and
  icon-only share buttons. PASS with 50 tracks at 667 by 375 and 1100 by 825.
- The world's name is at the bottom centre of the map. PASS: covers no level in any world at 667 by 375.
- The blender's ingredient pages can be swiped. PASS with touch input through Chrome's own protocol: on, back, stops
  at the last page, a short drag springs back, no swipe adds an ingredient, a tap still does.
- The ring round the next level drifted off as it grew, its offset being scaled with it. PASS: centred on the plinth
  in all three worlds.

## Review

`/code-review medium`, 2 findings, both fixed:

- The wider Unlock button pushed the top bar over Home on phones with a notch. The bar is smaller on phones. PASS at
  844 by 390 with 47px either side: with 340 stars and 25,000 points the bar starts at 168 and Home ends at 105.
- "Send it" took a tap before the ticket had turned over, where "Keep and blend" had been. PASS: ignored at 0.3s,
  works after.

Second pass over the changes since, 2 findings, both fixed:

- The smaller bar stopped at 950px wide, short of the largest iPhones. It now goes by height as well. PASS at 956 by
  440 with 62px either side, 340 stars and 25,000 points: Home ends at 128, the bar starts at 180. Also clear at 932,
  844 and 667; at 1100 by 825 they only just clear, by 1px, at those numbers.
- A tap that slid 10px counted as a swipe and was lost. It now takes the distance that turns a page, and there is no
  swiping with one page. PASS with touch input: taps sliding 12px and 14px add the ingredient.
- Third pass: clean.

## More from Nick, 2026-12-15

- The "New here" pill is centred on the track card. PASS on all 11 tracks that have one.
- The unlock screen has an X, and it and Back return to the track card when that is where it was opened from. PASS
  from a card, from the map and from Together; trying the free race does not reopen the card later.
- The blender's power button goes in when pressed, with or without anything in the jug, and stays in while blending.
- PASS `npm test` 1041, before the blender change; PASS `npx tsc --noEmit` and `npm run build` after it.
