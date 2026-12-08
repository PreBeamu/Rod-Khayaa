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
    <main className="min-h-[100dvh] flex items-center justify-center p-6 bg-[#f4f6f4]">
      <div className="w-full max-w-[384px] bg-white rounded-[20px] px-6 py-7 text-center shadow-[0_8px_24px_rgba(0,0,0,0.07)]">
        <img
          src="/app-icon.svg"
          alt=""
          className="w-[84px] h-[84px] rounded-[20px] mx-auto mb-3"
        />
        <h1 className="m-0 mb-2 text-[24px] font-medium text-[#1c1c1c]">
          โหมดคนขับรถเก็บขยะ
        </h1>
        <p className="m-0 mb-1.5 text-[15px] text-[#555555]">{statusMsg}</p>
        <p className="m-0 mb-5 text-[13px] text-[#888888]">
          ส่งพิกัดสำเร็จ: {pingCount} ครั้ง (ไม่ใช้ฐานข้อมูล)
        </p>
        <button
          type="button"
          className={`w-full h-[52px] border-0 rounded-full text-white text-[18px] font-medium cursor-pointer ${
            broadcasting ? 'bg-danger' : 'bg-brand-green'
          }`}
          onClick={toggleBroadcast}
        >
          {broadcasting ? 'หยุดส่งตำแหน่ง' : 'เริ่มแชร์ตำแหน่งรถเก็บขยะ'}
        </button>
        <a
          href="/"
          className="inline-block mt-4 text-blue-cta text-[15px] no-underline"
        >
          กลับไปยังหน้าแผนที่ผู้ใช้
        </a>
      </div>
    </main>
  );
}
