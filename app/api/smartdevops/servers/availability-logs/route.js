// The hits behind the availability chart: every time the app called the server, and how it answered.
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';

const rangeSeconds = { '24h': 86400, '7d': 604800, '30d': 2592000 };
const maxLogRows = 200;

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'select', role: 'view_servers', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  const searchParams = new URL(request.url).searchParams;
  const serverId = searchParams.get('serverId') || '';
  const seconds = rangeSeconds[searchParams.get('range')] || rangeSeconds['24h'];
  let conn;
  try {
    conn = await connectGuardianDb();
    const scope = [serverId, authData?.hive_site_id ?? null];
    const onlyProblems = searchParams.get('problems') === '1' ? "AND outcome <> 'up'" : '';
    const [hitRows] = await conn.execute(
      `SELECT attempted_at, outcome, http_status, duration_ms, detail, check_count, slowest_ms FROM server_pull_logs
       WHERE server_id = ? AND hive_site_id <=> ? AND attempted_at > NOW() - INTERVAL ${seconds} SECOND ${onlyProblems} ORDER BY attempted_at DESC LIMIT ${maxLogRows}`, scope);
    const [[totals]] = await conn.execute(
      `SELECT SUM(check_count) AS total, SUM(CASE WHEN outcome <> 'up' THEN check_count ELSE 0 END) AS problems FROM server_pull_logs WHERE server_id = ? AND hive_site_id <=> ? AND attempted_at > NOW() - INTERVAL ${seconds} SECOND`, scope);
    return Response.json({ status: 'success', data: hitRows, total: Number(totals.total || 0), problems: Number(totals.problems || 0), shown: hitRows.length });
  } catch (err) {
    console.error('Availability logs read failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not load the logs' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
