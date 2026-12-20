// Web apps that Guardian opens on a schedule to make sure they are alive (see agent/checkApp.js).
// List them, add or change one, check one right now, or remove one. Alerts for problems go to the notification list.
import { randomBytes } from 'crypto';
import { connectGuardianDb } from '../guardianDb';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';
import { checkApp, isAllowedAppUrl } from '../agent/checkApp';

const allowedIntervalMinutes = [1, 2, 5, 10, 15, 30, 60];
const historyRows = 50;

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'monitored_apps', source: 'monitored_apps', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '' });
  } catch (err) {
    console.error(`App checks ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

// The list of apps, or with ?appId=... the recent history of one app.
export async function GET(request) {
  return withTenant(request, 'select', 'view_monitored_apps', async (conn, tenant) => {
    const appId = new URL(request.url).searchParams.get('appId');
    if (appId) {
      const [historyList] = await conn.execute(
        `SELECT attempted_at, outcome, http_status, duration_ms, detail, check_count, slowest_ms FROM app_check_logs WHERE app_id = ? AND hive_site_id = ? ORDER BY attempted_at DESC LIMIT ${historyRows}`,
        [appId, tenant.siteId]);
      const [addressRows] = await conn.execute(
        'SELECT ip_address, times_seen, first_seen_at, last_seen_at FROM app_ip_hits WHERE app_id = ? AND hive_site_id = ? ORDER BY last_seen_at DESC LIMIT 50', [appId, tenant.siteId]).catch(() => [[]]);
      return reply('success', 'ok', 200, { data: historyList, addresses: addressRows });
    }
    const [appRows] = await conn.execute(
      `SELECT a.record_id, a.name, a.url, a.is_enabled, a.check_interval_minutes, a.last_checked_at, a.state, a.last_http_status, a.last_response_ms, a.last_detail,
              COALESCE(s.is_alerting, 0) AS is_alerting
       FROM monitored_apps a LEFT JOIN alert_states s ON s.target_kind = 'app' AND s.target_id = a.record_id
       WHERE a.hive_site_id = ? ORDER BY a.name LIMIT 500`, [tenant.siteId]);
    const [scheduleRows] = await conn.execute('SELECT is_enabled, interval_minutes FROM guardian_schedule WHERE hive_site_id = ?', [tenant.siteId]);
    const scheduleRow = scheduleRows[0] || {};
    return reply('success', 'ok', 200, {
      data: appRows, allowedIntervalMinutes,
      automaticChecks: { isEnabled: Boolean(scheduleRow.is_enabled), intervalMinutes: scheduleRow.interval_minutes || null },
    });
  });
}

// Adds an app, or changes one when recordId is given.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_monitored_apps', async (conn, tenant) => {
    const body = await request.json();
    const recordId = cleanText(body.recordId, 50);
    const name = cleanText(body.name, 120);
    const url = cleanText(body.url, 500);
    const isEnabled = body.isEnabled === false ? 0 : 1;
    const intervalValue = body.checkIntervalMinutes === '' || body.checkIntervalMinutes == null ? null : Number(body.checkIntervalMinutes);
    if (!name) return reply('error', 'Enter a name for this app.', 400);
    if (!isAllowedAppUrl(url)) return reply('error', 'Enter the full address, starting with https:// (or http://).', 400);
    if (intervalValue !== null && !allowedIntervalMinutes.includes(intervalValue)) return reply('error', 'Choose one of the listed times.', 400);

    if (recordId) {
      const [updateResult] = await conn.execute(
        'UPDATE monitored_apps SET name = ?, url = ?, is_enabled = ?, check_interval_minutes = ? WHERE record_id = ? AND hive_site_id = ?',
        [name, url, isEnabled, intervalValue, recordId, tenant.siteId]);
      if (!updateResult.affectedRows) return reply('error', 'App not found.', 404);
      return reply('success', 'Saved.');
    }
    const newRecordId = randomBytes(8).toString('hex');
    await conn.execute(
      'INSERT INTO monitored_apps (record_id, hive_site_id, hive_site_name, name, url, is_enabled, check_interval_minutes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
      [newRecordId, tenant.siteId, tenant.siteName, name, url, isEnabled, intervalValue]);
    // Check it straight away so the person sees at once whether the address works.
    const [[appRow]] = await conn.execute('SELECT record_id, hive_site_id, name, url FROM monitored_apps WHERE record_id = ?', [newRecordId]);
    const result = await checkApp(conn, appRow);
    return reply('success', 'Saved.', 200, { result });
  });
}

// Checks one app right now ("Check now" button).
export async function PUT(request) {
  return withTenant(request, 'update', 'manage_monitored_apps', async (conn, tenant) => {
    const { recordId } = await request.json();
    const [appRows] = await conn.execute('SELECT record_id, hive_site_id, name, url FROM monitored_apps WHERE record_id = ? AND hive_site_id = ?', [String(recordId ?? ''), tenant.siteId]);
    if (!appRows.length) return reply('error', 'App not found.', 404);
    return reply('success', 'Checked.', 200, { result: await checkApp(conn, appRows[0]) });
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_monitored_apps', async (conn, tenant) => {
    const { recordId } = await request.json();
    const appId = String(recordId ?? '');
    const [deleteResult] = await conn.execute('DELETE FROM monitored_apps WHERE record_id = ? AND hive_site_id = ?', [appId, tenant.siteId]);
    if (deleteResult.affectedRows) {
      await conn.execute('DELETE FROM app_check_logs WHERE app_id = ? AND hive_site_id = ?', [appId, tenant.siteId]);
      await conn.execute('DELETE FROM app_ip_hits WHERE app_id = ? AND hive_site_id = ?', [appId, tenant.siteId]).catch(() => {});
      await conn.execute("DELETE FROM alert_states WHERE target_kind = 'app' AND target_id = ? AND hive_site_id = ?", [appId, tenant.siteId]);
    }
    return reply('success', 'Removed.');
  });
}
