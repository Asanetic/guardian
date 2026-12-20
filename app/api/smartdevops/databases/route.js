// Database profiles (db_instances) of the logged-in tenant. Passwords are stored encrypted and never returned.
import { randomBytes } from 'crypto';
import { connectGuardianDb } from '../guardianDb';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';
import { encryptSecret } from '../agent/pullServer';

const engineList = ['mysql', 'postgres'];
const safeName = /^[\w$][\w$.-]{0,63}$/;
const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

// Runs a handler with a logged-in, authorised tenant and a DB connection that is always released.
async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'db_instances', source: 'db_instances', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return reply('error', 'This server already has a database with that name.', 409);
    console.error(`Database profile ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_db_instances', async (conn, tenant) => {
    const [databaseRows] = await conn.execute(
      `SELECT record_id, server_id, replica_server_id, alias, db_name, engine, db_host, db_port, db_user, admin_url, (db_password <> '') AS has_password, total_rows, checked_at, replica_total_rows, replica_checked_at
       FROM db_instances WHERE hive_site_id = ? ORDER BY db_name LIMIT 200`, [tenant.siteId]);

    // ?recordId= also returns that database's table counts.
    const recordId = new URL(request.url).searchParams.get('recordId');
    let tableRows = [];
    if (recordId) {
      [tableRows] = await conn.execute(
        'SELECT table_name, row_count, replica_row_count, size_bytes, replica_size_bytes FROM db_table_stats WHERE db_instance_id = ? AND hive_site_id = ? ORDER BY table_name LIMIT 300',
        [recordId, tenant.siteId]);
    }
    return reply('success', 'ok', 200, { data: databaseRows, tables: tableRows });
  });
}

// Creates a profile, or updates it when recordId is given.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_db_instances', async (conn, tenant) => {
    const body = await request.json();
    const recordId = cleanText(body.recordId, 50);
    const dbName = cleanText(body.db_name, 100);
    const engine = cleanText(body.engine, 12);
    const serverId = cleanText(body.server_id, 50);
    const replicaServerId = cleanText(body.replica_server_id, 50);
    const adminUrl = cleanText(body.admin_url, 255);
    const dbPort = Number(body.db_port) || null;

    if (!dbName || !serverId || !engineList.includes(engine)) return reply('error', 'Name, engine and server are required.', 400);
    if (dbPort && (dbPort < 1 || dbPort > 65535)) return reply('error', 'The port must be between 1 and 65535.', 400);
    // Only web addresses: this is shown as a link.
    if (adminUrl && !/^https?:\/\//i.test(adminUrl)) return reply('error', 'The admin tool URL must start with http:// or https://', 400);
    const dbUser = cleanText(body.db_user, 64);
    const dbPassword = String(body.db_password ?? '');
    if (!safeName.test(dbName) || (dbUser && !safeName.test(dbUser))) return reply('error', 'Database name and user may only use letters, numbers, _ $ . -', 400);
    if (dbPassword.length > 190) return reply('error', 'The password is too long.', 400);
    if (replicaServerId === serverId) return reply('error', 'The replica must be on a different server.', 400);

    const serverIds = [serverId, replicaServerId].filter(Boolean);
    const [ownedServers] = await conn.execute(
      `SELECT record_id FROM servers WHERE hive_site_id = ? AND record_id IN (${serverIds.map(() => '?').join(',')})`,
      [tenant.siteId, ...serverIds]);
    if (ownedServers.length !== serverIds.length) return reply('error', 'Server not found.', 404);

    const values = [serverId, replicaServerId || null, dbName, engine, cleanText(body.db_host, 190) || null, dbPort,
      dbUser || null, adminUrl || null, cleanText(body.alias, 100) || null];
    const encryptedPassword = dbPassword ? encryptSecret(dbPassword) : null;

    if (recordId) {
      const [savedRows] = await conn.execute(
        'SELECT server_id, replica_server_id, db_user, db_password FROM db_instances WHERE record_id = ? AND hive_site_id = ?', [recordId, tenant.siteId]);
      if (!savedRows.length) return reply('error', 'Database not found.', 404);
      // A saved password is only kept while it goes to the same servers and user.
      const isSameTarget = savedRows[0].server_id === serverId && (savedRows[0].replica_server_id || '') === replicaServerId
        && (savedRows[0].db_user || '') === dbUser;
      if (!encryptedPassword && savedRows[0].db_password && !isSameTarget) return reply('error', 'Enter the password again after changing the servers or user.', 400);
      const [result] = await conn.execute(
        `UPDATE db_instances SET server_id = ?, replica_server_id = ?, db_name = ?, engine = ?, db_host = ?, db_port = ?, db_user = ?, admin_url = ?, alias = ?, db_password = COALESCE(?, db_password), updated_at = NOW()
         WHERE record_id = ? AND hive_site_id = ?`, [...values, encryptedPassword, recordId, tenant.siteId]);
      if (!result.affectedRows) return reply('error', 'Database not found.', 404);
      return reply('success', 'Saved.', 200, { recordId });
    }

    const newRecordId = randomBytes(8).toString('hex');
    await conn.execute(
      `INSERT INTO db_instances (server_id, replica_server_id, db_name, engine, db_host, db_port, db_user, admin_url, alias, db_password, record_id, role, created_at, hive_site_id, hive_site_name)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'primary',NOW(),?,?)`, [...values, encryptedPassword, newRecordId, tenant.siteId, tenant.siteName]);
    return reply('success', 'Saved.', 200, { recordId: newRecordId });
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_db_instances', async (conn, tenant) => {
    const recordId = cleanText((await request.json()).recordId, 50);
    await conn.beginTransaction();
    try {
      const [ownedRows] = await conn.execute('SELECT record_id FROM db_instances WHERE record_id = ? AND hive_site_id = ? FOR UPDATE', [recordId, tenant.siteId]);
      if (!ownedRows.length) {
        await conn.rollback();
        return reply('error', 'Database not found.', 404);
      }
      await conn.execute('DELETE FROM db_table_stats WHERE db_instance_id = ?', [recordId]);
      await conn.execute('DELETE FROM db_instances WHERE record_id = ?', [recordId]);
      await conn.commit();
      return reply('success', 'Deleted.');
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  });
}
