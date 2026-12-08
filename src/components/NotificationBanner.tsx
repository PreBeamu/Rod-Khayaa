import iconBellUrl from '../assets/figma/icon-bell.svg';

interface NotificationBannerProps {
  isHidden: boolean;
  permissionState: NotificationPermission | 'unsupported';
  onEnableNotifications: () => void;
}

export function NotificationBanner({
  isHidden,
  permissionState,
  onEnableNotifications,
}: NotificationBannerProps) {
  const subtitle =
    permissionState === 'unsupported'
      ? 'เพิ่มลงหน้าจอโฮมเพื่อรับแจ้งเตือน'
      : 'เปิดใช้งานการอนุญาตการแจ้งเตือน';

  return (
    <header
      className={`absolute top-0 left-0 right-0 z-[900] bg-white pt-[env(safe-area-inset-top,0px)] shadow-banner will-change-[transform,opacity] transition-[transform,opacity,max-height,margin] duration-[420ms] ease-[cubic-bezier(0.32,0.72,0,1)] md:relative md:top-auto md:left-auto md:right-auto md:w-full md:rounded-[15px] md:pt-0 md:shadow-sheet md:overflow-hidden md:pointer-events-auto ${
        isHidden
          ? '-translate-y-[calc(100%+32px)] opacity-0 pointer-events-none md:translate-y-[10px] md:scale-[0.97] md:max-h-0 md:-mb-3'
          : 'translate-y-0 opacity-100 md:max-h-[100px]'
      }`}
      role="region"
      aria-label="การตั้งค่าการแจ้งเตือน"
      aria-hidden={isHidden}
    >
      <div className="w-full h-[76px] md:h-[84px] px-[18px] md:px-4 flex items-center justify-between gap-3">
        <div className="min-w-0 flex flex-col items-start justify-center text-left">
          <h1 className="m-0 text-[clamp(18.5px,5.2vw,22px)] font-medium text-black leading-[1.2] whitespace-nowrap">
            แจ้งเตือนเมื่อใกล้ฉัน
          </h1>
          <p className="mt-0.5 mb-0 text-[clamp(13px,3.6vw,15px)] font-medium text-black/50 leading-[1.25] whitespace-nowrap">
            {subtitle}
          </p>
        </div>

        <button
          type="button"
          className="h-[40px] px-4 rounded-full border-0 bg-dark-cta hover:bg-[#1c1c1c] shadow-cta-pill inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-[transform,box-shadow,background-color] duration-150 active:scale-95"
          onClick={onEnableNotifications}
          tabIndex={isHidden ? -1 : 0}
          aria-label="เปิดการแจ้งเตือนเมื่อรถเก็บขยะเข้าใกล้"
        >
          <span className="w-[18px] h-[18px] inline-flex items-center justify-center shrink-0">
            <img
              className="block shrink-0 max-w-none scale-[0.74] origin-center"
              src={iconBellUrl}
              alt=""
            />
          </span>
          <span className="text-[17px] font-medium text-white leading-none">
            เปิด
          </span>
        </button>
      </div>
    </header>
  );
}
