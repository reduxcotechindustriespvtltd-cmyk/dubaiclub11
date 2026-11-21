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
  // The Play Store identity. It can never be changed once a build is published, and
  // nothing has been yet, so this is the only free moment to set it.
  appId: 'com.dubaiclub.app',
  appName: 'Dubai Club',
  webDir: 'public',
  server: {
    url: process.env.CAP_SERVER_URL ?? 'https://gamezone.example.com',
    cleartext: false,
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#0b0e14',
    webContentsDebuggingEnabled: process.env.NODE_ENV !== 'production',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0b0e14',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0b0e14',
    },
  },
};

export default config;
