# Dubai Club Android shell

A Capacitor 6 WebView wrapper around the deployed site. There is no app-specific UI beyond
the splash screen and the bundled offline page — everything else is the website, so a web
release ships to Android users without a store update.

## Prerequisites

- Android Studio with SDK 34 and build-tools 34.x
- JDK 17
- `pnpm install` at the repo root

## First-time setup

The native project is generated rather than committed (it is in `.gitignore`), so it can be
regenerated cleanly against a new Capacitor version:

```bash
pnpm --filter @gamezone/android exec cap add android
pnpm --filter @gamezone/android sync
```

## Pointing it at an environment

`capacitor.config.ts` reads `CAP_SERVER_URL`:

```bash
CAP_SERVER_URL=https://staging.gamezone.example.com pnpm --filter @gamezone/android sync
```

The URL must be **https**. The config sets `androidScheme: 'https'` so the WebView's own
origin is secure, which is what lets the `Secure` session cookie be stored — without it
players are signed out on every launch.

## Builds

```bash
pnpm --filter @gamezone/android build:debug     # android/app/build/outputs/apk/debug/
pnpm --filter @gamezone/android build:release   # APK + AAB, unsigned without a keystore
```

## Signing

**The keystore stays with the client.** It is never committed, never stored in CI logs, and
cannot be regenerated — losing it means the app can never be updated on Play again, only
republished under a new package name.

Create one once:

```bash
keytool -genkey -v -keystore gamezone-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias gamezone
```

Then provide it to the build through `android/keystore.properties` (gitignored):

```properties
storeFile=/absolute/path/to/gamezone-release.jks
storePassword=…
keyAlias=gamezone
keyPassword=…
```

and in `android/app/build.gradle`:

```gradle
def keystoreProperties = new Properties()
def keystorePropertiesFile = rootProject.file("keystore.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {
    signingConfigs {
        release {
            if (keystorePropertiesFile.exists()) {
                storeFile file(keystoreProperties['storeFile'])
                storePassword keystoreProperties['storePassword']
                keyAlias keystoreProperties['keyAlias']
                keyPassword keystoreProperties['keyPassword']
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
}
```

## Push notifications

Put the Firebase `google-services.json` at `android/app/google-services.json` (gitignored —
it identifies the project and should come from the client's Firebase console).

Permission is requested from a settings toggle inside the app, not on first launch. A
prompt before the player knows what the app is gets denied, and on Android a denial is
sticky.

## Behaviour checklist for device testing

| Check | Expected |
| --- | --- |
| Back button mid-app | Steps back through WebView history |
| Back button on the lobby | Asks "Leave Dubai Club?" before exiting |
| Airplane mode | Bundled offline page with a working Retry |
| Airplane mode off | Returns to the page the player was on |
| Force quit and relaunch | Still signed in |
| Notification tap | Opens the deep link from the campaign |
| Android 9 through 15 | No layout or WebView differences |
