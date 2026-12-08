import { useEffect, useState, type ReactNode } from 'react';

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

    // Open automatically every time someone visits on mobile without having the PWA installed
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

  const steps: ReactNode[] = ios
    ? [
        <>
          แตะปุ่ม <span className="th-keep">แชร์ (Share)</span> ที่แถบด้านล่าง
        </>,
        <>
          เลือก <span className="th-keep">"เพิ่มไปยังหน้าจอโฮม"</span>{' '}
          <span className="th-keep">(Add to Home Screen)</span>
        </>,
      ]
    : [
        <>
          แตะเมนู <span className="th-keep">⋮</span> ที่มุมขวาบนของเบราว์เซอร์
        </>,
        <>
          เลือก <span className="th-keep">"ติดตั้งแอป"</span> หรือ{' '}
          <span className="th-keep">"เพิ่มลงในหน้าจอหลัก"</span>
        </>,
      ];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
      onClick={handleClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-app-badge" aria-hidden="true">
          <img src="/icon-192.png" alt="" />
        </div>

        <h2 id="install-modal-title" className="modal-title">
          ติดตั้งแอป <span className="th-keep">"รถเก็บขยะ"</span> ลงเครื่อง
        </h2>
        <p className="modal-desc">
          เพิ่มแอปไว้บน<span className="th-keep">หน้าจอโฮม</span>
          <wbr />
          เพื่อเปิดใช้งานแบบ<span className="th-keep">เต็มหน้าจอ</span>
          <wbr />
          และรับ<span className="th-keep">การแจ้งเตือน</span>ได้สะดวกขึ้น
        </p>

        {!deferredPrompt && (
          <div className="modal-guide-box">
            <p className="modal-guide-heading">{guideTitle}</p>
            <ol className="modal-guide-steps">
              {steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="modal-btn-secondary"
            onClick={handleClose}
          >
            ไว้ทีหลัง
          </button>
          {deferredPrompt ? (
            <button
              type="button"
              className="modal-btn-primary modal-btn-green"
              onClick={handleNativeInstall}
            >
              ติดตั้งลงเครื่อง
            </button>
          ) : (
            <button
              type="button"
              className="modal-btn-primary modal-btn-green"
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
