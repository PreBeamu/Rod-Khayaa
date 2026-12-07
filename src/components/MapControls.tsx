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
  mapStyle: MapStyleType;
  previewCenter: Coordinates;
  onCenterUserOrEnableGps: () => void;
  onCenterTruck: () => void;
  onSelectMapStyle: (style: MapStyleType) => void;
}

const STYLE_OPTIONS: Array<{ id: MapStyleType; label: string }> = [
  { id: 'street', label: 'ปกติ' },
  { id: 'light', label: 'สีอ่อน' },
  { id: 'satellite', label: 'ดาวเทียม' },
];

/**
 * Converts lat/lng into slippy-map tile coordinates (z/x/y) so each 1:1 layer preview
 * shows an authentic thumbnail of the user's current map region.
 */
function latLngToTile(coords: Coordinates, zoom: number): { z: number; x: number; y: number } {
  const n = 2 ** zoom;
  const x = Math.floor(((coords.lng + 180) / 360) * n);
  const latRad = (coords.lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { z: zoom, x, y };
}

export function MapControls({
  hasGpsAccess,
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
    const osmTile = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    const satTile = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    return {
      street: osmTile,
      light: osmTile,
      satellite: satTile,
    } satisfies Record<MapStyleType, string>;
  }, [previewCenter]);

  // Close popout when clicking outside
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
    <div className="floating-controls" role="toolbar" aria-label="ควบคุมแผนที่">
      <button
        type="button"
        className={`fab-circle-btn ${hasGpsAccess ? 'fab-white' : 'fab-danger'}`}
        onClick={onCenterUserOrEnableGps}
        title={hasGpsAccess ? 'ไปยังตำแหน่งของคุณ' : 'เปิดใช้งานตำแหน่งของคุณ'}
        aria-label={hasGpsAccess ? 'ไปยังตำแหน่งของคุณ' : 'เปิดใช้งานตำแหน่งของคุณ'}
      >
        <span className="fab-target-stack">
          <img
            className="fab-target-ring"
            src={hasGpsAccess ? iconTargetDarkUrl : iconTargetLightUrl}
            alt=""
          />
          <img
            className="fab-target-dot"
            src={hasGpsAccess ? iconTargetDotDarkUrl : iconTargetDotLightUrl}
            alt=""
          />
        </span>
      </button>

      <button
        type="button"
        className="fab-circle-btn fab-white"
        onClick={onCenterTruck}
        title="ไปยังตำแหน่งรถเก็บขยะ"
        aria-label="ไปยังตำแหน่งรถเก็บขยะ"
      >
        <img className="fab-truck-icon" src={iconTruckBtnUrl} alt="" />
      </button>

      <div className="fab-layer-wrapper" ref={layerGroupRef}>
        <button
          type="button"
          className={`fab-circle-btn fab-white ${layerMenuOpen ? 'is-open' : ''}`}
          onClick={() => setLayerMenuOpen((open) => !open)}
          aria-expanded={layerMenuOpen}
          aria-haspopup="menu"
          title="เลือกรูปแบบแผนที่"
          aria-label="เลือกรูปแบบแผนที่"
        >
          <img className="fab-layers-icon" src={iconLayersUrl} alt="" />
        </button>

        {layerMenuOpen && (
          <div className="layer-popout-menu" role="menu" aria-label="รูปแบบแผนที่">
            {STYLE_OPTIONS.map((opt) => {
              const active = mapStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className={`layer-thumb-card ${active ? 'is-active' : ''}`}
                  onClick={() => {
                    onSelectMapStyle(opt.id);
                    setLayerMenuOpen(false);
                  }}
                >
                  <span className="layer-thumb-frame">
                    <img
                      src={previewUrls[opt.id]}
                      alt=""
                      className={`layer-thumb-img ${
                        opt.id === 'light' ? 'is-light-preview' : ''
                      }`}
                      loading="lazy"
                    />
                  </span>
                  <span className="layer-thumb-label">{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
