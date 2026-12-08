import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';
import { TrashMap, type MapActions } from './components/TrashMap';
import { NotificationBanner } from './components/NotificationBanner';
import { MapControls } from './components/MapControls';
import { BottomSheet } from './components/BottomSheet';
import { DriverBroadcaster } from './components/DriverBroadcaster';
import { GpsPromptModal, type GpsErrorReason } from './components/GpsPromptModal';
import {
  NotificationPromptModal,
  type NotificationHelpReason,
} from './components/NotificationPromptModal';
import { PwaInstallPrompt } from './components/IosInstallPrompt';
import {
  DEFAULT_CENTER,
  subscribeToTruckTelemetry,
  type TruckStreamController,
} from './services/truckStream';
import {
  clearProximityNotification,
  getNotificationPermission,
  registerAppServiceWorker,
  requestNotificationAccess,
  upsertProximityNotification,
} from './services/notifications';
import {
  calculateDistanceMeters,
  formatDistanceThai,
  formatEtaThai,
  isTruckHeadingTowardUser,
} from './utils/geo';
import type { GpsStatus, MapStyleType, TruckTelemetry, UserPosition } from './types';

// Proximity geofence radius in meters (dashed blue circle on map)
const PROXIMITY_RADIUS_METERS = 600;
// Hysteresis exit distance so GPS jitter near the border doesn't spam notifications
const PROXIMITY_EXIT_METERS = 680;
// Cooldown before re-buzzing with a loud heads-up alert after leaving & re-entering
const REENTRY_ALERT_COOLDOWN_MS = 3 * 60 * 1000;

const STORAGE_NOTI_OPTIN = 'rod-khayaa-noti-optin';
const STORAGE_GPS_OPTIN = 'rod-khayaa-gps-optin';

function readOptIn(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeOptIn(key: string, enabled: boolean): void {
  try {
    if (enabled) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function App() {
  const isDriverMode = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('driver') === '1' || window.location.pathname === '/driver';
  }, []);

  const [truck, setTruck] = useState<TruckTelemetry>({
    lat: DEFAULT_CENTER.lat + 0.004,
    lng: DEFAULT_CENTER.lng + 0.003,
    heading: 225,
    speedMps: 5.5,
    updatedAt: Date.now(),
    source: 'simulation',
  });

  const [userPosition, setUserPosition] = useState<UserPosition | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('off');
  const [gpsErrorReason, setGpsErrorReason] = useState<GpsErrorReason>('denied');
  const [showGpsPrompt, setShowGpsPrompt] = useState(false);
  const [notiHelpReason, setNotiHelpReason] =
    useState<NotificationHelpReason>('denied');
  const [showNotiPrompt, setShowNotiPrompt] = useState(false);
  const [notiPermission, setNotiPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [notiEnabled, setNotiEnabled] = useState<boolean>(
    () =>
      readOptIn(STORAGE_NOTI_OPTIN) && getNotificationPermission() === 'granted'
  );
  const [mapStyle, setMapStyle] = useState<MapStyleType>('street');

  const mapActionsRef = useRef<MapActions | null>(null);
  const streamControllerRef = useRef<TruckStreamController | null>(null);
  const geoWatchIdRef = useRef<number | null>(null);

  // Proximity notification state tracking
  const isInsideRadiusRef = useRef<boolean>(false);
  const lastHeadsUpTimestampRef = useRef<number>(0);
  const lastSilentUpdateTimestampRef = useRef<number>(0);

  // Register PWA Service Worker & subscribe to live truck telemetry
  useEffect(() => {
    if (isDriverMode) return;

    registerAppServiceWorker();

    const controller = subscribeToTruckTelemetry((nextTruck) => {
      setTruck(nextTruck);
    });
    streamControllerRef.current = controller;

    return () => {
      controller.unsubscribe();
      streamControllerRef.current = null;
      if (geoWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(geoWatchIdRef.current);
      }
    };
  }, [isDriverMode]);

  // Request / start watching user's GPS position when user clicks "เปิด"
  const handleEnableGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('denied');
      setGpsErrorReason('unsupported');
      setShowGpsPrompt(true);
      return;
    }

    if (geoWatchIdRef.current !== null) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }

    setGpsStatus('requesting');
    setShowGpsPrompt(false);

    geoWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: UserPosition = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          heading: pos.coords.heading,
        };
        setUserPosition((prev) => {
          if (prev && calculateDistanceMeters(prev, coords) < 3) {
            return prev;
          }
          return coords;
        });
        setGpsStatus('active');
        setShowGpsPrompt(false);
        writeOptIn(STORAGE_GPS_OPTIN, true);
        streamControllerRef.current?.setSimulationAnchor(coords);
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
        if (err.code === err.PERMISSION_DENIED) {
          writeOptIn(STORAGE_GPS_OPTIN, false);
          setGpsStatus('denied');
          setGpsErrorReason('denied');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsStatus('off');
          setGpsErrorReason('unavailable');
        } else {
          setGpsStatus('off');
          setGpsErrorReason('timeout');
        }
        // Prompt user to turn on device GPS / location permission
        setShowGpsPrompt(true);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 4000,
        timeout: 12000,
      }
    );
  }, []);

  // Automatically restore GPS on reload only if user already opted in inside the app
  useEffect(() => {
    if (isDriverMode || !readOptIn(STORAGE_GPS_OPTIN) || !('permissions' in navigator)) {
      return;
    }

    navigator.permissions
      .query({ name: 'geolocation' })
      .then((result) => {
        if (result.state === 'granted') {
          handleEnableGps();
        }
      })
      .catch(() => {});
  }, [handleEnableGps, isDriverMode]);

  // Enable Web Notifications from the top banner
  const handleEnableNotifications = useCallback(async () => {
    const currentBefore = getNotificationPermission();
    if (currentBefore === 'unsupported') {
      setNotiPermission('unsupported');
      setNotiHelpReason('unsupported');
      setShowNotiPrompt(true);
      return;
    }

    const granted = await requestNotificationAccess();
    const currentPerm = getNotificationPermission();
    setNotiPermission(currentPerm);
    setNotiEnabled(granted);
    writeOptIn(STORAGE_NOTI_OPTIN, granted);

    if (granted) {
      setShowNotiPrompt(false);
    } else if (currentPerm === 'denied') {
      setNotiHelpReason('denied');
      setShowNotiPrompt(true);
    }
  }, []);

  // Compute live distance, directional heading check, and ETA
  const trackingMetrics = useMemo(() => {
    if (!userPosition) {
      return {
        distanceMeters: Infinity,
        distanceText: '--',
        etaText: '--',
        isHeadingTowardUser: false,
      };
    }

    const distanceMeters = calculateDistanceMeters(userPosition, truck);
    const headingToward = isTruckHeadingTowardUser(
      truck,
      truck.heading,
      userPosition
    );

    return {
      distanceMeters,
      distanceText: formatDistanceThai(distanceMeters),
      etaText: formatEtaThai(distanceMeters, truck.speedMps),
      isHeadingTowardUser: headingToward,
    };
  }, [truck, userPosition]);

  // Food-delivery-style persistent proximity notification engine
  useEffect(() => {
    if (!notiEnabled || !userPosition) return;

    const { distanceMeters, distanceText, etaText, isHeadingTowardUser } =
      trackingMetrics;
    const now = Date.now();

    if (!isInsideRadiusRef.current && distanceMeters <= PROXIMITY_RADIUS_METERS) {
      // Truck just entered user's proximity radius!
      isInsideRadiusRef.current = true;
      const shouldPopHeadsUp =
        now - lastHeadsUpTimestampRef.current > REENTRY_ALERT_COOLDOWN_MS ||
        lastHeadsUpTimestampRef.current === 0;

      if (shouldPopHeadsUp) {
        lastHeadsUpTimestampRef.current = now;
      }
      lastSilentUpdateTimestampRef.current = now;

      upsertProximityNotification({
        distanceText,
        etaText,
        isHeadingTowardUser,
        isInitialEntry: shouldPopHeadsUp,
      });
    } else if (
      isInsideRadiusRef.current &&
      distanceMeters <= PROXIMITY_EXIT_METERS
    ) {
      // Truck is still inside radius -> silently update live ETA & distance in notification tab every 5s
      if (now - lastSilentUpdateTimestampRef.current >= 5000) {
        lastSilentUpdateTimestampRef.current = now;
        upsertProximityNotification({
          distanceText,
          etaText,
          isHeadingTowardUser,
          isInitialEntry: false,
        });
      }
    } else if (
      isInsideRadiusRef.current &&
      distanceMeters > PROXIMITY_EXIT_METERS
    ) {
      // Truck exited user's proximity radius -> dismiss pinned notification
      isInsideRadiusRef.current = false;
      clearProximityNotification();
    }
  }, [notiEnabled, trackingMetrics, userPosition]);

  const handleCenterUserOrEnableGps = useCallback(() => {
    if (gpsStatus === 'active' && userPosition) {
      mapActionsRef.current?.flyToUser();
    } else {
      handleEnableGps();
    }
  }, [gpsStatus, handleEnableGps, userPosition]);

  const handleCenterTruck = useCallback(() => {
    mapActionsRef.current?.flyToTruck();
  }, []);

  const handleSelectMapStyle = useCallback((nextStyle: MapStyleType) => {
    setMapStyle(nextStyle);
  }, []);

  const handleMapReady = useCallback((actions: MapActions) => {
    mapActionsRef.current = actions;
  }, []);

  if (isDriverMode) {
    return <DriverBroadcaster />;
  }

  return (
    <div
      className={`app-viewport fixed inset-0 w-full h-full overflow-hidden ${
        notiEnabled ? '' : 'has-noti-banner'
      }`}
    >
      <TrashMap
        truck={truck}
        userPosition={userPosition}
        proximityRadiusMeters={PROXIMITY_RADIUS_METERS}
        mapStyle={mapStyle}
        onMapReady={handleMapReady}
      />

      <MapControls
        hasGpsAccess={gpsStatus === 'active'}
        mapStyle={mapStyle}
        previewCenter={userPosition ?? truck}
        onCenterUserOrEnableGps={handleCenterUserOrEnableGps}
        onCenterTruck={handleCenterTruck}
        onSelectMapStyle={handleSelectMapStyle}
      />

      <div className="contents md:absolute md:left-6 md:bottom-6 md:w-[384px] md:z-[900] md:flex md:flex-col md:gap-3 md:pointer-events-none">
        <NotificationBanner
          isHidden={notiEnabled}
          permissionState={notiPermission}
          onEnableNotifications={handleEnableNotifications}
        />

        <BottomSheet
          gpsStatus={gpsStatus}
          isHeadingTowardUser={trackingMetrics.isHeadingTowardUser}
          etaText={trackingMetrics.etaText}
          distanceText={trackingMetrics.distanceText}
          onEnableGps={handleEnableGps}
        />
      </div>

      <PwaInstallPrompt suppressed={showGpsPrompt || showNotiPrompt} />

      <GpsPromptModal
        isOpen={showGpsPrompt}
        reason={gpsErrorReason}
        onRetry={handleEnableGps}
        onClose={() => setShowGpsPrompt(false)}
      />

      <NotificationPromptModal
        isOpen={showNotiPrompt}
        reason={notiHelpReason}
        onRetry={handleEnableNotifications}
        onClose={() => setShowNotiPrompt(false)}
      />
    </div>
  );
}

export default App;
