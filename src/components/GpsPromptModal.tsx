import type { ReactNode } from 'react';
import iconLocationArrowUrl from '../assets/figma/icon-location-arrow.svg';

export type GpsErrorReason = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

interface GpsPromptModalProps {
  isOpen: boolean;
  reason: GpsErrorReason;
  onRetry: () => void;
  onClose: () => void;
}

function getPlatformHint(): { title: string; steps: ReactNode[] } {
  if (typeof navigator === 'undefined') {
    return {
      title: 'วิธีเปิดใช้งาน GPS',
      steps: [
        <>
          เปิด<span className="th-keep">บริการตำแหน่ง</span>{' '}
          <span className="th-keep">(Location / GPS)</span>{' '}
          <wbr />
          ในการตั้งค่าอุปกรณ์
        </>,
        <>
          อนุญาต<span className="th-keep">สิทธิ์ตำแหน่ง</span>ให้เบราว์เซอร์{' '}
          <wbr />
          แล้วกด <span className="th-keep">"ลองอีกครั้ง"</span>
        </>,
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
        <>
          ไปที่ <span className="th-keep">การตั้งค่า (Settings)</span> →{' '}
          <span className="th-keep">ความเป็นส่วนตัว</span>
          <wbr />
          <span className="th-keep">และความปลอดภัย</span> →{' '}
          <span className="th-keep">บริการหาตำแหน่งที่ตั้ง</span> แล้วเปิดใช้งาน
        </>,
        <>
          ตั้งค่า Safari Websites เป็น{' '}
          <span className="th-keep">"ในขณะที่ใช้งานแอป"</span>{' '}
          <wbr />
          แล้วกด<span className="th-keep">ลองอีกครั้ง</span>
        </>,
      ],
    };
  }

  if (isAndroid) {
    return {
      title: 'วิธีเปิด GPS บน Android',
      steps: [
        <>
          ปัดแถบควบคุมด้านบนลง แล้วเปิด{' '}
          <span className="th-keep">"ตำแหน่งที่ตั้ง (GPS)"</span> ของเครื่อง
        </>,
        <>
          แตะไอคอนรูปกุญแจข้างแถบ URL → <span className="th-keep">สิทธิ์</span>{' '}
          → เปิด <span className="th-keep">"ตำแหน่งที่ตั้ง"</span>{' '}
          <wbr />
          แล้วกด<span className="th-keep">ลองอีกครั้ง</span>
        </>,
      ],
    };
  }

  return {
    title: 'วิธีเปิดใช้งานตำแหน่งบนอุปกรณ์',
    steps: [
      <>
        เปิด<span className="th-keep">บริการตำแหน่ง (Location)</span>{' '}
        <wbr />
        ในการตั้งค่าของระบบ
      </>,
      <>
        คลิกไอคอนรูปกุญแจข้างแถบ URL{' '}
        <wbr />
        แล้วอนุญาต <span className="th-keep">"ตำแหน่งที่ตั้ง"</span>
      </>,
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

  const summary: ReactNode =
    reason === 'unavailable' ? (
      <>
        อุปกรณ์ของคุณอาจปิด GPS อยู่{' '}
        <wbr />
        จึงไม่สามารถระบุตำแหน่ง<span className="th-keep">บนแผนที่</span>ได้
      </>
    ) : reason === 'timeout' ? (
      <>
        ไม่สามารถจับ<span className="th-keep">สัญญาณตำแหน่ง</span>ได้ในขณะนี้{' '}
        <wbr />
        กรุณาตรวจสอบว่าเปิด GPS บนเครื่องแล้ว
      </>
    ) : reason === 'unsupported' ? (
      <>
        กรุณาเปิดลิงก์นี้ใน Safari หรือ Chrome{' '}
        <wbr />
        เพื่อใช้งานระบบ<span className="th-keep">ติดตามตำแหน่ง</span>
      </>
    ) : (
      <>
        ระบบถูกปฏิเสธ<span className="th-keep">การเข้าถึงตำแหน่ง</span>{' '}
        <wbr />
        หรือ GPS บนเครื่องถูกปิดอยู่
      </>
    );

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
