import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The app is a shell around the deployed site, so `server.url` points at production and
 * `webDir` only holds the offline fallback page.
 *
 * `androidScheme: 'https'` matters: the WebView's own origin has to be https for the
 * session cookie (Secure, SameSite=Lax) to be stored at all, which is what keeps players
 * signed in between launches.
 */
const config: CapacitorConfig = {
  appId: 'com.gamezone.app',
  appName: 'GameZone',
  webDir: 'public',
  server: {
    url: process.env.CAP_SERVER_URL ?? 'https://gamezone.example.com',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0d1117',
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0d1117',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0d1117',
    },
  },
};

export default config;
