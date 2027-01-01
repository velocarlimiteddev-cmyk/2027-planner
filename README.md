# 2027 Planner

A digital planner for 2027. One Flutter app for iPhone, Android and Windows.

- Year, month, week and day views
- Tasks, events and notes on any day
- Goals with steps, for the year or a month
- Habits with streaks and a year at a glance
- Reminders
- Search
- Light and dark, your own colour, six papers
- 
- Works offline with no account; everything stays on the device
- Export and import a backup file

## Status

| Version | State |
| --- | --- |
| iPhone | Built and run in the iOS Simulator. Not tried on a real iPhone, not on the App Store |
| Android | Test APK built and run on an Android 16 emulator. Not tried on a real phone, no download yet |
| Windows | EXE built on GitHub (Actions tab, sign-in needed). Not opened on a Windows PC yet |

## Run it

Needs [Flutter](https://docs.flutter.dev/get-started/install) 3.47 or newer.

```bash
flutter pub get
flutter run
```

`flutter devices` lists where it can run.

## Build it

**Android**: needs the Android SDK (platform 37) and Java 17.

```bash
flutter build apk --release --target-platform android-arm,android-arm64
```

The APK is at `build/app/outputs/flutter-apk/app-release.apk`. It is signed with the building computer's debug key, which is fine for installing yourself. The Play Store needs your own key, which must stay out of this repo.

**iPhone**: needs a Mac with Xcode.

```bash
flutter build ios --simulator
```

- Your own iPhone: open `ios/Runner.xcworkspace`, pick your Apple ID under Signing & Capabilities, connect the phone and press Run. With a free Apple ID the app stops opening after 7 days until you run it again.
- App Store or TestFlight: needs the paid Apple Developer Program, then `flutter build ipa`.

**Windows**: run the **Build** workflow under Actions and download `2027-planner-windows`. Unzip it and open `planner2027.exe`, keeping the files beside it. On a Windows PC with Visual Studio's C++ tools:

```bash
flutter build windows --release
```

The app isn't code signed, so Windows may warn before opening it.

## Test it

```bash
flutter test
```

## Keyboard

`1`–`6` switch view, `←` `→` move, `T` today, `N` new, `Ctrl F` search.

## Web

The Next.js web version lives in [`web/`](web/README.md). The optional vanilla PHP backup API is in [`backend/`](backend/README.md). Both are independent of the existing Flutter app.
