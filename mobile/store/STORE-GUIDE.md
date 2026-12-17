# Putting Friendlies on Google Play and the App Store

Everything in this folder is ready to upload:

| File | Where it goes |
|---|---|
| `dblshot-friendlies-1.2.aab` | Google Play → Release → app bundle |
| `icon-512.png` | Google Play → Store listing → App icon |
| `feature-graphic-1024x500.png` | Google Play → Store listing → Feature graphic |

Links both stores ask for:

- Privacy policy: https://dblshot-friendlies.vercel.app/privacy
- Account deletion: https://dblshot-friendlies.vercel.app/account/delete
- Support email: hr@dblshot.co

**Back up the signing key now.** Copy `mobile/android/friendlies-release.keystore` and
`mobile/android/keystore.properties` to a password manager or a safe drive. Without them you can't
update the Android app (Play App Signing lets Google reset an upload key, but that takes days).

---

## Store listing text (use for both stores)

**App name:** Dblshot Friendlies

**Short description (80 chars max):**
Punch in, request leave and get approvals: the Dblshot team app.

**Full description:**

Friendlies is the internal app for the Dblshot team.

• Punch in and out by scanning the office QR code
• Request vacation, sick leave and work-from-home in a few taps
• Managers and the CEO approve or decline right from their phone
• Get a notification the moment your request is decided
• See your hours, balances and history in one place
• Take a break in the Break room with quick games and the office hunt

Friendlies is for Dblshot employees only. You need a @dblshot.co account to sign in.

**Category:** Business (Google Play) / Business (App Store)

**Screenshots:** take 4–6 on your own phone (home screen, punch screen, request form, approvals,
Break room). Google Play needs at least 2; the App Store needs 6.7" iPhone screenshots
(1290 × 2796), which you can take in the iPhone 16 Pro Max simulator.

**Reviewer demo account:** both stores need one because the app requires a login. Create an
employee account such as `review@dblshot.co` on the People page, set a password, and give it to the
store in the "App access" / "Sign-in information" section. Add a note that punching needs the
office QR code, so reviewers try the request and approval screens instead.

---

## Google Play

### 1. Developer account (once)

1. Go to https://play.google.com/console/signup and pay the one-time **$25**.
2. Choose **Organization** if Dblshot has a D-U-N-S number (free from Dun & Bradstreet, takes a
   few days). An organization account skips the testing rule in step 3.
3. Verify your identity (ID card or company documents). This can take a few days.

### 2. Create the app

1. Play Console → **Create app** → name "Dblshot Friendlies", App, Free.
2. Fill **App content**:
   - Privacy policy → the URL above
   - App access → "All or some functionality is restricted" → add the demo account
   - Ads → No
   - Content rating → fill the questionnaire (Business, no violence etc.) → Everyone
   - Target audience → 18+
   - Data safety → see the table below
   - Account deletion → the URL above
   - Government apps / financial features / health → No
3. **Store listing** → paste the text, upload the icon, feature graphic and screenshots.

**Data safety answers**

| Data | Collected | Shared | Purpose | Optional |
|---|---|---|---|---|
| Name, email | Yes | No | Account management, App functionality | No |
| Approximate / precise location | Yes | No | App functionality (punch at office) | Yes |
| Other user content (requests, notes) | Yes | No | App functionality | No |
| Device or other IDs (push token) | Yes | No | App functionality | Yes |

Encrypted in transit: **Yes**. Users can request deletion: **Yes**.

### 3. Release

- **Personal account (made after Nov 2023):** you must run a **closed test with at least 12
  testers for 14 days in a row** before Production is unlocked. Testing → Closed testing → create
  a track → add the team's Gmail addresses → upload the `.aab` → share the opt-in link.
- **Organization account:** go straight to **Production** → Create release → upload the `.aab`.
- **Only for the team, never public?** Use **Internal testing** (up to 100 people, no review wait),
  or publish as a **private app** through Managed Google Play if Dblshot uses Google Workspace.

Review usually takes 1–7 days for a new app.

### Updating later

Bump `versionCode` and `versionName` in `mobile/android/app/build.gradle`, then:

```bash
cd mobile && npx cap sync android && cd android && ./gradlew bundleRelease
```

Upload `app/build/outputs/bundle/release/app-release.aab`. Most changes (new features, UI) don't
need a store update at all because the app loads the live website.

---

## App Store (iPhone)

### What you need first

1. **A Mac with Xcode** (free from the Mac App Store, about 15 GB). Then run:
   ```bash
   sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
   ```
2. **Apple Developer Program**: https://developer.apple.com/programs/enroll — **$99/year**.
   Enroll as an organization (needs the D-U-N-S number) so the seller shows as Dblshot.

### Build and upload

```bash
cd mobile && npx cap add ios   # only the first time, if mobile/ios is missing
npx cap sync ios && npx cap open ios
```

In Xcode:

1. Select the **App** target → Signing & Capabilities → pick your team; bundle ID
   `co.dblshot.friendlies`.
2. Add the **Push Notifications** capability.
3. Set the version to 1.1, build 2.
4. Choose **Any iOS Device** → Product → **Archive** → Distribute App → App Store Connect → Upload.

### In App Store Connect (https://appstoreconnect.apple.com)

1. My Apps → **+** → New App → iOS, "Dblshot Friendlies", bundle ID `co.dblshot.friendlies`.
2. Paste the listing text, add screenshots, privacy policy URL, support URL.
3. **App Privacy** → same answers as the Google data safety table.
4. **App Review Information** → demo account + note: "Internal attendance app for Dblshot
   employees. Punching in uses a QR code printed in our office; use the request and approval
   screens to review."
5. Pick the build → Submit for review.

### The risk with Apple, and the options

Apple often rejects apps that are just a website in a wrapper (**guideline 4.2**) and apps meant
only for one company's staff (**guideline 3.2**). Friendlies is both, so expect a possible
rejection. Choose one of these:

| Option | Who can install | Review | Cost |
|---|---|---|---|
| **TestFlight** (recommended to start) | Up to 10,000 people by email/link | Light review | $99/yr |
| **Unlisted app** | Anyone with the link, hidden from search | Full review, then request unlisted | $99/yr |
| **Custom app via Apple Business Manager** | Only Dblshot's Apple Business account | Full review | $99/yr + free ABM |
| **Add to Home Screen** (today) | Anyone | None | Free |

TestFlight builds expire after 90 days, so upload a new build every few months.
The Add to Home Screen version already supports notifications and works well, so iPhone users can
keep using it while you go through Apple.
