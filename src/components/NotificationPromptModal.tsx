import type { ReactNode } from 'react';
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
  steps: ReactNode[];
} {
  if (typeof navigator === 'undefined') {
    return {
      title: 'วิธีเปิดการแจ้งเตือน',
      steps: [
        <>
          เปิด<span className="th-keep">การตั้งค่าเว็บไซต์</span>ในเบราว์เซอร์{' '}
          <wbr />
          แล้วเปลี่ยนสิทธิ์ <span className="th-keep">"การแจ้งเตือน"</span> เป็นอนุญาต
        </>,
        <>
          กด <span className="th-keep">"ลองอีกครั้ง"</span> หรือรีเฟรชหน้าเว็บ
        </>,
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
        <>
          แตะปุ่ม <span className="th-keep">แชร์ (Share)</span> ด้านล่าง{' '}
          <wbr />
          แล้วเลือก <span className="th-keep">"เพิ่มไปยังหน้าจอโฮม"</span>
        </>,
        <>
          เปิดแอป <span className="th-keep">"รถเก็บขยะ"</span> จากหน้าจอโฮม{' '}
          <wbr />
          แล้วกด <span className="th-keep">"เปิด"</span> การแจ้งเตือนอีกครั้ง
        </>,
      ],
    };
  }

  if (isIos) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน iPhone / iPad',
      steps: [
        <>
          เปิด <span className="th-keep">การตั้งค่า (Settings)</span> →{' '}
          <span className="th-keep">การแจ้งเตือน</span> → เลือก{' '}
          <span className="th-keep">"รถเก็บขยะ"</span>
        </>,
        <>
          เปิด <span className="th-keep">"อนุญาตการแจ้งเตือน"</span>{' '}
          <wbr />
          แล้วกลับมาที่แอปเพื่อกด <span className="th-keep">"ลองอีกครั้ง"</span>
        </>,
      ],
    };
  }

  if (isAndroid) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน Android',
      steps: [
        <>
          แตะไอคอนรูปกุญแจข้างแถบ URL{' '}
          <wbr />
          (หรือกดค้างที่ไอคอนแอป → <span className="th-keep">ข้อมูลแอป</span>)
        </>,
        <>
          เลือก <span className="th-keep">สิทธิ์ (Permissions)</span> →{' '}
          <span className="th-keep">การแจ้งเตือน</span> → เปลี่ยนเป็น{' '}
          <span className="th-keep">"อนุญาต"</span>
        </>,
      ],
    };
  }

  return {
    title: 'วิธีเปิดการแจ้งเตือนบนเบราว์เซอร์',
    steps: [
      <>
        คลิกไอคอนรูปกุญแจหรือตั้งค่าข้างแถบ URL ด้านบน
      </>,
      <>
        เปลี่ยนสิทธิ์ <span className="th-keep">"การแจ้งเตือน (Notifications)"</span>{' '}
        <wbr />
        เป็นอนุญาต แล้วกด <span className="th-keep">"ลองอีกครั้ง"</span>
      </>,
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

  const summary: ReactNode =
    reason === 'unsupported' ? (
      <>
        บน iPhone / iPad ต้องเปิดแอปผ่าน<span className="th-keep">หน้าจอโฮม</span>
        <wbr />
        จึงจะรับ<span className="th-keep">การแจ้งเตือน</span>ได้
      </>
    ) : (
      <>
        คุณเคยปฏิเสธ<span className="th-keep">สิทธิ์การแจ้งเตือน</span>ไว้{' '}
        <wbr />
        เบราว์เซอร์จึงไม่แสดงหน้าต่างขอสิทธิ์ซ้ำ
      </>
    );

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
            {steps.map((step, idx) => (
              <li key={idx}>{step}</li>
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
