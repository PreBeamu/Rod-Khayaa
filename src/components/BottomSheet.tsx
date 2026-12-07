import type { GpsStatus } from '../types';
import iconLocationArrowUrl from '../assets/figma/icon-location-arrow.svg';
import iconHourglassUrl from '../assets/figma/icon-hourglass.svg';
import iconNotComingUrl from '../assets/figma/icon-not-coming.svg';
import truck3dUrl from '../assets/figma/truck-3d.png';
import truckShadowUrl from '../assets/figma/truck-shadow.svg';

interface BottomSheetProps {
  gpsStatus: GpsStatus;
  isHeadingTowardUser: boolean;
  etaText: string;
  distanceText: string;
  onEnableGps: () => void;
}

export function BottomSheet({
  gpsStatus,
  isHeadingTowardUser,
  etaText,
  distanceText,
  onEnableGps,
}: BottomSheetProps) {
  const hasGps = gpsStatus === 'active';

  if (!hasGps) {
    const subtitle =
      gpsStatus === 'requesting'
        ? 'กำลังค้นหาตำแหน่ง...'
        : 'กรุณาเปิดใช้งานข้อมูลตำแหน่ง';

    return (
      <section className="bottom-sheet-wrapper" aria-live="polite">
        <div className="bottom-sheet bottom-sheet-nogps">
          <div className="sheet-nogps-labels">
            <h2 className="sheet-nogps-title">ไม่มีการเข้าถึงตำแหน่ง</h2>
            <p className="sheet-nogps-subtitle">{subtitle}</p>
          </div>

          <button
            type="button"
            className="sheet-nogps-open-btn"
            onClick={onEnableGps}
            disabled={gpsStatus === 'requesting'}
            aria-label="เปิดใช้งานข้อมูลตำแหน่ง"
          >
            <span className="cta-btn-icon-wrap">
              <img className="sheet-nogps-arrow" src={iconLocationArrowUrl} alt="" />
            </span>
            <span className="sheet-nogps-open-text">เปิด</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="bottom-sheet-wrapper" aria-live="polite">
      <div className="sheet-floating-caption">กำลังติดตามรถเก็บขยะ</div>

      <div className="bottom-sheet bottom-sheet-tracking">
        <div className="sheet-tracking-labels">
          {isHeadingTowardUser ? (
            <div className="sheet-status-row sheet-status-coming">
              <img className="sheet-hourglass-icon" src={iconHourglassUrl} alt="" />
              <span className="sheet-eta-text">{etaText}</span>
            </div>
          ) : (
            <div className="sheet-status-row sheet-status-opposite">
              <img className="sheet-not-coming-icon" src={iconNotComingUrl} alt="" />
              <span className="sheet-opposite-text">ไม่ได้กำลังมาทางคุณ</span>
            </div>
          )}

          <p className="sheet-distance-row">
            <span className="sheet-distance-label">อยู่ห่างจากคุณ </span>
            <span className="sheet-distance-value">{distanceText}</span>
          </p>
        </div>

        <div className="sheet-truck-illustration" aria-hidden="true">
          <div className="sheet-truck-shadow-wrap">
            <img className="sheet-truck-shadow" src={truckShadowUrl} alt="" />
          </div>
          <img className="sheet-truck-3d" src={truck3dUrl} alt="" />
          <div className="sheet-truck-fade" />
        </div>
      </div>
    </section>
  );
}
