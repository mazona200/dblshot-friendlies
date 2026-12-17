#!/bin/bash
# Builds the Friendlies .ipa for the App Store on a Mac with Xcode.
# Usage:  ./build-ipa.sh YOUR_TEAM_ID
# Your Team ID: developer.apple.com → Account → Membership details (10 letters/numbers).
set -euo pipefail
cd "$(dirname "$0")/ios/App"

TEAM_ID="${1:-${APPLE_TEAM_ID:-}}"
if [ -z "$TEAM_ID" ]; then
  echo "Missing Team ID. Run:  ./build-ipa.sh ABCDE12345"
  echo "Find it at developer.apple.com → Account → Membership details."
  exit 1
fi
if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Xcode isn't ready. Install Xcode from the App Store, open it once, then run:"
  echo "  sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  exit 1
fi

OUT="$(cd ../.. && pwd)/Friendlies-ipa"
rm -rf build "$OUT"
mkdir -p build "$OUT"

cat > build/ExportOptions.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>$TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>destination</key><string>export</string>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><true/>
</dict></plist>
PLIST

echo "▶ 1/2  Archiving (the first run downloads the plugins, this takes a few minutes)…"
xcodebuild -project App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath build/Friendlies.xcarchive \
  -allowProvisioningUpdates DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic archive | tail -25

echo "▶ 2/2  Making the .ipa…"
xcodebuild -exportArchive -archivePath build/Friendlies.xcarchive \
  -exportPath "$OUT" -exportOptionsPlist build/ExportOptions.plist -allowProvisioningUpdates | tail -15

echo
echo "✅ Done:  $OUT/App.ipa"
echo "Upload it with the free 'Transporter' app (Mac App Store): sign in, drag App.ipa in, click Deliver."
