/**
 * Native shell behaviour. Loaded by the site (not by the offline page), so everything
 * here degrades to a no-op in a normal browser.
 */
import { App } from '@capacitor/app';
import { Network } from '@capacitor/network';
import { PushNotifications } from '@capacitor/push-notifications';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Capacitor } from '@capacitor/core';

const OFFLINE_PAGE = 'offline.html';

export async function initialiseNativeShell(apiUrl: string, getAccessToken: () => string | null) {
  if (!Capacitor.isNativePlatform()) return;

  await StatusBar.setStyle({ style: Style.Dark });
  await SplashScreen.hide();

  wireBackButton();
  wireConnectivity();
  await wirePush(apiUrl, getAccessToken);
}

/**
 * Android back button: step back through WebView history, and on the home screen ask
 * before exiting. Closing the app on a single stray back press is the single most
 * complained-about behaviour in WebView shells.
 */
function wireBackButton(): void {
  void App.addListener('backButton', ({ canGoBack }) => {
    const atHome = window.location.pathname === '/';

    if (canGoBack && !atHome) {
      window.history.back();
      return;
    }

    if (window.confirm('Leave Dubai Club?')) void App.exitApp();
  });
}

/** Swap to the bundled offline page when the device drops off, and back when it returns. */
function wireConnectivity(): void {
  void Network.addListener('networkStatusChange', (status) => {
    const showingOffline = window.location.pathname.endsWith(OFFLINE_PAGE);

    if (!status.connected && !showingOffline) {
      sessionStorage.setItem('gz-return-to', window.location.href);
      window.location.href = OFFLINE_PAGE;
      return;
    }

    if (status.connected && showingOffline) {
      const returnTo = sessionStorage.getItem('gz-return-to');
      window.location.href = returnTo ?? '/';
    }
  });
}

/**
 * Registers the device for push and hands the token to the API.
 *
 * Permission is requested here rather than at launch because a prompt on first open, before
 * the player knows what the app is, is the reliable way to get it denied forever.
 */
async function wirePush(apiUrl: string, getAccessToken: () => string | null): Promise<void> {
  const permission = await PushNotifications.checkPermissions();
  if (permission.receive !== 'granted') return;

  void PushNotifications.addListener('registration', async (token) => {
    const accessToken = getAccessToken();
    if (!accessToken) return;

    await fetch(`${apiUrl}/notifications/push-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ token: token.value, platform: 'android' }),
    });
  });

  // Tapping a notification deep-links to whatever the campaign pointed at.
  void PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const linkUrl = action.notification.data?.linkUrl as string | undefined;
    if (linkUrl) window.location.href = linkUrl;
  });

  await PushNotifications.register();
}

/** Called from a settings toggle, once the player knows what they are agreeing to. */
export async function requestPushPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  const result = await PushNotifications.requestPermissions();
  if (result.receive !== 'granted') return false;
  await PushNotifications.register();
  return true;
}
