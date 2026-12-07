const PROXIMITY_TAG = 'rod-khayaa-live-proximity';

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerAppServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    swRegistration = reg;
    return reg;
  } catch (err) {
    console.warn('Service worker registration skipped:', err);
    return null;
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationAccess(): Promise<boolean> {
  if (!isNotificationSupported()) {
    return false;
  }
  const permission = await Notification.requestPermission();
  return permission === 'granted';
}

export interface ProximityNotificationPayload {
  distanceText: string;
  etaText: string;
  isHeadingTowardUser: boolean;
  isInitialEntry: boolean;
}

/**
 * Displays or updates an in-place persistent notification (like food delivery apps)
 * using a fixed `tag` and `requireInteraction: true`.
 * - On initial entry into radius: `renotify: true` pops down a heads-up banner.
 * - On subsequent GPS updates inside radius: `renotify: false` + `silent: true`
 *   silently updates the distance & estimated minutes in the notification tab!
 */
export async function upsertProximityNotification(
  payload: ProximityNotificationPayload
): Promise<void> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return;
  }

  const title = payload.isHeadingTowardUser
    ? `รถเก็บขยะอยู่ใกล้คุณ • ~${payload.etaText}`
    : `รถเก็บขยะอยู่ในรัศมีใกล้คุณ (${payload.distanceText})`;

  const body = payload.isHeadingTowardUser
    ? `อยู่ห่างจากคุณ ${payload.distanceText} • แตะเพื่อดูตำแหน่งบนแผนที่`
    : `ห่าง ${payload.distanceText} (อาจไม่ได้มาทางคุณ) • แตะเพื่อดูแผนที่`;

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  } = {
    body,
    icon: '/app-icon.svg',
    badge: '/app-icon.svg',
    tag: PROXIMITY_TAG,
    renotify: payload.isInitialEntry,
    silent: !payload.isInitialEntry,
    requireInteraction: true,
    vibrate: payload.isInitialEntry ? [200, 100, 200] : undefined,
    actions: [{ action: 'open-map', title: 'ดูแผนที่สด' }],
  };

  try {
    const reg =
      swRegistration ||
      ('serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null);

    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, options);
      return;
    }
  } catch {
    // Fallback to standard Notification constructor below
  }

  try {
    new Notification(title, {
      body,
      icon: '/app-icon.svg',
      tag: PROXIMITY_TAG,
      silent: !payload.isInitialEntry,
    });
  } catch (err) {
    console.warn('Notification display failed:', err);
  }
}

/**
 * Clears the pinned proximity notification once the truck leaves the user's radius.
 */
export async function clearProximityNotification(): Promise<void> {
  try {
    const reg =
      swRegistration ||
      ('serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null);
    if (reg && 'getNotifications' in reg) {
      const list = await reg.getNotifications({ tag: PROXIMITY_TAG });
      list.forEach((n) => n.close());
    }
  } catch {
    // Ignore cleanup errors
  }
}
