// Runs once when the app starts. It starts Guardian's automatic-check timer (only on the server, never in the browser).
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startGuardianScheduler } = await import('./app/api/smartdevops/agent/scheduler');
  startGuardianScheduler();
}
