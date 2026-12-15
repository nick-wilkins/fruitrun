# App Store release, 1.0.0

## Intent

Get Smoothie Scramble 1.0.0 onto the App Store: Kids Category (ages 6 to 8), free, one non-consumable unlock
(`races_unlock`).

## State of App Store Connect when this began (read with the API key, 2026-11-23)

- App record exists: name, subtitle "Roll, race and blend smoothies", primary category Games, age rating 4+, Kids
  age band 6 to 8, primary language en-GB.
- Version "1.0" in Prepare for Submission with nothing filled in: no description, keywords, screenshots, support
  or privacy address, copyright, review details or build. Builds are 1.0.0, so the version is renamed on upload.
- `races_unlock`: Missing Metadata. It has a name, description and a price (base GBR); it has no review screenshot.
- Builds 1 to 9 are valid on TestFlight. Encryption is declared as none.

## Decisions from Nick, 2026-11-23

- Privacy and support pages go on his own website. Addresses to come.
- The music is from a licensed library: the listing declares third-party content with rights held.
- The tester's switch is for Xcode builds only.
- Fix both older bugs before release (see below).

## Done

1. **Progress never saved over what could not be read.** `loadRoster` (`src/core/players.ts`) asks the store up to
   five times. If it never answers, or holds players that cannot be read and cannot be copied aside, nothing is
   saved that session, ghosts included. A roster read in part is copied to `fruitrun.players.v1.lost.<time>` first.
2. **A join that never connects gives up.** Ten seconds for each step of joining, then "The game has ended."
3. **Tester's switch** compiled into Debug builds only.
4. **Listing words** in `fastlane/metadata`: description, keywords, promotional text, copyright, review notes.
5. **Screenshots** in `fastlane/screenshots/en-GB`: five at 2868 by 1320 (iPhone 6.9") and five at 2752 by 2064
   (iPad 13"), taken from the game in a browser at those sizes. The purchase's review screenshot is
   `fastlane/iap/races_unlock-review.png`.
6. **Lanes:** `fastlane ios listing` sends words and screenshots; `fastlane ios release` builds, uploads and submits
   (`submit:false` to upload only). An approved build waits to be released by hand.
7. The privacy draft now says joining is free.

## Global Constraints

- No file-path header comments or task-restating docblocks.
- New behavioural tests shown failing first. Commits use explicit paths.
- Nothing is sent to App Store Connect until Nick has approved the words and pictures.

## Tests and review

- 9 new tests, each seen failing first: 7 for reading players at launch, 2 for giving up on a join. 1010 pass.
- `/code-review medium`, three rounds on the fixes. Round one found the first design could stop saving altogether
  and could still overwrite; it was replaced. Round two found a second loss could go uncopied and ghosts were still
  written; fixed. Round three: clean.

## Runtime verification

- PASS, browser: the game starts with its players after the change, a save is written and read back, no copy is
  kept aside when nothing is wrong.
- NOT RUN: the failing-store paths outside tests (they need a store that fails), and anything on a device.
- Store steps: recorded below as they are done.

## Still to do

For Nick:
- Host the privacy and support pages; give the two addresses (they also go into `src/data/links.ts`).
- App Privacy in App Store Connect: "Data Not Collected" (the key cannot set it).
- Confirm the Paid Apps agreement, tax and banking are active (needed for the purchase).
- Review contact: name, phone, email.
- Add the purchase's review screenshot, and attach the purchase to the version before submitting (a first purchase
  must go in with a version).
- Approve the words and screenshots.

Then: `fastlane ios listing`, build 10, `fastlane ios release`.

## The website, 2026-11-23

Nick's decisions: `ios` is merged into `main`, which is the branch from now on. smoothiescramble.com (Laravel Cloud,
deploys on a push to `main`) stops serving the game and becomes a page about it, with a privacy policy, terms and
help. The game stays playable in a browser on this machine with `npm run dev`. Contact address:
hello@smoothiescramble.com. The listing words and screenshots are approved.

- `site/`: plain pages, no build. `/`, `/privacy/`, `/terms/`, `/support/`. The privacy and help words are the old
  `docs/store` drafts (removed; `site/` is now the only copy). The terms are new and have not been read by a lawyer.
- `server.mjs` (from the old `main`) serves `site/` only, with `npm start`. `dist` is never served, so the game is
  not on the web whatever the deploy builds.
- `site/sw.js` and `site/registerSW.js` remove the service worker the old playable version left in visitors'
  browsers, which would otherwise keep showing them the cached game.
- The App Store badge is Apple's own artwork. It is not a link until the game is on sale: a note in
  `site/index.html` says what to swap in (`https://apps.apple.com/app/id6836531016`).
- The game's Grown-ups screen now links to `/privacy/` and `/support/`, and the listing has the three addresses.

Checked in a browser against `PORT=3999 npm start`: every page answers 200, an unknown path and a path out of
`site/` answer 404, no sideways scroll at 1280 or 390 wide, every picture loads.

## Store steps done, 2026-11-23

- PASS: smoothiescramble.com serves the new pages (`/`, `/privacy/`, `/terms/`, `/support/` all 200) after the push.
- PASS: `fastlane ios listing` set the version to 1.0.0 and sent the description, keywords, promotional text,
  copyright and the three addresses.
- PASS: all ten screenshots are in App Store Connect (`fastlane ios listing words:false`). The first try stalled on
  Apple's side with nine of ten; the retry sent all ten.
- NOT DONE: the notes for the reviewer. Apple refuses them until the review contact (name, phone, email) is filled
  in. Once Nick has entered those in App Store Connect, `fastlane ios listing` sends the notes.
- PASS: build 10 (1.0.0) uploaded to TestFlight with `fastlane ios beta`. It has the fixes, the page links and no
  tester's switch.
- NOT RUN on a device: the Privacy and Help buttons opening Safari from the Grown-ups screen.

## 1.0.1 (2026-12-03)

- `fastlane bump version:1.0.1`: iOS build 11, Android versionCode 2.
- PASS `fastlane android beta status:completed`, then `android release submit:false` and `android release`: 1.0.1 (2)
  promoted to production with the release notes (`metadata/android/en-GB/changelogs/2.txt`; the release lane now
  sends changelogs).
- FAIL `fastlane ios release`: 1.0.0 was still Waiting for Review. Build 11 uploaded and is VALID, but deliver renamed
  the version in review to 1.0.1 and Apple refused to swap its build. The version was renamed back to 1.0.0 (build 10,
  still in review). Once 1.0.0 was live, 1.0.1 went with the build already uploaded (below).
- Lesson: `ios release` treats a version waiting for review as editable. Check its state in App Store Connect first.
- Google Play 1.0.0 had not gone live either: it was still in review (the 177 countries and rest of world were in
  Changes in review alongside it). 1.0.1 replaced it on production, so 1.0.1 is the first public Android release.
- Google Play: `android release` sends the update for review by itself. The dashboard can show "Not yet sent for
  review" for a few minutes while Play runs its quick checks; Publishing overview shows it under Changes in review.
- PASS (2026-12-08) `fastlane ios release build:11`: 1.0.0 was Ready for Sale. The lane's new `build:` option submits a
  build already uploaded (re-uploading build 11 would be refused as a duplicate). 1.0.1 (11) is Waiting for Review with
  release type After Approval.
- `ios release` now sets automatic release: an approved version goes on sale by itself, with no button press.

## 1.0.2 (2026-12-08)

The results card fits a phone (`2329afd`) and Plum Path's five stars at 55.5 (`da75dd2`).

- `fastlane bump version:1.0.2`: iOS build 12, Android versionCode 3. Notes in `metadata/en-GB/release_notes.txt` and
  `metadata/android/en-GB/changelogs/3.txt`.
- iOS 1.0.1 (11) was still Waiting for Review. Its review submission was cancelled through the App Store Connect API
  (spaceship `cancel_submission`), leaving 1.0.1 Developer Rejected and editable.
- PASS `fastlane android beta status:completed`, `android release submit:false`, `android release`: 1.0.2 (3) promoted
  to production with its notes.
- PASS `fastlane ios release`: 1.0.1 renamed to 1.0.2, build 12 processed, selected and submitted. 1.0.2 is Waiting for
  Review, release type After Approval.

## 1.0.3 (2026-12-09)

Friend times and leaderboards, runs kept at the line, hundredths (`docs/superpowers/2026-12-08-friend-times.md`).

- `fastlane bump version:1.0.3`: iOS build 13, Android versionCode 4. Notes approved by Nick, in
  `metadata/en-GB/release_notes.txt` and `metadata/android/en-GB/changelogs/4.txt`.
- iOS 1.0.2 was already Ready for Sale, so nothing needed cancelling.
- PASS `fastlane android beta status:completed` and `fastlane android release`: 1.0.3 (4) promoted to production,
  completed; the production track now holds only 1.0.3.
- Play Console (Nick, 09:55): Android 1.0.2 never went live; 1.0.3 replaced it in review. Live on Android is 1.0.1 (2).
- PASS `fastlane ios release`: build 13 processed, selected and submitted for review, released automatically on approval.

## 1.0.4, 2026-12-15

- `fastlane bump version:1.0.4`: iOS build 14, Android versionCode 5. Nick approved the notes and asked for both to go
  live by themselves. Built from `f29e60f`.
- App Review notes: the way to the purchase is now "Unlock racing" in the top bar, and sending a time is behind the gate.
- PASS `fastlane android beta status:completed`, `android release submit:false`, `android release`: 1.0.4 (5) is on
  production as completed.
- PASS `fastlane ios release`: build 14 processed, selected and submitted. 1.0.4 is Waiting for Review, release type
  After Approval. 1.0.3 was Ready for Sale, so nothing in review was replaced.
- Not tried on a device before it was sent.
