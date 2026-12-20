// Read side of the agent data for one server, scoped to the logged-in tenant.
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';

const usageRanges = { '1h': { seconds: 3600, bucket: 300 }, '24h': { seconds: 86400, bucket: 3600 }, '7d': { seconds: 604800, bucket: 21600 } };
const availabilityRanges = { '24h': { seconds: 86400, bucket: 3600 }, '7d': { seconds: 604800, bucket: 21600 }, '30d': { seconds: 2592000, bucket: 86400 } };

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'select', role: 'view_servers', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  const serverId = new URL(request.url).searchParams.get('serverId') || '';
  let conn;
  try {
    conn = await connectGuardianDb();
    const scope = [serverId, authData?.hive_site_id ?? null];
    const readRows = async (query, extraParams = []) => (await conn.execute(query, [...scope, ...extraParams]))[0];
    const inScope = 'server_id = ? AND hive_site_id <=> ?';

    // One row per time bucket; slot 0 is the newest.
    const readBuckets = ({ seconds, bucket }) => readRows(
      `SELECT FLOOR((UNIX_TIMESTAMP() - UNIX_TIMESTAMP(recorded_at)) / ${bucket}) AS slot, ROUND(AVG(cpu_percent)) AS cpu, ROUND(AVG(ram_percent)) AS ram
       FROM server_metrics WHERE ${inScope} AND recorded_at > NOW() - INTERVAL ${seconds} SECOND GROUP BY slot ORDER BY slot DESC`);

    const usage = {};
    for (const [rangeKey, range] of Object.entries(usageRanges)) usage[rangeKey] = await readBuckets(range);

    // A slot is judged only by the hits made on the server in it. No hits (e.g. the cron was off) is 'unknown', never 'down'.
    // Reports saved before hits were logged count as successful hits.
    const availability = {};
    for (const [rangeKey, range] of Object.entries(availabilityRanges)) {
      const reportRows = await readBuckets(range);
      const hitRows = await readRows(
        `SELECT FLOOR((UNIX_TIMESTAMP() - UNIX_TIMESTAMP(attempted_at)) / ${range.bucket}) AS slot, outcome, SUM(check_count) AS total
         FROM server_pull_logs WHERE ${inScope} AND attempted_at > NOW() - INTERVAL ${range.seconds} SECOND GROUP BY slot, outcome`);
      const countsBySlot = new Map();
      const addCount = (slot, outcome, total) => {
        const counts = countsBySlot.get(Number(slot)) || { up: 0, warn: 0, down: 0 };
        counts[outcome] += Number(total);
        countsBySlot.set(Number(slot), counts);
      };
      hitRows.forEach((row) => addCount(row.slot, row.outcome, row.total));
      const loggedSlots = new Set(hitRows.map((row) => Number(row.slot)));
      reportRows.filter((row) => !loggedSlots.has(Number(row.slot))).forEach((row) => addCount(row.slot, 'up', 1));

      const oldestSlot = countsBySlot.size ? Math.max(...countsBySlot.keys()) : -1;
      availability[rangeKey] = Array.from({ length: oldestSlot + 1 }, (unused, i) => {
        const counts = countsBySlot.get(oldestSlot - i);
        let state = 'unknown';
        if (counts) state = counts.up && !counts.warn && !counts.down ? 'up' : !counts.up && counts.down ? 'down' : 'warn';
        return { stepsBack: oldestSlot - i, state };
      });
    }

    const disks = await readRows(
      `SELECT mount_point, total_bytes, free_bytes FROM server_disks WHERE ${inScope}
       AND recorded_at = (SELECT MAX(recorded_at) FROM server_disks WHERE server_id = ?)`, [serverId]);
    const logins = await readRows(
      `SELECT record_id, username, ip_address, method, result, is_whitelisted, happened_at FROM login_events WHERE ${inScope} ORDER BY happened_at DESC LIMIT 20`);
    const ports = await readRows(
      `SELECT record_id, port, protocol, source_ip, action, hits, last_seen_at FROM port_events WHERE ${inScope} ORDER BY last_seen_at DESC LIMIT 20`);
    const checks = await readRows(`SELECT check_key, status, value, detail FROM server_checks WHERE ${inScope}`);

    return Response.json({ status: 'success', data: { usage, availability, disks, logins, ports, checks } });
  } catch (err) {
    console.error('Live server read failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not load server data' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
