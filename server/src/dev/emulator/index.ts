import type { Express } from 'express';
import { config } from '../../config';
import { setMediaFetcher } from '../../routes/webhook';
import { emulatorHub, installEmulatorTransports } from './hub';
import { emulatorMediaFetcher, emulatorRouter, emulatorUsesLiveDatabase } from './router';

/**
 * Mount the browser WhatsApp emulator at /emu and capture outbound sends.
 *
 * Development only: `WHATSAPP_EMULATOR=true`. It writes real sessions and
 * trips, so it refuses the live project - point TEST_SUPABASE_* at the local
 * stack (the `npm run emu` script does that through NODE_ENV=test).
 */
export function installEmulator(app: Express): void {
  if (!config.whatsappEmulator) return;

  if (emulatorUsesLiveDatabase()) {
    throw new Error(
      'WHATSAPP_EMULATOR refuses to run against the live database. ' +
        'Set TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY to the local ' +
        'Supabase stack (see docs/testing.md), or unset WHATSAPP_EMULATOR.',
    );
  }

  installEmulatorTransports(emulatorHub);
  setMediaFetcher(emulatorMediaFetcher);
  app.use('/emu', emulatorRouter);

  console.log(`[EMULATOR] WhatsApp emulator at http://localhost:${config.port}/emu`);
  console.warn('[EMULATOR] outbound WhatsApp messages are captured, not sent');
}
