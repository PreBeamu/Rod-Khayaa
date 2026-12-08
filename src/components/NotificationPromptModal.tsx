import iconBellUrl from '../assets/figma/icon-bell.svg';
import { renderMultiline } from '../utils/text';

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
        'เปิดการตั้งค่าเว็บไซต์ของเบราว์เซอร์',
        'เปลี่ยนสิทธิ์ "การแจ้งเตือน" เป็นอนุญาต',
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
        'แตะปุ่ม "แชร์" (Share) ที่แถบด้านล่าง',
        'เลือก "เพิ่มไปยังหน้าจอโฮม"',
        'เปิดแอป "รถเก็บขยะ" จากหน้าจอโฮม',
        'กดปุ่ม "เปิด" การแจ้งเตือนอีกครั้ง',
      ],
    };
  }

  if (isIos) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน iPhone / iPad',
      steps: [
        'ไปที่ "การตั้งค่า" (Settings)',
        'เลือก "การแจ้งเตือน" (Notifications)',
        'แตะเลือกแอป "รถเก็บขยะ"',
        'เปิด "อนุญาตการแจ้งเตือน"',
      ],
    };
  }

  if (isAndroid) {
    return {
      title: 'วิธีเปิดการแจ้งเตือนบน Android',
      steps: [
        'แตะไอคอนรูปกุญแจหรือการตั้งค่าข้างแถบ URL',
        'เลือก "สิทธิ์" (Permissions)',
        'เลือก "การแจ้งเตือน" (Notifications)',
        'กดเปิดอนุญาตการแจ้งเตือน',
      ],
    };
  }

  return {
    title: 'วิธีเปิดการแจ้งเตือนบนเบราว์เซอร์',
    steps: [
      'คลิกไอคอนรูปกุญแจหรือการตั้งค่าข้างแถบ URL',
      'เลือก "สิทธิ์" (Permissions)',
      'เปลี่ยน "การแจ้งเตือน" เป็นอนุญาต',
      'กด "ลองอีกครั้ง" เพื่อเปิดใช้งาน',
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
      ? 'ยังไม่รองรับการแจ้งเตือน'
      : 'กรุณาเปิดสิทธิ์การแจ้งเตือน';

  const summary =
    reason === 'unsupported'
      ? 'บน iPhone / iPad ต้องเปิดแอป\nจากหน้าจอโฮมจึงจะแจ้งเตือนได้'
      : 'ระบบปฏิเสธการแจ้งเตือน หรือ การแจ้งเตือนปิดอยู่';

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-5 animate-[fadeBackdrop_0.16s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="noti-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] bg-white rounded-[20px] px-5 pt-[22px] pb-[18px] shadow-[0_20px_44px_rgba(0,0,0,0.25)] text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-12 h-12 rounded-full mx-auto mb-3 bg-[#2b2b2b] flex items-center justify-center"
          aria-hidden="true"
        >
          <img className="w-[22px] h-[22px]" src={iconBellUrl} alt="" />
        </div>

        <h2
          id="noti-modal-title"
          className="m-0 mb-1.5 text-[20px] font-medium text-[#1c1c1c]"
        >
          {renderMultiline(heading)}
        </h2>
        <p className="m-0 mb-3.5 text-[14px] leading-[1.45] text-[#555555]">
          {renderMultiline(summary)}
        </p>

        <div className="bg-[#f6f7f6] rounded-[13px] px-3.5 py-3 text-left mb-4">
          <p className="m-0 mb-1.5 text-[13.5px] font-medium text-[#222222]">
            {renderMultiline(guideTitle)}
          </p>
          <ol className="m-0 pl-[18px] text-[13px] leading-[1.45] text-[#4f4f4f] flex flex-col gap-[5px] list-decimal">
            {steps.map((step, idx) => (
              <li key={idx}>{renderMultiline(step)}</li>
            ))}
          </ol>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            className="flex-1 h-[42px] rounded-full border-0 bg-[#eceeed] text-[#333333] text-[15px] font-medium cursor-pointer"
            onClick={onClose}
          >
            ปิด
          </button>
          {reason !== 'unsupported' && (
            <button
              type="button"
              className="flex-1 h-[42px] rounded-full border-0 bg-blue-cta text-white shadow-[0_4px_12px_rgba(16,135,232,0.28)] text-[15px] font-medium cursor-pointer"
              onClick={onRetry}
            >
              ลองอีกครั้ง
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
