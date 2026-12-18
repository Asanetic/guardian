// Automatic-check settings for the logged-in tenant: on/off, how often, and any per-server exceptions.
// The timer in agent/scheduler.js reads these every minute, so changes apply without restarting anything.
import { connectDB } from '../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

const allowedIntervalMinutes = [1, 2, 5, 10, 15, 30, 60];
const defaultIntervalMinutes = 5;

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'servers', source: 'servers', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectDB();
    return await handler(conn, authData?.hive_site_id || '');
  } catch (err) {
    console.error(`Schedule ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_servers', async (conn, siteId) => {
    const [scheduleRows] = await conn.execute('SELECT is_enabled, interval_minutes FROM guardian_schedule WHERE hive_site_id = ?', [siteId]);
    const scheduleRow = scheduleRows[0];
    const [serverRows] = await conn.execute(
      "SELECT record_id, name, check_interval_minutes, (pull_url <> '' AND pull_key <> '') AS has_address FROM servers WHERE hive_site_id = ? ORDER BY name", [siteId]);
    return reply('success', 'ok', 200, {
      isEnabled: Boolean(scheduleRow?.is_enabled),
      intervalMinutes: scheduleRow?.interval_minutes || defaultIntervalMinutes,
      allowedIntervalMinutes,
      servers: serverRows.map((server) => ({
        serverId: server.record_id, name: server.name, hasAddress: Boolean(server.has_address),
        checkIntervalMinutes: server.check_interval_minutes,   // empty = follow the default, 0 = never
      })),
    });
  });
}

// Accepts: { isEnabled, intervalMinutes, serverIntervals: { <serverId>: null | 0 | minutes } }
export async function POST(request) {
  return withTenant(request, 'update', 'manage_servers', async (conn, siteId) => {
    const body = await request.json();
    const intervalMinutes = Number(body.intervalMinutes);
    if (!allowedIntervalMinutes.includes(intervalMinutes)) return reply('error', 'Choose one of the listed times.', 400);

    await conn.execute(
      `INSERT INTO guardian_schedule (hive_site_id, is_enabled, interval_minutes, updated_at) VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE is_enabled = VALUES(is_enabled), interval_minutes = VALUES(interval_minutes), updated_at = NOW()`,
      [siteId, body.isEnabled ? 1 : 0, intervalMinutes]);

    const serverIntervals = body.serverIntervals && typeof body.serverIntervals === 'object' ? body.serverIntervals : {};
    for (const [serverId, serverInterval] of Object.entries(serverIntervals)) {
      const isFollowingDefault = serverInterval === null || serverInterval === '';
      const isNever = Number(serverInterval) === 0 && !isFollowingDefault;
      if (!isFollowingDefault && !isNever && !allowedIntervalMinutes.includes(Number(serverInterval))) continue;
      await conn.execute('UPDATE servers SET check_interval_minutes = ? WHERE record_id = ? AND hive_site_id = ?',
        [isFollowingDefault ? null : Number(serverInterval), serverId, siteId]);
    }
    return reply('success', body.isEnabled ? 'Automatic checks are on.' : 'Automatic checks are off.');
  });
}
