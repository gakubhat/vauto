import { useEffect, useState } from 'react';
import { t, type Lang } from './i18n';

/** Chrome's install event, which the DOM lib does not type. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Shows "Install app" only when the browser actually offers installation
 * (Android Chrome fires `beforeinstallprompt` once the PWA is installable).
 * Without the event there is nothing useful to show, so nothing renders.
 */
export function InstallHint({ lang }: { lang: Lang }) {
  const [offer, setOffer] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setOffer(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setOffer(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!offer) return null;

  return (
    <div className="install-hint">
      <span>{t('installHint', lang)}</span>
      <button
        className="primary"
        onClick={() => {
          void offer.prompt();
          setOffer(null);
        }}
      >
        {t('install', lang)}
      </button>
    </div>
  );
}
