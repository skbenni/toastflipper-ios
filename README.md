# Toast Flipper iOS build scaffold

This project wraps the local game web app in Capacitor's iOS WKWebView. Touch input uses the game's Pointer Events and `touch-action` handling, with a mobile viewport and mobile WebView mode. Steam login and the Electron save bridge are absent on iOS; progress stays in WebView local storage. The iOS build is locked to landscape on iPhone and iPad. Capacitor 8 targets iOS 15+ and uses Xcode 26 in the workflow.

## Build with GitHub Actions

1. Put this folder in a **private** GitHub repository. The game files are copied from a Steam installation and should not be published publicly.
2. Push to `main` or `master`, or start **Build unsigned iOS IPA** from the Actions tab.
3. Download the `Toast-Flipper-unsigned-IPA` artifact from the completed workflow run.

The workflow creates an **unsigned** `.ipa` and needs no Apple signing secrets. iOS will not install that IPA directly: it must be signed later with a valid Apple development/distribution profile. For App Store or device testing, use the matching profile and follow Apple's signing/export steps.

## Updating the copied game files

The `www` directory is a snapshot of the installed game's web source and assets. Re-copy it from `Toast Flipper/resources/app/src` when the game updates, then keep the iOS-only `dev-flags.js` and viewport changes described above.


