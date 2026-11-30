# Google Play: the Android app

Date: 2026-11-30. Branch `main`. Nick was away; decisions are logged below for him to overrule.

## Intent

Smoothie Scramble on Google Play with the same shape as the App Store: free, one purchase (`races_unlock`) that
opens races, cups and starting a game with friends, behind the grown-up sum. Everything ready so that only the
Play Console steps are left.

## Decisions

- **Capacitor's Android shell, same web game.** The iOS app is untouched apart from shared wording now chosen by
  platform; an iPhone or iPad shows exactly what it did.
- **Play Billing Library 8.3.0** in a small Java plugin in the app (`StorePlugin.java`), the twin of
  `StorePlugin.swift`: no server, no third party SDK. 9.x exists but 8.3 is the newest I know the shape of, and it
  meets Google's two year rule.
- **Same product ID, `races_unlock`**, a one-time product that is never consumed. Each purchase is acknowledged on
  the device (Google refunds one that is not within three days).
- **Ask to Buy becomes Play's pending purchase** (a parent approving, or cash in a shop): the same "waiting for a
  grown-up" screen, and races open by themselves when it goes through.
- **Playing together uses the network's own service discovery (NSD) and plain sockets** (`NearbyPlugin.java`),
  speaking the iOS app's language: service `_smoothierace._tcp`, one line of text a message. Android has no
  equivalent of Apple's router-free link, so on Android everyone must be on the same Wi-Fi, and the words say so.
  An Android device and an iPhone on the same Wi-Fi should find each other; that is not yet tried.
- **No permission question on Android**, so the "One thing first" screen is skipped there.
- **Its own upload key**, not Make Me a Cocktail's: `~/.secrets/smoothiescramble-upload.jks`, alias `upload`, with
  its passwords in `~/.gradle/gradle.properties` (`SMOOTHIE_RELEASE_*`). One key leaking should not touch the other
  app. SHA-256 `66:41:AB:77:9F:BB:E3:A3:22:77:7B:4F:16:53:F8:05:1F:35:78:AE:7C:CD:07:50:D7:00:29:8D:21:B3:F3:FD`.
- **The Play key** is the service account both other apps use (`~/.secrets/google-play-service-account.json`),
  named in `fastlane/.env` as `PLAY_JSON_KEY_PATH`.
- **Full screen, landscape, bars hidden**; a swipe from an edge shows them for a moment. On a WebView older than
  140 Capacitor keeps the page clear of a camera cutout with a sky-blue strip instead of drawing under it.
- **Listing words** are the approved App Store ones with two changes: "iPhone or iPad" became "phone or tablet on
  the same Wi-Fi", and the Family Sharing line is gone (Play's Family Library does not cover in-app purchases).
- **Screenshots**: tablet ones are the approved iPad ones. Phone ones were retaken from the game at 2640 by 1320,
  because Play refuses anything wider than 2:1 and cropping the iPhone ones cut the buttons at the edges.
- **The website is not changed.** It still says iPhone and iPad; see "For Nick".
- **The tester's switch** is in debug builds only, as on iOS.

## Global Constraints

- No file-path header comments or task-restating docblocks.
- Commits use explicit paths.
- No new automated tests: the rules live in two Java plugins with no test target, and the TypeScript change is
  wording. The existing suite must stay green.
- Nothing is uploaded to Google Play that Nick has not asked for.

## What is where

- `android/`: the app. `MainActivity.java`, `StorePlugin.java`, `NearbyPlugin.java` under
  `app/src/main/java/com/smoothiescramble/app/`.
- `src/platform.ts`: `ANDROID`, used by the wording in `src/ui/unlock.ts`, `party.ts` and `menu.ts`.
- `src/style.css`: the safe area also reads the values Capacitor hands the page on Android.
- `tools/icons.py`: now also makes the Android icons, the Play icon and the feature graphic.
- `fastlane/metadata/android/en-GB/`: title, short and full description, icon, feature graphic, screenshots.
- `fastlane/Fastfile`: `android build`, `android beta`, `android listing`, `android release`; `bump` moves both
  build numbers.

## Runtime verification

Run 2026-11-30.

- PASS `tsc --noEmit`; `npm test` 1026 passed.
- PASS `fastlane android build`: a release bundle, `jarsigner -verify` says "jar verified" (the upload key).
- Android emulator (API 36, WebView 133), debug build:
  - PASS starts in landscape with the bars hidden; menu, new player, map.
  - PASS a level runs in 3D with its HUD.
  - PASS the player is still there after the app is killed and reopened (the settings store).
  - PASS Together shows the Android words with no "One thing first"; Join a game starts the system's search for
    `_smoothierace._tcp` (seen in the device log) and shows "Looking for games nearby".
  - PASS Cups is locked; the unlock screen opens with its films playing.
  - PASS with no Google Play account on the emulator the price and ownership requests fail cleanly ("Service
    connection is disconnected"), the game carries on locked and shows no price.
- PASS read-only question to Google Play with the key: "Package not found: com.smoothiescramble.app". The key
  works; the app has not been made in the Play Console.
- NOT RUN, needs the app in the Play Console and a real device: the Google Play purchase sheet, the price,
  a test purchase, restore after reinstall, a pending purchase arriving later, a refund locking races again.
- NOT RUN, needs two devices on one Wi-Fi: hosting, joining and racing between two Androids, and between an
  Android and an iPhone or iPad.
- NOT RUN: any upload. The key cannot create an app, so there is nothing to upload to yet.

## Review

`/code-review medium`, three rounds, the last clean.

- Round one, fixed: the signed check could not fail (jarsigner answers 0 for an unsigned bundle); a tablet on
  Android 16 could turn the game upright (the app is now declared a game, which keeps the landscape lock); a friend
  who vanished was not noticed for minutes; lines to a stalled device piled up without limit; a second tap on
  Unlock could steal the first one's answer; joining could fail on an address of the newer kind (each address is
  now tried, the plain kind first); a pending purchase on Android is now "waiting for the payment to go through",
  since on Play it is not always a grown-up being asked.
- Round two, fixed: the fix for noticing a lost friend would have crashed Android 7, and did nothing while no
  lines were being sent. It is now kept to Android 8 and later, and asks after two quiet seconds.
- After the fixes: `tsc --noEmit` clean, `fastlane android build` signed, and the emulator pass of Together and
  Join repeated with no crash. `npm test` was run before the fixes (1026 passed); the only TypeScript changed
  after it is one line of wording.
- Not checked on a device: that a lost friend is in fact noticed in about five seconds.

## For Nick

1. **Back up the upload key**: `~/.secrets/smoothiescramble-upload.jks` and the four `SMOOTHIE_RELEASE_*` lines in
   `~/.gradle/gradle.properties`. They exist only on this Mac.
2. **Play Console, create the app**: name Smoothie Scramble, default language English (United Kingdom), Game, Free.
   Package `com.smoothiescramble.app` is set by the first upload. Under Users and permissions give the service
   account access to the new app if it does not have all apps.
3. **`fastlane android beta`**: builds and uploads to internal testing as a draft. Accept Play App Signing when
   asked. (The very first bundle of a new app may have to be dragged into the console by hand:
   `android/app/build/outputs/bundle/release/app-release.aab` after `fastlane android build`.)
4. **Create the product** (Monetise, Products, One-time products): ID `races_unlock`, name and description as in
   App Store Connect, £2.99, active. It cannot be made until a build with billing has been uploaded.
5. **`fastlane android listing`**: sends the words, icon, feature graphic and screenshots. Look at the five phone
   screenshots first (`fastlane/metadata/android/en-GB/images/phoneScreenshots/`): they are new.
6. **App content forms**, console only: privacy policy `https://smoothiescramble.com/privacy/`; ads: none; data
   safety: nothing collected or shared; target audience 6 to 8, which brings the Families policy forms; content
   rating questionnaire; app access: all open, no sign-in.
7. **Testers**: add yourself as a licence tester (Settings, Licence testing) to buy without paying, then try the
   purchase, restore and a game between two devices from the internal track.
8. **`fastlane android release`** when happy (`submit:false` first to have Google check it). A new personal
   developer account must run a closed test with 12 testers for 14 days before production; an organisation
   account need not.
9. **Website**: the privacy page says "iPad or iPhone" and asks about a local network permission, About says "on
   iPhone and iPad", and the footer names only Apple. Worth a pass, and a Google Play badge, before Android is
   on sale.
