import iconBellUrl from '../assets/figma/icon-bell.svg';

interface NotificationBannerProps {
  permissionState: NotificationPermission | 'unsupported';
  onEnableNotifications: () => void;
}

export function NotificationBanner({
  permissionState,
  onEnableNotifications,
}: NotificationBannerProps) {
  const subtitle =
    permissionState === 'unsupported'
      ? 'เพิ่มลงหน้าจอโฮมเพื่อรับแจ้งเตือน'
      : 'เปิดใช้งานการอนุญาตการแจ้งเตือน';

  return (
    <header className="noti-warning-banner" role="region" aria-label="การตั้งค่าการแจ้งเตือน">
      <div className="noti-warning-inner">
        <div className="noti-warning-labels">
          <h1 className="noti-warning-title">แจ้งเตือนเมื่อใกล้ฉัน</h1>
          <p className="noti-warning-subtitle">{subtitle}</p>
        </div>

        <button
          type="button"
          className="noti-turn-on-btn"
          onClick={onEnableNotifications}
          aria-label="เปิดการแจ้งเตือนเมื่อรถเก็บขยะเข้าใกล้"
        >
          <span className="cta-btn-icon-wrap">
            <img className="noti-bell-icon" src={iconBellUrl} alt="" />
          </span>
          <span className="noti-turn-on-text">เปิด</span>
        </button>
      </div>
    </header>
  );
}
