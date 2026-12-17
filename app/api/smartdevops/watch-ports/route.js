// Watched ports of the logged-in tenant: the list per server, and what the checks of the last 24 hours show.
import { connectDB } from '../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';
import { parseWatchPorts } from '../agent/portWatch';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'servers', source: 'servers', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);
  let conn;
  try {
    conn = await connectDB();
    return await handler(conn, authData?.hive_site_id ?? null);
  } catch (err) {
    console.error(`Watched ports ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

function summarisePort(port, logRows, blockedRow) {
  const checkRows = logRows.filter((row) => Number(row.port) === port);   // newest first
  const latest = checkRows[0];
  const clientMap = new Map();
  checkRows.forEach((row) => {
    let clientList = [];
    try { clientList = JSON.parse(row.clients || '[]'); } catch { /* an old or cut-off row has no devices */ }
    clientList.forEach((client) => {
      const known = clientMap.get(client.ip) || { ip: client.ip, seenInChecks: 0, lastSeenAt: row.checked_at };
      known.seenInChecks += 1;
      clientMap.set(client.ip, known);
    });
  });
  return {
    port,
    checks: checkRows.length,
    failedChecks: checkRows.filter((row) => row.is_open === 0 || row.is_listening === 0).length,
    latest: latest ? { checkedAt: latest.checked_at, isOpen: latest.is_open, detail: latest.detail, responseMs: latest.response_ms, isListening: latest.is_listening, clientCount: latest.client_count } : null,
    clients: [...clientMap.values()].sort((first, second) => second.seenInChecks - first.seenInChecks).slice(0, 10),
    blockedAttempts: Number(blockedRow?.hits || 0), blockedIps: Number(blockedRow?.ips || 0), lastBlockedAt: blockedRow?.last_at || null,
  };
}

// ?serverId= limits it to one server; without it, every server that watches ports.
export async function GET(request) {
  return withTenant(request, 'select', 'view_servers', async (conn, siteId) => {
    const serverId = new URL(request.url).searchParams.get('serverId');
    const [serverRows] = await conn.execute(
      `SELECT record_id, name, watch_ports FROM servers WHERE hive_site_id <=> ? ${serverId ? 'AND record_id = ?' : "AND watch_ports <> ''"} ORDER BY name LIMIT 100`,
      serverId ? [siteId, serverId] : [siteId]);
    const [logRows] = await conn.execute(
      `SELECT server_id, port, checked_at, is_open, response_ms, detail, is_listening, client_count, clients FROM port_watch_logs
       WHERE hive_site_id <=> ? AND checked_at > NOW() - INTERVAL 24 HOUR ORDER BY checked_at DESC LIMIT 20000`, [siteId]);
    const [blockedRows] = await conn.execute(
      `SELECT server_id, port, SUM(hits) AS hits, COUNT(DISTINCT source_ip) AS ips, MAX(last_seen_at) AS last_at FROM port_events
       WHERE hive_site_id <=> ? AND last_seen_at > NOW() - INTERVAL 24 HOUR GROUP BY server_id, port`, [siteId]);

    const data = serverRows.map((server) => ({
      serverId: server.record_id, serverName: server.name, watchPorts: server.watch_ports || '',
      ports: parseWatchPorts(server.watch_ports).map((port) => summarisePort(
        port, logRows.filter((row) => row.server_id === server.record_id),
        blockedRows.find((row) => row.server_id === server.record_id && Number(row.port) === port))),
    }));
    return reply('success', 'ok', 200, { data });
  });
}

// Body: { serverId, ports: "5001, 5002" }. An empty list stops watching.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_servers', async (conn, siteId) => {
    const body = await request.json();
    const portText = String(body.ports ?? '');
    const portList = parseWatchPorts(portText);
    const typedCount = portText.split(',').filter((part) => part.trim()).length;
    if (portList.length !== typedCount) return reply('error', 'Use port numbers from 1 to 65535, separated by commas, without repeats. At most 20.', 400);
    const [result] = await conn.execute('UPDATE servers SET watch_ports = ? WHERE record_id = ? AND hive_site_id <=> ?', [portList.join(',') || null, String(body.serverId ?? ''), siteId]);
    if (!result.affectedRows) return reply('error', 'Server not found.', 404);
    return reply('success', 'Saved. The ports are checked on the next pull.', 200, { watchPorts: portList.join(',') });
  });
}
