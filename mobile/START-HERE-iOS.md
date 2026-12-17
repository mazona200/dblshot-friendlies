# Friendlies for iPhone: launch guide

Everything is already set up in this folder: the app project, icons, launch screen, permissions,
privacy manifest, notifications and the office-QR link. On the laptop that has Xcode you only need to
make the `.ipa` and send it to Apple.

App name **Friendlies** · Bundle ID **co.dblshot.friendlies** · Version **1.2** · iPhone only · iOS 15+

---

## 1. Make the .ipa (about 10 minutes)

1. Unzip this folder anywhere on the Mac that has Xcode.
2. Open **Xcode** once and sign in: **Xcode → Settings → Accounts → +** → your Apple ID
   (the one with the Developer Program). Let it finish loading your team.
3. Find your **Team ID**: developer.apple.com → Account → Membership details (10 letters/numbers).
4. In Terminal:

```bash
cd path/to/this/folder
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
./ios-build-ipa.sh YOUR_TEAM_ID
```

It needs internet (it downloads the plugins the first time). When it ends you get
`Friendlies-ipa/App.ipa`.

**If you'd rather click:** open `ios/App/App.xcodeproj` in Xcode → select the **App** target →
**Signing & Capabilities** → tick *Automatically manage signing* and pick your Team → set the
device to **Any iOS Device (arm64)** → **Product → Archive** → **Distribute App → App Store Connect → Upload**.

Xcode registers the app ID `co.dblshot.friendlies` and turns on Push Notifications and
Associated Domains for it automatically. If it says a capability is missing, add it by hand at
developer.apple.com → Identifiers → co.dblshot.friendlies.

## 2. Create the app in App Store Connect (once)

appstoreconnect.apple.com → **My Apps → +  → New App**
- Platform **iOS** · Name **Friendlies** · Language English · Bundle ID **co.dblshot.friendlies**
- SKU: `friendlies-ios` · User access: Full

## 3. Upload the .ipa

Install the free **Transporter** app (Mac App Store), sign in, drag in `App.ipa`, click **Deliver**.
After a few minutes the build shows under the app's **TestFlight** tab.

## 4. Try it first with TestFlight (recommended)

App Store Connect → your app → **TestFlight** → **Internal Testing** → add the team's Apple IDs
(they must be added under Users and Access first). They get the app through the TestFlight app. No
review wait for internal testers.

## 5. Send it to the App Store

On the app's **iOS App** version page fill in:

| Field | What to put |
|---|---|
| Subtitle | Attendance, time off, approvals |
| Promotional text | Punch in with the office QR, request time off and get approvals in one place. |
| Description | See below |
| Keywords | attendance,punch,leave,time off,HR,team,approvals,work from home |
| Support URL | https://dblshot-friendlies.vercel.app/login |
| Privacy Policy URL | https://dblshot-friendlies.vercel.app/privacy |
| Category | Business |
| Age rating | 4+ (answer No to everything) |
| Price | Free |
| Screenshots | 6.9" iPhone (1320×2868) or 6.5" (1284×2778), at least 3. Take them in the Xcode simulator with real data (⌘S). |

**Description**

> Friendlies is the internal app for the Dblshot team.
> • Punch in and out by scanning the office QR code
> • Request vacation, sick leave and work from home in a few taps
> • Managers and the CEO approve from their phone
> • Get a notification the moment a request is decided
> • See your hours, balance and history
> • Take a break in the Break room with quick games
> Friendlies is for Dblshot employees. A @dblshot.co account is required.

**App Privacy** (App Store Connect → App Privacy): data collected, all *linked to the user*, used for
*App Functionality*, *not used for tracking*: Name, Email, User ID, Precise Location (optional), Other
User Content, Device ID (notification token).

**App Review Information → Sign-in required**: give them a demo login. In the web app go to
People → Add a person: `review@dblshot.co`, then set its password. Add the note:
*"Internal attendance app for Dblshot employees. Punching in needs the QR code printed in our
office, so please review the request, approvals and Break room screens."*

**Export compliance**: the app already says it uses no non-exempt encryption.

Then pick the build and **Add for Review → Submit**. Review is usually 1–2 days.

### Likely questions from Apple
- *"Why isn't this a website?"* Apple can reject apps that are only a website. Friendlies uses the
  phone camera for the QR scanner, vibration, native notifications and opens from the office QR. Say that in the
  review notes.
- *"Is it for the public?"* If Apple says it is only for employees, choose **Unlisted App
  Distribution** (App Store Connect → Pricing and Availability) or **Custom App** through Apple
  Business Manager. TestFlight also works for the whole team in the meantime.

## 6. iPhone notifications (needs the website changed once)

The website sends iPhone notifications straight through Apple. Do this once:

1. developer.apple.com → **Keys → +** → name it *Friendlies push* → tick **Apple Push Notifications
   service (APNs)** → Continue → Register → **Download** the `.p8` file (you can only download it once!).
   Note the **Key ID** shown there.
2. Tell Claude: where you saved the `.p8`, the Key ID and your Team ID. Claude adds them to the
   website's settings (Vercel) and deploys. No new app build is needed.

That same Team ID also turns on opening the app when the office QR is scanned with the iPhone camera.

## 7. Updating later

Most changes need no app update, because the app loads the live website. Only if the app itself
changes: raise `CURRENT_PROJECT_VERSION` in Xcode (Signing → Build), run `./ios-build-ipa.sh` again and upload.

---

### What's in this folder

```
START-HERE-iOS.md     this guide
ios-build-ipa.sh      one command that makes App.ipa
ios/                  the Xcode project
node_modules/         the notification, scanner and vibration plugins the project uses
```

Don't move `ios/` away from `node_modules/`, because the project looks for the plugins next to it.
