import iconLocationArrowUrl from "../assets/figma/icon-location-arrow.svg";
import { renderMultiline } from "../utils/text";

export type GpsErrorReason =
  "denied" | "unavailable" | "timeout" | "unsupported";

interface GpsPromptModalProps {
  isOpen: boolean;
  reason: GpsErrorReason;
  onRetry: () => void;
  onClose: () => void;
}

function getPlatformHint(): { title: string; steps: string[] } {
  if (typeof navigator === "undefined") {
    return {
      title: "วิธีเปิดใช้งาน GPS",
      steps: [
        "เปิดบริการตำแหน่ง (Location / GPS) ในการตั้งค่าอุปกรณ์",
        'อนุญาตสิทธิ์ตำแหน่งให้กับเบราว์เซอร์ แล้วกด "ลองอีกครั้ง"',
      ],
    };
  }

  const ua = navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  if (isIos) {
    return {
      title: "วิธีเปิด GPS บน iPhone / iPad",
      steps: [
        'ไปที่ "การตั้งค่า" (Settings)',
        'เลือก "ความเป็นส่วนตัวและความปลอดภัย"',
        'แตะ "บริการหาตำแหน่งที่ตั้ง" แล้วกดเปิดใช้งาน',
        'เลื่อนลงไปที่ "Safari Websites"',
        'ตรวจสอบให้สิทธิ์เป็น "ในขณะใช้แอป"',
      ],
    };
  }

  if (isAndroid) {
    return {
      title: "วิธีเปิด GPS บน Android",
      steps: [
        "ปัดขอบจอด้านบนลงมาเพื่อเปิดแผงการตั้งค่าด่วน",
        'แตะเปิดไอคอน "ตำแหน่ง" (Location / GPS)',
        "แตะไอคอนรูปกุญแจหรือการตั้งค่าข้างแถบ URL",
        'เลือก "สิทธิ์" (Permissions)',
        'เปิดอนุญาต "ตำแหน่งที่ตั้ง"',
      ],
    };
  }

  return {
    title: "วิธีเปิดใช้งานตำแหน่งบนอุปกรณ์",
    steps: [
      "เปิดบริการตำแหน่ง (Location Services) ในการตั้งค่าของระบบ",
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
    reason === "unavailable"
      ? "กรุณาเปิด GPS บนอุปกรณ์"
      : reason === "timeout"
        ? "ไม่พบสัญญาณ GPS"
        : reason === "unsupported"
          ? "เบราว์เซอร์ไม่รองรับ GPS"
          : "กรุณาเปิดสิทธิ์ตำแหน่งและ GPS";

  const summary =
    reason === "unavailable"
      ? "อุปกรณ์ของคุณอาจปิด GPS อยู่ จึงไม่สามารถระบุตำแหน่งบนแผนที่ได้"
      : reason === "timeout"
        ? "ไม่สามารถจับสัญญาณตำแหน่งได้ในขณะนี้ กรุณาตรวจสอบว่าเปิด GPS บนเครื่องแล้ว"
        : reason === "unsupported"
          ? "กรุณาเปิดลิงก์นี้ใน Safari หรือ Chrome เพื่อใช้งานระบบติดตามตำแหน่ง"
          : "ระบบปฏิเสธการเข้าถึงตำแหน่ง หรือ ตำแหน่งปิดอยู่";

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-5 animate-[fadeBackdrop_0.16s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gps-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] bg-white rounded-[20px] px-5 pt-[22px] pb-[18px] shadow-[0_20px_44px_rgba(0,0,0,0.25)] text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-12 h-12 rounded-full mx-auto mb-3 bg-[#fdecec] flex items-center justify-center"
          aria-hidden="true"
        >
          <img className="w-[22px] h-[22px]" src={iconLocationArrowUrl} alt="" />
        </div>

        <h2
          id="gps-modal-title"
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
          {reason !== "unsupported" && (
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
