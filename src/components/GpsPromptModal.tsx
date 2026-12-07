import iconLocationArrowUrl from '../assets/figma/icon-location-arrow.svg';

export type GpsErrorReason = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

interface GpsPromptModalProps {
  isOpen: boolean;
  reason: GpsErrorReason;
  onRetry: () => void;
  onClose: () => void;
}

function getPlatformHint(): { title: string; steps: string[] } {
  if (typeof navigator === 'undefined') {
    return {
      title: 'วิธีเปิดใช้งาน GPS',
      steps: [
        'เปิดบริการตำแหน่ง (Location / GPS) ในการตั้งค่าอุปกรณ์',
        'อนุญาตสิทธิ์ตำแหน่งให้กับเบราว์เซอร์ แล้วกด "ลองอีกครั้ง"',
      ],
    };
  }

  const ua = navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (isIos) {
    return {
      title: 'วิธีเปิด GPS บน iPhone / iPad',
      steps: [
        'ไปที่ การตั้งค่า (Settings) → ความเป็นส่วนตัวและความปลอดภัย → บริการหาตำแหน่งที่ตั้ง แล้วเปิดใช้งาน',
        'ตรวจสอบให้แน่ใจว่า Safari Websites ถูกตั้งเป็น "ในขณะที่ใช้งานแอป" แล้วกดลองอีกครั้ง',
      ],
    };
  }

  if (isAndroid) {
    return {
      title: 'วิธีเปิด GPS บน Android',
      steps: [
        'ปัดแถบควบคุมด้านบนลง แล้วเปิด "ตำแหน่งที่ตั้ง (Location / GPS)" ของเครื่อง',
        'แตะไอคอนรูปกุญแจ/ตั้งค่าข้างแถบ URL ด้านบน → สิทธิ์ → เปิด "ตำแหน่งที่ตั้ง" แล้วกดลองอีกครั้ง',
      ],
    };
  }

  return {
    title: 'วิธีเปิดใช้งานตำแหน่งบนอุปกรณ์',
    steps: [
      'เปิดบริการตำแหน่ง (Location Services) ในการตั้งค่าของระบบ',
      'คลิกไอคอนรูปกุญแจ/ตั้งค่าข้างแถบ URL ของเบราว์เซอร์ แล้วอนุญาต "ตำแหน่งที่ตั้ง"',
    ],
  };
}

export function GpsPromptModal({
  isOpen,
  reason,
  onRetry,
  onClose,
}: GpsPromptModalProps) {
  if (!isOpen) return null;

  const { title: guideTitle, steps } = getPlatformHint();

  const heading =
    reason === 'unavailable'
      ? 'กรุณาเปิด GPS บนอุปกรณ์'
      : reason === 'timeout'
        ? 'ไม่พบสัญญาณ GPS'
        : reason === 'unsupported'
          ? 'เบราว์เซอร์ไม่รองรับ GPS'
          : 'กรุณาเปิดสิทธิ์ตำแหน่งและ GPS';

  const summary =
    reason === 'unavailable'
      ? 'อุปกรณ์ของคุณอาจปิด GPS อยู่ จึงไม่สามารถระบุตำแหน่งบนแผนที่ได้'
      : reason === 'timeout'
        ? 'ไม่สามารถจับสัญญาณตำแหน่งได้ในขณะนี้ กรุณาตรวจสอบว่าเปิด GPS บนเครื่องแล้ว'
        : reason === 'unsupported'
          ? 'กรุณาเปิดลิงก์นี้ใน Safari หรือ Chrome เพื่อใช้งานระบบติดตามตำแหน่ง'
          : 'ระบบถูกปฏิเสธการเข้าถึงตำแหน่ง หรือ GPS บนเครื่องถูกปิดอยู่';

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gps-modal-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-icon-badge modal-icon-danger" aria-hidden="true">
          <img src={iconLocationArrowUrl} alt="" />
        </div>

        <h2 id="gps-modal-title" className="modal-title">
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
