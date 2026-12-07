import { useEffect, useState } from 'react';

const IOS_INSTALL_DISMISSED_KEY = 'rod-khayaa-ios-install-dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}

export function PwaInstallPrompt() {
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalonePwa()) return;

    // 1. Android / Desktop Chromium native install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    // 2. iOS Safari does not fire `beforeinstallprompt` — show a clean "Add to Home Screen" guide
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(IOS_INSTALL_DISMISSED_KEY) === '1';
    } catch {
      dismissed = false;
    }

    if (isIosDevice() && !dismissed) {
      const timer = window.setTimeout(() => setShowIosGuide(true), 1200);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      };
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const dismissIosGuide = () => {
    setShowIosGuide(false);
    try {
      window.localStorage.setItem(IOS_INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  if (deferredPrompt) {
    return (
      <div className="pwa-install-pill-wrap">
        <button
          type="button"
          className="pwa-install-pill-btn"
          onClick={handleNativeInstall}
        >
          <img src="/icon-192.png" alt="" className="pwa-install-pill-icon" />
          <span>ติดตั้งแอปลงเครื่อง</span>
        </button>
      </div>
    );
  }

  if (!showIosGuide) return null;

  return (
    <aside className="ios-install-card" aria-label="วิธีติดตั้งแอปบน iPhone">
      <button
        type="button"
        className="ios-install-close"
        onClick={dismissIosGuide}
        aria-label="ปิดคำแนะนำการติดตั้ง"
      >
        ×
      </button>

      <div className="ios-install-header">
        <img src="/apple-touch-icon.png" alt="" className="ios-install-icon" />
        <div className="ios-install-text">
          <p className="ios-install-title">ติดตั้งแอป "รถเก็บขยะ"</p>
          <p className="ios-install-subtitle">
            Safari บน iOS ไม่มีปุ่มดาวน์โหลดอัตโนมัติ ติดตั้งได้ใน 2 ขั้นตอน:
          </p>
        </div>
      </div>

      <div className="ios-install-steps">
        <span>
          1. แตะปุ่ม <strong>แชร์ (Share)</strong>{' '}
          <span className="ios-share-glyph" aria-hidden="true">
            ⎙
          </span>{' '}
          ที่แถบด้านล่าง
        </span>
        <span>
          2. เลือก <strong>"เพิ่มไปยังหน้าจอโฮม"</strong> (Add to Home Screen)
        </span>
      </div>
    </aside>
  );
}
