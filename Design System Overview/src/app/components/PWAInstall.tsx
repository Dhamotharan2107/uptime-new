import { useEffect, useState } from 'react';
import { Download, X, Share } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallWindow = Window & { __opentrackInstallPrompt?: BeforeInstallPromptEvent | null };

const DISMISS_KEY = 'pwa-install-dismissed';

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;
}

function isInStandaloneMode() {
  return (window.navigator as any).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function currentPrompt(): BeforeInstallPromptEvent | null {
  return (window as InstallWindow).__opentrackInstallPrompt || null;
}

export default function PWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSHint, setShowIOSHint] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(DISMISS_KEY)) return;
    if (isInStandaloneMode()) return;

    if (isIOS()) {
      setShowIOSHint(true);
      setVisible(true);
      return;
    }

    // Pick up an event captured by the inline script in index.html before
    // React mounted, or wait for one that arrives later.
    const sync = () => {
      const prompt = currentPrompt();
      if (!prompt) return;
      setDeferredPrompt(prompt);
      setVisible(true);
    };

    sync();

    const onPrompt = () => sync();
    const onInstalled = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('opentrack-installprompt', onPrompt);
    window.addEventListener('opentrack-installed', onInstalled);
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => {
      window.removeEventListener('opentrack-installprompt', onPrompt);
      window.removeEventListener('opentrack-installed', onInstalled);
      window.removeEventListener('beforeinstallprompt', onPrompt);
    };
  }, []);

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  const install = async () => {
    const promptEvent = deferredPrompt || currentPrompt();
    if (!promptEvent) return;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') setVisible(false);
    } catch {
      // Prompt was already used or dismissed; the browser owns the UI now.
    }
    setDeferredPrompt(null);
    (window as InstallWindow).__opentrackInstallPrompt = null;
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-24 left-4 right-4 z-[150]">
      <div className="rounded-2xl border border-primary/20 bg-card shadow-[0_8px_32px_rgba(139,92,246,0.2)] overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Download size={20} className="text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-foreground">Install OpenTrack</p>
            {showIOSHint ? (
              <p className="text-xs text-muted-foreground leading-tight mt-0.5">
                Tap <Share size={11} className="inline -mt-0.5 mx-0.5" /> then <strong>Add to Home Screen</strong>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Add to your home screen</p>
            )}
          </div>
          {!showIOSHint && (
            <button
              onClick={install}
              className="shrink-0 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white"
            >
              Install
            </button>
          )}
          <button onClick={dismiss} className="shrink-0 p-1 text-muted-foreground hover:text-foreground">
            <X size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
