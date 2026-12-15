import { useEffect, useState } from 'react';
import { pollLogin, startLogin } from './api';
import { t, type Lang } from './i18n';

const POLL_MS = 2000;

type Phase =
  | { kind: 'landing' }
  | { kind: 'starting' }
  | { kind: 'waiting'; code: string; pollToken: string; whatsapp: string; emulator: boolean }
  | { kind: 'expired' }
  | { kind: 'error' };

/**
 * The landing page, then WhatsApp sign-in: the page shows a code, the driver
 * sends it from their own number, and WhatsApp proves who they are.
 * Nothing here needs a password.
 */
export function Login({ lang, onSignedIn }: { lang: Lang; onSignedIn: () => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'landing' });

  async function begin() {
    setPhase({ kind: 'starting' });
    try {
      const started = await startLogin();
      setPhase({
        kind: 'waiting',
        code: started.code,
        pollToken: started.pollToken,
        whatsapp: started.whatsapp.replace(/\D/g, ''),
        emulator: started.emulator,
      });
    } catch {
      setPhase({ kind: 'error' });
    }
  }

  const waiting = phase.kind === 'waiting' ? phase : null;
  const pollToken = waiting?.pollToken ?? '';

  useEffect(() => {
    if (!pollToken) return;
    const timer = setInterval(() => {
      void pollLogin(pollToken)
        .then((status) => {
          if (!status.pending) onSignedIn();
        })
        .catch(() => {
          clearInterval(timer);
          setPhase({ kind: 'expired' });
        });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [pollToken, onSignedIn]);

  return (
    <div className="middle">
      {phase.kind === 'landing' && (
        <ul className="features">
          <li>{t('featureJobs', lang)}</li>
          <li>{t('featureSpot', lang)}</li>
          <li>{t('featureWhatsapp', lang)}</li>
        </ul>
      )}

      {phase.kind === 'starting' && <p className="muted">{t('starting', lang)}</p>}

      {phase.kind === 'error' && <p className="error">{t('serverFailed', lang)}</p>}

      {waiting && (
        <>
          <p className="muted">{t('codeHint', lang)}</p>
          <p className="code">LOGIN {waiting.code}</p>
          <p className="muted">{t('waiting', lang)}</p>
        </>
      )}

      {phase.kind === 'expired' && <p className="error">{t('expired', lang)}</p>}

      <div className="actions">
        {phase.kind === 'landing' && (
          <button className="primary" onClick={() => void begin()}>
            {t('signIn', lang)}
          </button>
        )}

        {/* Test mode: the emulator plays WhatsApp, so the code still travels
            the real path - pick a phone there and send it. */}
        {waiting?.emulator && (
          <a
            className="secondary"
            href={`/emu?text=${encodeURIComponent(`LOGIN ${waiting.code}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            {t('openSimulator', lang)}
          </a>
        )}

        {phase.kind === 'error' && (
          <button className="primary" onClick={() => void begin()}>
            {t('retry', lang)}
          </button>
        )}

        {waiting && (
          <>
            <a
              className="primary"
              href={`https://wa.me/${waiting.whatsapp}?text=${encodeURIComponent(
                `LOGIN ${waiting.code}`,
              )}`}
            >
              {t('sendOnWhatsApp', lang)}
            </a>
            <button onClick={() => setPhase({ kind: 'landing' })}>{t('cancel', lang)}</button>
          </>
        )}

        {phase.kind === 'expired' && (
          <button className="primary" onClick={() => void begin()}>
            {t('retry', lang)}
          </button>
        )}
      </div>
    </div>
  );
}
