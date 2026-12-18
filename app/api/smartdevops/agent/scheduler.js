// The automatic-check timer. Once a minute it asks "is any server due?" and checks those that are.
// Whether checks are on, and how often, is decided in the app (Overview > Automatic checks), so there is
// no cron line to edit on the server. It does nothing until someone switches checks on there.
import { runDueChecks } from './runDueChecks';

const tickEveryMilliseconds = 60 * 1000;

export function startGuardianScheduler() {
  // Next.js can load this file more than once (for example while developing); only one timer may run.
  if (globalThis.__guardianSchedulerStarted) return;
  globalThis.__guardianSchedulerStarted = true;

  let isRoundRunning = false;
  const timer = setInterval(async () => {
    if (isRoundRunning) return;   // the last round is still going; wait for the next tick
    isRoundRunning = true;
    try {
      await runDueChecks();
    } catch (err) {
      console.error('Automatic checks failed:', err.message);
    } finally {
      isRoundRunning = false;
    }
  }, tickEveryMilliseconds);
  timer.unref();   // never keeps the app from shutting down
}
