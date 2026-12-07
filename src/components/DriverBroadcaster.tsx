import { useEffect, useRef, useState } from 'react';
import { calculateBearing, calculateDistanceMeters } from '../utils/geo';
import type { Coordinates } from '../types';

/**
 * Optional zero-database Driver Mode (`/?driver=1`).
 * A driver can open this URL on a phone inside the trash truck to broadcast
 * live GPS coordinates to the stateless relay server (`POST /api/truck/location`).
 */
export function DriverBroadcaster() {
  const [broadcasting, setBroadcasting] = useState(false);
  const [pingCount, setPingCount] = useState(0);
  const [statusMsg, setStatusMsg] = useState('พร้อมส่งสัญญาณตำแหน่งรถเก็บขยะ');
  const prevCoordRef = useRef<Coordinates | null>(null);
  const lastHeadingRef = useRef<number>(45);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const toggleBroadcast = () => {
    if (broadcasting) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setBroadcasting(false);
      setStatusMsg('หยุดส่งสัญญาณแล้ว');
      return;
    }

    if (!('geolocation' in navigator)) {
      setStatusMsg('อุปกรณ์นี้ไม่รองรับ GPS');
      return;
    }

    setStatusMsg('กำลังค้นหาสัญญาณ GPS...');
    setBroadcasting(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const nextCoord: Coordinates = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };

        let heading =
          typeof pos.coords.heading === 'number' && !Number.isNaN(pos.coords.heading)
            ? pos.coords.heading
            : lastHeadingRef.current;

        if (prevCoordRef.current) {
          const moved = calculateDistanceMeters(prevCoordRef.current, nextCoord);
          if (moved > 4) {
            heading = calculateBearing(prevCoordRef.current, nextCoord);
            lastHeadingRef.current = heading;
          }
        }
        prevCoordRef.current = nextCoord;

        const speedMps =
          typeof pos.coords.speed === 'number' && pos.coords.speed > 0
            ? pos.coords.speed
            : 5.0;

        try {
          await fetch('/api/truck/location', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              lat: nextCoord.lat,
              lng: nextCoord.lng,
              heading,
              speedMps,
            }),
          });
          setPingCount((c) => c + 1);
          setStatusMsg(
            `กำลังส่งพิกัดสด (${nextCoord.lat.toFixed(5)}, ${nextCoord.lng.toFixed(5)})`
          );
        } catch {
          setStatusMsg('ส่งข้อมูลไม่สำเร็จ ตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์');
        }
      },
      (err) => {
        setBroadcasting(false);
        setStatusMsg(`ไม่สามารถเข้าถึง GPS: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 10000,
      }
    );
  };

  return (
    <main className="driver-mode-screen">
      <div className="driver-card">
        <img src="/app-icon.svg" alt="" className="driver-app-logo" />
        <h1 className="driver-title">โหมดคนขับรถเก็บขยะ</h1>
        <p className="driver-status">{statusMsg}</p>
        <p className="driver-meta">ส่งพิกัดสำเร็จ: {pingCount} ครั้ง (ไม่ใช้ฐานข้อมูล)</p>
        <button
          type="button"
          className={`driver-toggle-btn ${broadcasting ? 'is-active' : ''}`}
          onClick={toggleBroadcast}
        >
          {broadcasting ? 'หยุดส่งตำแหน่ง' : 'เริ่มแชร์ตำแหน่งรถเก็บขยะ'}
        </button>
        <a href="/" className="driver-back-link">
          กลับไปยังหน้าแผนที่ผู้ใช้
        </a>
      </div>
    </main>
  );
}
