// PULLING A SERVER'S REPORT
//
// What this file does: the Guardian app calls the small helper program ("Guardian agent") running on each of your
// servers, asks it for a status report, and saves that report in the database. This file does the calling.
//
// It also keeps every secret (view keys, database passwords) encrypted in the database, and writes a log line for
// every call, so the availability chart can tell "the server failed" apart from "we did not ask".
//
// Used by: the cron endpoint, the "Check status" button, the database check, and saving a server's connection.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { saveAgentReport } from './saveReport';
import { parseWatchPorts, savePortWatch } from './portWatch';
import { recordCheckResult } from '../notify/alerts';

const maxReportBytes = 1024 * 1024;      // a report larger than 1 MB is refused
const requestTimeoutMs = 30000;          // how long we wait for a server to answer
const maxDatabasesPerPull = 20;

/* ============================================================================================
   1. KEEPING SECRETS ENCRYPTED
   Stored text looks like "iv.tag.data": three base64 parts joined by dots (AES-256-GCM encryption).
   ============================================================================================ */

// The encryption key comes from the GUARDIAN_PULL_SECRET setting in .env. Without it, nothing can be encrypted.
function getEncryptionKey() {
  if (!process.env.GUARDIAN_PULL_SECRET) throw new Error('GUARDIAN_PULL_SECRET is not set');
  return createHash('sha256').update(process.env.GUARDIAN_PULL_SECRET).digest();
}

// Turns a secret (a view key or a database password) into text that is safe to store.
export function encryptSecret(secretText) {
  const randomStart = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), randomStart);
  const encrypted = Buffer.concat([cipher.update(secretText, 'utf8'), cipher.final()]);
  return [randomStart, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join('.');
}

// Turns stored text back into the original secret. Fails if the text was changed or the key is different.
function decryptSecret(storedSecret) {
  const [randomStart, authTag, encrypted] = storedSecret.split('.').map((part) => Buffer.from(part, 'base64'));
  const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), randomStart);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

/* ============================================================================================
   2. WHAT WE SEND TO THE SERVER
   ============================================================================================ */

// Only secure (https) addresses are allowed, because the view key travels with every call.
// While developing, plain http is allowed for localhost only.
export function isAllowedPullUrl(pullUrl) {
  try {
    const parsedUrl = new URL(pullUrl);
    if (parsedUrl.protocol === 'https:') return true;
    const isLocalAddress = ['localhost', '127.0.0.1'].includes(parsedUrl.hostname);
    return process.env.NODE_ENV !== 'production' && parsedUrl.protocol === 'http:' && isLocalAddress;
  } catch {
    return false;
  }
}

// The databases saved in the app for this server (as primary or replica) that have a login,
// with their passwords decrypted, so the agent can count their rows.
async function readDatabaseProfiles(conn, serverRow) {
  const [databaseRows] = await conn.execute(
    `SELECT engine, db_name, db_user, db_password, db_port FROM db_instances
     WHERE hive_site_id = ? AND (server_id = ? OR replica_server_id = ?) AND db_user <> '' AND db_password <> '' LIMIT ${maxDatabasesPerPull}`,
    [serverRow.hive_site_id || '', serverRow.record_id, serverRow.record_id]);
  return databaseRows.map((databaseRow) => ({
    engine: databaseRow.engine, db_name: databaseRow.db_name, user: databaseRow.db_user,
    password: decryptSecret(databaseRow.db_password), port: databaseRow.db_port,
  }));
}

// The server columns every pull needs. "received_at" is the database's own clock, used as the time of the report.
export const pullColumns = 'record_id, name, pull_url, pull_key, audit_paths, watch_ports, ip_address, app_url, hive_site_id, hive_site_name, NOW() AS received_at';

// Calls the agent on the server. Sends the app's settings (databases, ports to watch, folders to audit) only when
// there are some; otherwise it is a plain GET request. Returns the server's answer.
async function askServerForReport(conn, serverRow, isRecount) {
  // An address ending in .php is called exactly as saved (the old PHP helper). The Node agent answers at /data.
  const isPhpHelper = new URL(serverRow.pull_url).pathname.endsWith('.php');
  const reportUrl = isPhpHelper ? serverRow.pull_url : `${serverRow.pull_url.replace(/\/+$/, '')}/data`;

  // The PHP helper cannot count databases or watch ports, so no passwords or settings are ever sent to it.
  const databases = isPhpHelper ? [] : await readDatabaseProfiles(conn, serverRow);
  const auditPaths = isPhpHelper ? [] : String(serverRow.audit_paths || '').split('\n').filter(Boolean);
  const watchPorts = isPhpHelper ? [] : parseWatchPorts(serverRow.watch_ports);
  const hasSettingsToSend = databases.length > 0 || auditPaths.length > 0 || watchPorts.length > 0;

  return fetch(reportUrl, {
    method: hasSettingsToSend ? 'POST' : 'GET',
    headers: { 'x-view-key': decryptSecret(serverRow.pull_key), ...(hasSettingsToSend && { 'Content-Type': 'application/json' }) },
    body: hasSettingsToSend ? JSON.stringify({ databases, auditPaths, watchPorts, refresh: isRecount }) : undefined,
    redirect: 'error',                          // never follow a redirect, so the view key cannot be sent to another address
    cache: 'no-store',
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
}

/* ============================================================================================
   3. LOGGING EVERY CALL
   ============================================================================================ */

// Writes one log line for a call, and updates the server's status and "last checked" time.
//
// The outcome says how the call went:
//   'up'   the server answered with a valid report
//   'down' the server could not be reached, timed out, or answered with a 5xx error
//   'warn' the server answered, but with an error (for example a wrong key) or with something that is not a report
async function logPullAttempt(conn, serverRow, { outcome, httpStatus, detail, startedAt }) {
  try {
    await conn.execute(
      `INSERT INTO server_pull_logs (record_id, server_id, hive_site_id, hive_site_name, attempted_at, outcome, http_status, duration_ms, detail)
       VALUES (?, ?, ?, ?, NOW(), ?, ?, ?, ?)`,
      [randomBytes(8).toString('hex'), serverRow.record_id, serverRow.hive_site_id || '', serverRow.hive_site_name || '',
        outcome, httpStatus ?? null, Date.now() - startedAt, detail ? detail.slice(0, 190) : null]);

    const statusForOutcome = { up: 'online', down: 'unreachable', warn: 'check_failed' };
    await conn.execute('UPDATE servers SET last_checked_at = NOW(), status = ? WHERE record_id = ?', [statusForOutcome[outcome], serverRow.record_id]);
    // Tell the alert system, which emails the notification list when the server stays down (and when it is back).
    await recordCheckResult(conn, {
      siteId: serverRow.hive_site_id || '', targetKind: 'server', targetId: serverRow.record_id, targetName: serverRow.name || serverRow.record_id, outcome, detail,
    });
  } catch (err) {
    // A problem with the log must never stop the pull itself.
    console.error('Could not write the pull log:', err.message);
  }
}

/* ============================================================================================
   4. PULLING ONE SERVER
   ============================================================================================ */

// Pulls one server's report and saves it. Returns '' when it worked, otherwise a short reason. Never throws.
//   isRecount: ask the agent to count database rows right now instead of reusing its last counts
//   onReport:  optional function that receives the report the server sent
export async function pullServer(conn, serverRow, { isRecount = false, onReport } = {}) {
  // A wrong address is a settings problem, not a call to the server, so it is not logged as one.
  if (!isAllowedPullUrl(serverRow.pull_url)) return 'The URL must start with https://';

  // What we will record about this call. It starts as "down" and is corrected as we learn more.
  const attempt = { outcome: 'down', httpStatus: null, detail: '', startedAt: Date.now() };
  let isReportReceived = false;   // true once a valid report arrived, so a later failure is about saving it
  const recordFailure = (outcome, detail) => {
    attempt.outcome = outcome;
    attempt.detail = detail;
    return detail;
  };

  try {
    const response = await askServerForReport(conn, serverRow, isRecount);
    attempt.httpStatus = response.status;
    if (!response.ok) return recordFailure(response.status >= 500 ? 'down' : 'warn', `The server answered ${response.status}`);

    const replyText = await response.text();
    if (Buffer.byteLength(replyText) > maxReportBytes) return recordFailure('warn', 'The reply was too large');

    const report = JSON.parse(replyText);
    const looksLikeGuardianReport = Boolean(report?.metrics || report?.databases);
    if (!looksLikeGuardianReport) return recordFailure('warn', 'The reply is not Guardian data');

    isReportReceived = true;
    await saveAgentReport(conn, serverRow.record_id, serverRow, report);
    await savePortWatch(conn, serverRow, report.port_watch);
    onReport?.(report);
    attempt.outcome = 'up';
    return '';
  } catch (err) {
    console.error(`Pull failed for server ${serverRow.record_id}:`, err.message);
    const wasTimeout = err.name === 'TimeoutError' || err.name === 'AbortError';
    const serverAnswered = Boolean(attempt.httpStatus);
    attempt.outcome = serverAnswered ? 'warn' : 'down';
    // The reason shown to the user says which step failed, so the fix is obvious.
    attempt.detail = wasTimeout ? `No answer within ${requestTimeoutMs / 1000} seconds`
      : isReportReceived ? 'The report arrived but could not be saved. Check that every database update has been run on this app.'
      : serverAnswered ? 'The server answered, but the reply is not valid Guardian data'
      : err.cause?.message === 'unexpected redirect' ? 'The address redirects to another page, so it is not the Guardian address. Check the URL (it normally ends with /guardian) and that the domain points to this server.'
      : `Could not connect (${err.cause?.code || err.cause?.message || err.name})`;
    return attempt.detail;
  } finally {
    await logPullAttempt(conn, serverRow, attempt);
  }
}
