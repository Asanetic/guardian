// CHECKING A WEB APP
//
// What this file does: opens a web app's address (for example https://app.example.com/health) from the Guardian app,
// the way a visitor's browser would, and decides whether the app is alive. The result is saved to the app's history
// and passed to the alert system, which emails the notification list when an app stops answering.
//
// How an answer is judged:
//   up    the page answered normally (200s and 300s), or asked for a login (401, 403: the app is alive)
//   warn  the page answered with another 4xx error, such as "not found": the address is probably wrong, not an outage
//   down  a 5xx error such as 503, no answer within the time limit, or the app could not be reached at all
import { randomBytes } from 'crypto';
import { lookup } from 'dns/promises';
import { isInternalAddress } from '../servers/portProbe';
import { recordCheckResult } from '../notify/alerts';

const requestTimeoutMs = 15000;
const statusNames = { 500: 'Server error', 502: 'Bad gateway', 503: 'Service unavailable', 504: 'Gateway timeout', 404: 'Page not found', 401: 'Login required', 403: 'Access refused' };

// Only normal web addresses are allowed.
export function isAllowedAppUrl(appUrl) {
  try {
    const parsedUrl = new URL(appUrl);
    return ['http:', 'https:'].includes(parsedUrl.protocol) && Boolean(parsedUrl.hostname);
  } catch {
    return false;
  }
}

// Everyday words for the common reasons a web address cannot be reached.
function explainConnectionError(errorCode) {
  if (errorCode === 'ECONNREFUSED') return 'Connection refused: nothing is listening at that address (the app may have stopped)';
  if (errorCode === 'ECONNRESET') return 'The connection was cut off by the app';
  if (errorCode === 'ETIMEDOUT' || errorCode === 'UND_ERR_CONNECT_TIMEOUT') return 'No answer: the connection timed out';
  if (/CERT|TLS|SSL/.test(errorCode)) return `The security certificate has a problem (${errorCode}). It may have expired.`;
  return `Could not connect${errorCode ? ` (${errorCode})` : ''}`;
}

const describeStatus = (httpStatus) => `The page answered ${httpStatus}${statusNames[httpStatus] ? ` (${statusNames[httpStatus]})` : ''}`;

function judgeStatus(httpStatus) {
  if (httpStatus >= 500) return { outcome: 'down', detail: describeStatus(httpStatus) };
  if (httpStatus === 401 || httpStatus === 403) return { outcome: 'up', detail: `${describeStatus(httpStatus)}. The app is alive and asks for a login.` };
  if (httpStatus >= 400) return { outcome: 'warn', detail: `${describeStatus(httpStatus)}. Check that the address is right.` };
  return { outcome: 'up', detail: `The page answered ${httpStatus}` };
}

// Opens the address once. Returns { outcome, httpStatus, detail, durationMs }. Never throws.
export async function probeAppUrl(appUrl) {
  const startedAt = Date.now();
  const finish = (outcome, detail, httpStatus = null) => ({ outcome, httpStatus, detail, durationMs: Date.now() - startedAt });
  if (!isAllowedAppUrl(appUrl)) return finish('warn', 'The address must start with http:// or https://');

  try {
    // In production, addresses inside the app's own network are refused, so this cannot be used to look around inside it.
    const hostName = new URL(appUrl).hostname.replace(/^\[|\]$/g, '');
    const { address } = await lookup(hostName);
    if (process.env.NODE_ENV === 'production' && isInternalAddress(address)) return finish('warn', 'Addresses inside the internal network cannot be checked.');

    const response = await fetch(appUrl, {
      method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(requestTimeoutMs), headers: { 'User-Agent': 'Guardian-Monitor' },
    });
    response.body?.cancel().catch(() => {});   // only the status matters, not the page
    const verdict = judgeStatus(response.status);
    return finish(verdict.outcome, verdict.detail, response.status);
  } catch (err) {
    const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    if (isTimeout) return finish('down', `No answer within ${requestTimeoutMs / 1000} seconds`);
    if (err.code === 'ENOTFOUND') return finish('down', 'The address could not be found (check the spelling, or the domain has expired)');
    const errorCode = err.cause?.code || err.cause?.errors?.[0]?.code || err.code || '';
    return finish('down', explainConnectionError(errorCode));
  }
}

// Checks one saved app: opens it, saves the result and its history, and tells the alert system. Returns the result.
export async function checkApp(conn, appRow) {
  const result = await probeAppUrl(appRow.url);
  try {
    await conn.execute(
      `INSERT INTO app_check_logs (record_id, app_id, hive_site_id, attempted_at, outcome, http_status, duration_ms, detail) VALUES (?, ?, ?, NOW(), ?, ?, ?, ?)`,
      [randomBytes(8).toString('hex'), appRow.record_id, appRow.hive_site_id, result.outcome, result.httpStatus, result.durationMs, result.detail.slice(0, 190)]);
    await conn.execute(
      'UPDATE monitored_apps SET last_checked_at = NOW(), state = ?, last_http_status = ?, last_response_ms = ?, last_detail = ? WHERE record_id = ?',
      [result.outcome, result.httpStatus, result.durationMs, result.detail.slice(0, 190), appRow.record_id]);
  } catch (err) {
    console.error('Could not save the app check:', err.message);   // a problem with the history must not stop the alert
  }
  await recordCheckResult(conn, {
    siteId: appRow.hive_site_id, targetKind: 'app', targetId: appRow.record_id, targetName: appRow.name, outcome: result.outcome, detail: `${appRow.url}: ${result.detail}`,
  });
  return result;
}
