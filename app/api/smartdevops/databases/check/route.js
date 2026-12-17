// "Check status" for one database: asks its primary and replica servers to count it now.
import { connectDB } from '../../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { pullColumns, pullServer } from '../../agent/pullServer';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const staleAfterSeconds = 120;

async function checkOnServer(conn, serverRow, profile) {
  if (!serverRow.pull_url || !serverRow.pull_key) return { isOk: false, text: 'This server is not connected.' };
  let report = null;
  const failureReason = await pullServer(conn, serverRow, { isRecount: true, onReport: (received) => { report = received; } });
  if (failureReason) return { isOk: false, text: failureReason };

  const counted = report?.databases?.find((item) => item.engine === profile.engine && item.db_name === profile.db_name);
  if (!counted) return { isOk: false, text: 'The agent sent no counts. Update guardian.js on this server and restart it.' };
  if (!counted.is_reachable) return { isOk: false, text: 'Could not connect to the database. Check the user and password, or see "pm2 logs guardian".' };
  if (Date.now() / 1000 - counted.counted_at > staleAfterSeconds) return { isOk: true, text: 'Connected. Still counting, check again shortly.' };
  return { isOk: true, text: `Connected · ${counted.response_ms} ms · ${counted.tables.length} tables` };
}

export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'db_instances', source: 'db_instances', action: 'update', role: 'manage_db_instances', authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    const recordId = String((await request.json()).recordId || '');
    const siteId = authData?.hive_site_id || '';
    conn = await connectDB();
    const [profiles] = await conn.execute(
      `SELECT engine, db_name, server_id, replica_server_id, (db_user <> '' AND db_password <> '') AS has_login
       FROM db_instances WHERE record_id = ? AND hive_site_id = ?`, [recordId, siteId]);
    const profile = profiles[0];
    if (!profile) return reply('error', 'Database not found.', 404);
    if (!profile.has_login) return reply('error', 'Add the user and password under Edit database first.', 400);

    const resultList = [];
    for (const [role, serverId] of [['Primary', profile.server_id], ['Replica', profile.replica_server_id]]) {
      if (!serverId) continue;
      const [serverRows] = await conn.execute(`SELECT name, ${pullColumns} FROM servers WHERE record_id = ? AND hive_site_id = ?`, [serverId, siteId]);
      if (!serverRows.length) continue;
      resultList.push({ role, serverName: serverRows[0].name, ...await checkOnServer(conn, serverRows[0], profile) });
    }
    return reply('success', 'Checked.', 200, { results: resultList });
  } catch (err) {
    console.error('Database check failed:', err.message);
    return reply('error', 'Could not run the check.', 500);
  } finally {
    if (conn) await conn.end();
  }
}
