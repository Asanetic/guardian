// Everything the Overview shows, for the logged-in tenant.
import { connectGuardianDb } from '../guardianDb';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'select', role: 'view_servers', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  let conn;
  try {
    conn = await connectGuardianDb();
    const siteId = authData?.hive_site_id ?? null;
    const readRows = async (query, params = [siteId]) => (await conn.execute(query, params))[0];
    // Rows of each server's newest report in a history table.
    const latestOf = (tableName, columns) => readRows(
      `SELECT ${columns} FROM ${tableName} history
       JOIN (SELECT server_id, MAX(recorded_at) AS newest_at FROM ${tableName} WHERE hive_site_id <=> ? GROUP BY server_id) latest
         ON latest.server_id = history.server_id AND latest.newest_at = history.recorded_at`);

    const servers = await readRows('SELECT record_id, name, role, status, last_seen_at FROM servers WHERE hive_site_id <=> ? ORDER BY name LIMIT 100');
    const metrics = await latestOf('server_metrics', 'history.server_id, history.cpu_percent, history.ram_percent');
    const disks = await latestOf('server_disks', 'history.server_id, history.mount_point, history.total_bytes, history.free_bytes');
    const checks = await readRows(
      `SELECT server_id, check_key, value FROM server_checks
       WHERE hive_site_id <=> ? AND check_key = 'ufw_status' AND status <> 'ok'`);
    const logins = await readRows(
      `SELECT record_id, server_id, username, ip_address, result, is_whitelisted, happened_at FROM login_events
       WHERE hive_site_id <=> ? AND result = 'success' AND happened_at > NOW() - INTERVAL 24 HOUR ORDER BY happened_at DESC LIMIT 20`);
    const loginAttempts = await readRows(
      `SELECT record_id, server_id, username, ip_address, method, result, is_whitelisted, happened_at FROM login_events
       WHERE hive_site_id <=> ? AND happened_at > NOW() - INTERVAL 24 HOUR ORDER BY happened_at DESC LIMIT 50`);
    const firewallChecks = await readRows(
      `SELECT server_id, check_key, value, detail FROM server_checks
       WHERE hive_site_id <=> ? AND check_key IN ('ufw_status', 'ufw_incoming', 'ufw_rules')`);
    const blockedIps = await readRows(
      `SELECT server_id, source_ip, GROUP_CONCAT(DISTINCT port ORDER BY port) AS ports, SUM(hits) AS tries, MAX(last_seen_at) AS last_seen_at
       FROM port_events WHERE hive_site_id <=> ? AND last_seen_at > NOW() - INTERVAL 24 HOUR
       GROUP BY server_id, source_ip ORDER BY tries DESC LIMIT 15`);
    const [whitelist] = await readRows('SELECT COUNT(*) AS total FROM ip_whitelist WHERE hive_site_id <=> ? AND is_active = 1');
    // The web apps table may not exist yet on a server that has not run the latest database changes; the overview must still load.
    const apps = await readRows(
      `SELECT record_id, name, url, is_enabled, state, last_checked_at, last_response_ms, last_detail FROM monitored_apps WHERE hive_site_id <=> ? ORDER BY name LIMIT 100`)
      .catch(() => []);
    const databases = await readRows(
      `SELECT record_id, db_name, alias, engine, server_id, replica_server_id, total_rows, replica_total_rows, is_reachable, checked_at
       FROM db_instances WHERE hive_site_id <=> ? ORDER BY db_name LIMIT 200`);

    return Response.json({ status: 'success', data: { servers, metrics, disks, checks, logins, loginAttempts, firewallChecks, blockedIps, apps, databases, hasWhitelist: whitelist.total > 0 } });
  } catch (err) {
    console.error('Overview read failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not load the overview' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
