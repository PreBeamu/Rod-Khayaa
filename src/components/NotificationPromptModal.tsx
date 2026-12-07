import iconBellUrl from '../assets/figma/icon-bell.svg';

export type NotificationHelpReason = 'denied' | 'unsupported';

interface NotificationPromptModalProps {
  isOpen: boolean;
  reason: NotificationHelpReason;
  onRetry: () => void;
  onClose: () => void;
}

function getPlatformSteps(reason: NotificationHelpReason): {
  title: string;
  steps: string[];
} {
  if (typeof navigator === 'undefined') {
    return {
      title: 'วิธีเปิดการแจ้งเตือน',
      steps: [
        'เปิดการตั้งค่าเว็บไซต์ในเบราว์เซอร์ แล้วเปลี่ยนสิทธิ์ "การแจ้งเตือน" เป็น อนุญาต (Allow)',
        'กด "ลองอีกครั้ง" หรือรีเฟรชหน้าเว็บ',
      ],
    };
  }

  const ua = navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (reason === 'unsupported' && isIos) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน iPhone / iPad',
      steps: [
        'แตะปุ่ม แชร์ (Share) ด้านล่าง แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)',
        'เปิดแอป "รถเก็บขยะ" จากหน้าจอโฮม แล้วกด "เปิด" การแจ้งเตือนอีกครั้ง',
      ],
    };
  }

  if (isIos) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน iPhone / iPad',
      steps: [
        'เปิด การตั้งค่า (Settings) → การแจ้งเตือน (Notifications) → เลือก "รถเก็บขยะ"',
        'เปิด "อนุญาตการแจ้งเตือน" แล้วกลับมาที่แอปเพื่อกด "ลองอีกครั้ง"',
      ],
    };
  }

  if (isAndroid) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน Android',
      steps: [
        'แตะไอคอนรูปกุญแจหรือตั้งค่าข้างแถบ URL ด้านบน (หรือกดค้างที่ไอคอนแอป → ข้อมูลแอป)',
        'เลือก สิทธิ์ (Permissions) → การแจ้งเตือน (Notifications) → เปลี่ยนเป็น "อนุญาต"',
      ],
    };
  }

  return {
    title: 'วิธีเปิดการแจ้งเตือนบนเบราว์เซอร์',
    steps: [
      'คลิกไอคอนรูปกุญแจหรือตั้งค่าข้างแถบ URL ด้านบน',
      'เปลี่ยนสิทธิ์ "การแจ้งเตือน (Notifications)" เป็น อนุญาต (Allow) แล้วกด "ลองอีกครั้ง"',
    ],
  };
}

export function NotificationPromptModal({
  isOpen,
  reason,
  onRetry,
  onClose,
}: NotificationPromptModalProps) {
  if (!isOpen) return null;

  const { title: guideTitle, steps } = getPlatformSteps(reason);

  const heading =
    reason === 'unsupported'
      ? 'เบราว์เซอร์ยังไม่รองรับการแจ้งเตือน'
      : 'การแจ้งเตือนถูกปิดกั้นไว้';

  const summary =
    reason === 'unsupported'
      ? 'บน iPhone / iPad ต้องเปิดแอปผ่านหน้าจอโฮมจึงจะรับการแจ้งเตือนได้'
      : 'คุณเคยปฏิเสธสิทธิ์การแจ้งเตือนไว้ เบราว์เซอร์จึงไม่แสดงหน้าต่างขอสิทธิ์ซ้ำ';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="noti-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-icon-badge modal-icon-dark" aria-hidden="true">
          <img src={iconBellUrl} alt="" />
        </div>

        <h2 id="noti-modal-title" className="modal-title">
          {heading}
        </h2>
        <p className="modal-desc">{summary}</p>

        <div className="modal-guide-box">
          <p className="modal-guide-heading">{guideTitle}</p>
          <ol className="modal-guide-steps">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="modal-actions">
          <button type="button" className="modal-btn-secondary" onClick={onClose}>
            ปิด
          </button>
          {reason !== 'unsupported' && (
            <button type="button" className="modal-btn-primary" onClick={onRetry}>
              ลองอีกครั้ง
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
