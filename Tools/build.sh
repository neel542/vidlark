#!/bin/bash
# Builds dist/Vidlark.app. Run: bash Tools/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# The Command Line Tools without Xcode can come with an SDK newer than their own compiler plugins:
# the macOS 27 one declares SwiftUI's @State as a macro and the tools have no plugin for it, so
# nothing with @State compiles. When that is so, the newest older SDK that does compile is used.
SDK=()
PROBE="$(mktemp -d)"
printf 'import SwiftUI\nstruct Probe: View { @State var n = 0; var body: some View { Text("\\(n)") } }\n' > "$PROBE/probe.swift"
if ! swiftc -typecheck "$PROBE/probe.swift" >/dev/null 2>&1; then
  while IFS= read -r sdk; do
    if swiftc -typecheck -sdk "$sdk" "$PROBE/probe.swift" >/dev/null 2>&1; then
      SDK=(--sdk "$sdk")
      echo "The newest SDK here needs Xcode to build SwiftUI, so building against $sdk"
      break
    fi
  done < <(ls -d "$(xcode-select -p)"/SDKs/MacOSX[0-9]*.sdk 2>/dev/null | sort -rV)
  [ ${#SDK[@]} -gt 0 ] || echo "warning: no SDK here builds SwiftUI. Install Xcode, or the build below will fail."
fi
rm -rf "$PROBE"
build() { swift build -c release ${SDK[@]+"${SDK[@]}"} "$@"; }

build --product Vidlark
FINISH=1
build --product vidlark-finish || { FINISH=0; echo "warning: vidlark-finish did not build; recordings will save without finishing"; }
BIN="$(build --show-bin-path)"

# The certificate is looked for before anything is replaced. A Vidlark.app that is signed with one
# keeps its permissions and can record the screen, and an ad hoc build cannot, so without a
# certificate the new build goes beside it instead of over it.
IDENTITY="$(security find-identity -v -p codesigning | grep -m1 -E '"Apple Development|"Developer ID Application' | sed -E 's/.*"(.*)"/\1/' || true)"
APP="${VIDLARK_APP:-dist/Vidlark.app}"
if [ -z "$IDENTITY" ] && [ -d "$APP" ] && codesign -dv "$APP" 2>&1 | grep '^TeamIdentifier=[A-Z0-9]' >/dev/null; then
  echo "warning: no Apple Development certificate on this Mac, and $APP is signed with one."
  APP="${APP%.app}-unsigned.app"
  echo "         It is left as it is. The new build goes to $APP and cannot record the screen."
fi
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN/Vidlark" "$APP/Contents/MacOS/Vidlark"
[ "$FINISH" = 1 ] && cp "$BIN/vidlark-finish" "$APP/Contents/MacOS/vidlark-finish"
cp Tools/Info.plist "$APP/Contents/Info.plist"

# The icon is drawn by the app itself, then packed into an .icns.
TMP="$(mktemp -d)"
"$APP/Contents/MacOS/Vidlark" --render-icon "$TMP/icon.png"
mkdir "$TMP/AppIcon.iconset"
for s in 16 32 128 256 512; do
  sips -z $s $s "$TMP/icon.png" --out "$TMP/AppIcon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -z $((s * 2)) $((s * 2)) "$TMP/icon.png" --out "$TMP/AppIcon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$TMP/AppIcon.iconset" -o "$APP/Contents/Resources/AppIcon.icns"
rm -rf "$TMP"

# Signing. macOS 15 and later refuse screen recording to ad hoc signed apps, so an Apple
# Development certificate is needed (free: Xcode > Settings > Accounts, add your Apple ID,
# then Manage Certificates > + > Apple Development). It also keeps permissions across rebuilds.
if [ -n "$IDENTITY" ]; then
  [ "$FINISH" = 1 ] && codesign --force --sign "$IDENTITY" "$APP/Contents/MacOS/vidlark-finish"
  codesign --force --sign "$IDENTITY" --identifier app.vidlark.mac "$APP"
  echo "Signed with: $IDENTITY"
else
  [ "$FINISH" = 1 ] && codesign --force --sign - "$APP/Contents/MacOS/vidlark-finish"
  codesign --force --sign - --identifier app.vidlark.mac \
    --requirements '=designated => identifier "app.vidlark.mac"' "$APP"
  echo "warning: no Apple Development certificate found. Signed ad hoc, so screen recording will be refused."
fi
echo "Built $APP"
