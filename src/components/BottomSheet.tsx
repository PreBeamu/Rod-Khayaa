import type { GpsStatus } from '../types';
import iconLocationArrowUrl from '../assets/figma/icon-location-arrow.svg';
import iconHourglassUrl from '../assets/figma/icon-hourglass.svg';
import iconNotComingUrl from '../assets/figma/icon-not-coming.svg';
import truck3dUrl from '../assets/figma/truck-3d.png';
import truckShadowUrl from '../assets/figma/truck-shadow.svg';

interface BottomSheetProps {
  gpsStatus: GpsStatus;
  hasTruckSignal: boolean;
  isHeadingTowardUser: boolean;
  etaText: string;
  distanceText: string;
  onEnableGps: () => void;
}

const wrapperClass =
  'absolute left-1/2 -translate-x-1/2 bottom-[calc(15px+env(safe-area-inset-bottom,0px))] w-[calc(100%-30px)] max-w-[384px] z-[900] md:relative md:left-auto md:right-auto md:bottom-auto md:translate-x-0 md:w-full md:max-w-none md:pointer-events-auto';

export function BottomSheet({
  gpsStatus,
  hasTruckSignal,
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
      <section className={wrapperClass} aria-live="polite">
        <div className="relative w-full h-[87px] shadow-sheet overflow-hidden bg-danger rounded-[15px] px-[15px] flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex flex-col justify-center">
            <h2 className="m-0 text-[clamp(18.5px,5.2vw,22px)] font-medium text-white leading-[1.2] whitespace-nowrap">
              ไม่มีการเข้าถึงตำแหน่ง
            </h2>
            <p className="mt-0.5 mb-0 text-[clamp(13px,3.6vw,15px)] font-medium text-white/72 leading-[1.25] whitespace-nowrap">
              {subtitle}
            </p>
          </div>

          <button
            type="button"
            className="h-[40px] px-4 rounded-full border-0 bg-white shadow-cta-pill hover:shadow-[0_6px_18px_rgba(0,0,0,0.22)] active:scale-95 disabled:opacity-75 disabled:cursor-wait inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-[transform,box-shadow] duration-150"
            onClick={onEnableGps}
            disabled={gpsStatus === 'requesting'}
            aria-label="เปิดใช้งานข้อมูลตำแหน่ง"
          >
            <span className="w-[18px] h-[18px] inline-flex items-center justify-center shrink-0">
              <img
                className="block shrink-0 max-w-none scale-[0.74] origin-center"
                src={iconLocationArrowUrl}
                alt=""
              />
            </span>
            <span className="text-[17px] font-medium text-blue-cta leading-none">
              เปิด
            </span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className={wrapperClass} aria-live="polite">
      <div className="ml-1.5 mb-0.5 text-[18px] font-medium text-caption leading-[1.25] [paint-order:stroke_fill] [-webkit-text-stroke:3.5px_#ffffff] [text-shadow:0_1px_2px_rgba(255,255,255,0.9)]">
        กำลังติดตามรถเก็บขยะ
      </div>

      <div className="relative w-full h-[87px] shadow-sheet overflow-hidden bg-white rounded-[4px_15px_15px_15px] px-[15px] py-3 flex items-center">
        <div className="relative z-[2] flex flex-col justify-center max-w-[calc(100%-96px)]">
          {!hasTruckSignal ? (
            <>
              <div className="flex items-center gap-2 pl-0.5">
                <span className="text-[clamp(18px,5vw,21px)] font-medium text-[#444444] leading-[1.2] whitespace-nowrap">
                  รอสัญญาณจากรถ
                </span>
              </div>
              <p className="mt-0.5 mb-0 text-[clamp(13.5px,3.7vw,15px)] font-medium text-black/50 leading-[1.25] whitespace-nowrap">
                ยังไม่มีพิกัดจากรถเก็บขยะ
              </p>
            </>
          ) : (
            <>
              {isHeadingTowardUser ? (
                <div className="flex items-center gap-2.5 pl-1">
                  <img
                    className="block shrink-0 max-w-none"
                    src={iconHourglassUrl}
                    alt=""
                  />
                  <span className="text-[clamp(20px,5.8vw,24px)] font-medium text-orange leading-[1.2] whitespace-nowrap">
                    {etaText}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-[5px]">
                  <img
                    className="block shrink-0 max-w-none"
                    src={iconNotComingUrl}
                    alt=""
                  />
                  <span className="text-[clamp(17.5px,4.9vw,21px)] font-medium text-danger leading-[1.2] whitespace-nowrap">
                    ไม่ได้กำลังมาทางคุณ
                  </span>
                </div>
              )}

              <p className="mt-0.5 mb-0 text-[clamp(14px,3.9vw,16px)] font-medium leading-[1.25] whitespace-nowrap">
                <span className="text-black/50">อยู่ห่างจากคุณ </span>
                <span className="text-black/75">{distanceText}</span>
              </p>
            </>
          )}
        </div>

        <div
          className="absolute right-2.5 top-0 w-[92px] h-[87px] pointer-events-none z-[1]"
          aria-hidden="true"
        >
          <div className="absolute left-1 top-[57px] w-[84px] h-3 flex items-center justify-center scale-[0.78] origin-center">
            <img className="block max-w-none" src={truckShadowUrl} alt="" />
          </div>
          <img
            className="absolute left-[3px] top-[17px] w-[86px] h-[49px] object-cover -scale-x-100 block"
            src={truck3dUrl}
            alt=""
          />
          <div className="absolute inset-0 bg-gradient-to-b from-white/0 from-[6%] to-white/45 to-[99%]" />
        </div>
      </div>
    </section>
  );
}
