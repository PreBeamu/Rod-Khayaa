import { useEffect, useMemo, useRef, useState } from 'react';
import type { Coordinates, MapStyleType } from '../types';
import iconTargetDarkUrl from '../assets/figma/icon-target-dark.svg';
import iconTargetDotDarkUrl from '../assets/figma/icon-target-dot-dark.svg';
import iconTargetLightUrl from '../assets/figma/icon-target-light.svg';
import iconTargetDotLightUrl from '../assets/figma/icon-target-dot-light.svg';
import iconTruckBtnUrl from '../assets/figma/icon-truck-btn.svg';
import iconLayersUrl from '../assets/figma/icon-layers.svg';

interface MapControlsProps {
  hasGpsAccess: boolean;
  hasTruckSignal: boolean;
  mapStyle: MapStyleType;
  previewCenter: Coordinates;
  onCenterUserOrEnableGps: () => void;
  onCenterTruck: () => void;
  onSelectMapStyle: (style: MapStyleType) => void;
}

const STYLE_OPTIONS: Array<{ id: MapStyleType; label: string }> = [
  { id: 'street', label: 'ปกติ' },
  { id: 'minimal', label: 'เรียบง่าย' },
  { id: 'satellite', label: 'ดาวเทียม' },
];

/**
 * Converts lat/lng into slippy-map tile coordinates (z/x/y) so each 1:1 layer preview
 * shows an authentic thumbnail of the user's current map region.
 */
function latLngToTile(
  coords: Coordinates,
  zoom: number
): { z: number; x: number; y: number } {
  const n = 2 ** zoom;
  const x = Math.floor(((coords.lng + 180) / 360) * n);
  const latRad = (coords.lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { z: zoom, x, y };
}

const fabBaseClass =
  'w-[45px] h-[45px] md:w-[58px] md:h-[58px] rounded-full border-0 shadow-fab hover:shadow-fab-hover hover:-translate-y-px active:scale-95 flex items-center justify-center cursor-pointer p-0 transition-[transform,background-color,box-shadow] duration-150';

export function MapControls({
  hasGpsAccess,
  hasTruckSignal,
  mapStyle,
  previewCenter,
  onCenterUserOrEnableGps,
  onCenterTruck,
  onSelectMapStyle,
}: MapControlsProps) {
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);
  const layerGroupRef = useRef<HTMLDivElement | null>(null);

  const previewUrls = useMemo(() => {
    const { z, x, y } = latLngToTile(previewCenter, 15);
    return {
      street: `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
      minimal: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/${z}/${y}/${x}`,
      satellite: `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    } satisfies Record<MapStyleType, string>;
  }, [previewCenter]);

  useEffect(() => {
    if (!layerMenuOpen) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (
        layerGroupRef.current &&
        !layerGroupRef.current.contains(event.target as Node)
      ) {
        setLayerMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
    };
  }, [layerMenuOpen]);

  return (
    <div
      className="absolute right-4 bottom-[calc(116px+env(safe-area-inset-bottom,0px))] z-[910] w-[45px] flex flex-col gap-[9px] md:right-6 md:left-auto md:bottom-6 md:w-[58px] md:gap-[11px]"
      role="toolbar"
      aria-label="ควบคุมแผนที่"
    >
      <button
        type="button"
        className={`${fabBaseClass} ${hasGpsAccess ? 'bg-white' : 'bg-danger'}`}
        onClick={onCenterUserOrEnableGps}
        title={hasGpsAccess ? 'ไปยังตำแหน่งของคุณ' : 'เปิดใช้งานตำแหน่งของคุณ'}
        aria-label={hasGpsAccess ? 'ไปยังตำแหน่งของคุณ' : 'เปิดใช้งานตำแหน่งของคุณ'}
      >
        <span className="relative w-[27px] h-[27px] inline-flex items-center justify-center scale-[0.74] md:scale-[0.94] origin-center">
          <img
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 block max-w-none"
            src={hasGpsAccess ? iconTargetDarkUrl : iconTargetLightUrl}
            alt=""
          />
          <img
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 block max-w-none"
            src={hasGpsAccess ? iconTargetDotDarkUrl : iconTargetDotLightUrl}
            alt=""
          />
        </span>
      </button>

      <button
        type="button"
        className={`${fabBaseClass} bg-white disabled:opacity-50 disabled:cursor-not-allowed`}
        onClick={onCenterTruck}
        disabled={!hasTruckSignal}
        title={hasTruckSignal ? 'ไปยังตำแหน่งรถเก็บขยะ' : 'รอสัญญาณจากรถเก็บขยะ'}
        aria-label={hasTruckSignal ? 'ไปยังตำแหน่งรถเก็บขยะ' : 'รอสัญญาณจากรถเก็บขยะ'}
      >
        <img
          className="block max-w-none scale-[0.74] md:scale-[0.94] origin-center"
          src={iconTruckBtnUrl}
          alt=""
        />
      </button>

      <div
        className="relative w-[45px] h-[45px] md:w-[58px] md:h-[58px]"
        ref={layerGroupRef}
      >
        <button
          type="button"
          className={`${fabBaseClass} bg-white ${
            layerMenuOpen
              ? '!shadow-[0_0_0_2.5px_#2d9d6f,0_10px_26px_rgba(0,0,0,0.24)]'
              : ''
          }`}
          onClick={() => setLayerMenuOpen((open) => !open)}
          aria-expanded={layerMenuOpen}
          aria-haspopup="menu"
          title="เลือกรูปแบบแผนที่"
          aria-label="เลือกรูปแบบแผนที่"
        >
          <img
            className="block max-w-none scale-[0.74] md:scale-[0.94] origin-center"
            src={iconLayersUrl}
            alt=""
          />
        </button>

        {layerMenuOpen && (
          <div
            className="absolute right-[calc(100%+12px)] bottom-0 bg-white rounded-[18px] px-3 py-2.5 flex flex-row items-start gap-2.5 shadow-sheet animate-[popoutFadeIn_0.14s_ease-out]"
            role="menu"
            aria-label="รูปแบบแผนที่"
          >
            {STYLE_OPTIONS.map((opt) => {
              const active = mapStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className="border-0 bg-transparent p-0 flex flex-col items-center gap-1.5 cursor-pointer text-[#444444] transition-transform duration-150 hover:-translate-y-px active:scale-95"
                  onClick={() => {
                    onSelectMapStyle(opt.id);
                    setLayerMenuOpen(false);
                  }}
                >
                  <span
                    className={`w-[66px] h-[66px] aspect-square rounded-[13px] overflow-hidden block bg-[#e9ece8] transition-[border-color,box-shadow] duration-150 ${
                      active
                        ? 'border-[2.5px] border-brand-green shadow-[0_0_0_2px_rgba(45,157,111,0.22),0_4px_10px_rgba(0,0,0,0.12)]'
                        : 'border-[2.5px] border-black/[0.08] shadow-[0_2px_6px_rgba(0,0,0,0.08)]'
                    }`}
                  >
                    <img
                      src={previewUrls[opt.id]}
                      alt=""
                      className="w-full h-full object-cover block"
                      loading="lazy"
                    />
                  </span>
                  <span
                    className={`text-[13px] leading-[1.1] whitespace-nowrap ${
                      active
                        ? 'text-[#0d5a3e] font-medium'
                        : 'text-[#4a4a4a] font-normal'
                    }`}
                  >
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
