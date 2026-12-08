import { useEffect, useState } from 'react';
import { renderMultiline } from '../utils/text';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaInstallPromptProps {
  suppressed?: boolean;
}

function isMobileOrTabletDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
  const isIpadOs =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return isMobileUa || isIpadOs;
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function PwaInstallPrompt({ suppressed = false }: PwaInstallPromptProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (!isMobileOrTabletDevice() || isStandalonePwa()) return;

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsOpen(false);
      setDismissed(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 450);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (!isOpen || dismissed || suppressed || isStandalonePwa()) {
    return null;
  }

  const handleClose = () => {
    setDismissed(true);
    setIsOpen(false);
  };

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === 'accepted') {
      setDismissed(true);
      setIsOpen(false);
    }
  };

  const ios = isIosDevice();
  const guideTitle = ios
    ? 'วิธีติดตั้งบน iPhone / iPad'
    : 'วิธีติดตั้งลงบนมือถือ Android';

  const steps = ios
    ? [
        'แตะปุ่ม แชร์ (Share) ที่แถบด้านล่าง',
        'เลือก "เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen)',
      ]
    : [
        'แตะเมนู ⋮ ที่มุมขวาบนของเบราว์เซอร์',
        'เลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"',
      ];

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/45 backdrop-blur-[3px] flex items-center justify-center p-5 animate-[fadeBackdrop_0.16s_ease-out]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-[360px] bg-white rounded-[20px] px-5 pt-[22px] pb-[18px] shadow-[0_20px_44px_rgba(0,0,0,0.25)] text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="w-14 h-14 rounded-[14px] mx-auto mb-3 overflow-hidden border border-black/[0.08] shadow-[0_4px_12px_rgba(0,0,0,0.08)]"
          aria-hidden="true"
        >
          <img className="w-full h-full block" src="/icon-192.png" alt="" />
        </div>

        <h2
          id="install-modal-title"
          className="m-0 mb-1.5 text-[20px] font-medium text-[#1c1c1c]"
        >
          {renderMultiline('ติดตั้งแอป "รถเก็บขยะ" ลงเครื่อง')}
        </h2>
        <p className="m-0 mb-3.5 text-[14px] leading-[1.45] text-[#555555]">
          {renderMultiline(
            'เพิ่มแอปไว้บนหน้าจอโฮม เพื่อเปิดใช้งานแบบเต็มหน้าจอและรับการแจ้งเตือนได้สะดวกขึ้น'
          )}
        </p>

        {!deferredPrompt && (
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
        )}

        <div className="flex gap-2.5">
          <button
            type="button"
            className="flex-1 h-[42px] rounded-full border-0 bg-[#eceeed] text-[#333333] text-[15px] font-medium cursor-pointer"
            onClick={handleClose}
          >
            ไว้ทีหลัง
          </button>
          {deferredPrompt ? (
            <button
              type="button"
              className="flex-1 h-[42px] rounded-full border-0 bg-brand-green text-white shadow-[0_4px_12px_rgba(45,157,111,0.28)] text-[15px] font-medium cursor-pointer"
              onClick={handleNativeInstall}
            >
              ติดตั้งลงเครื่อง
            </button>
          ) : (
            <button
              type="button"
              className="flex-1 h-[42px] rounded-full border-0 bg-brand-green text-white shadow-[0_4px_12px_rgba(45,157,111,0.28)] text-[15px] font-medium cursor-pointer"
              onClick={handleClose}
            >
              เข้าใจแล้ว
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
