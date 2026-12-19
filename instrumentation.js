// Runs once when the app starts. It starts Guardian's automatic-check timer (only on the server, never in the browser).
// The import sits inside the "nodejs" check on purpose: that is how Next.js knows not to bundle this
// server-only code (file access, email, network) for its browser-like edge runtime.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startGuardianScheduler } = await import('./app/api/smartdevops/agent/scheduler');
    startGuardianScheduler();
  }
}
