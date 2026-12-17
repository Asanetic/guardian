// Checks of the ports a user chose to watch: one row per port per pull.
// Two views are saved together: whether the port answers from outside (tested here), and what the server itself reports
// (is something listening, which devices are connected).
import { randomBytes } from 'crypto';
import { pickProbeHost, probePort } from '../servers/portProbe';

export const parseWatchPorts = (portText) => [...new Set(String(portText || '').split(',').map((part) => Number(part.trim())))]
  .filter((port) => Number.isInteger(port) && port > 0 && port <= 65535).slice(0, 20);

// Never throws: a failing port check must not fail the pull.
export async function savePortWatch(conn, serverRow, agentPortList) {
  try {
    const watchedPorts = parseWatchPorts(serverRow.watch_ports);
    if (!watchedPorts.length) return;
    const host = pickProbeHost(serverRow);
    const agentByPort = new Map((Array.isArray(agentPortList) ? agentPortList : []).map((agentPort) => [Number(agentPort.port), agentPort]));

    const probes = await Promise.all(watchedPorts.map(async (port) => (host ? probePort(host, port) : { error: 'No IP address or domain on the server.' })));
    for (let i = 0; i < watchedPorts.length; i++) {
      const agentPort = agentByPort.get(watchedPorts[i]);
      const probe = probes[i];
      const clientList = (agentPort?.clients || []).slice(0, 10).map((client) => ({ ip: String(client.ip).slice(0, 45), connections: Number(client.connections) || 1 }));
      await conn.execute(
        `INSERT INTO port_watch_logs (record_id, server_id, hive_site_id, hive_site_name, port, checked_at, is_open, response_ms, detail, is_listening, client_count, clients)
         VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?)`,
        [randomBytes(8).toString('hex'), serverRow.record_id, serverRow.hive_site_id || '', serverRow.hive_site_name || '', watchedPorts[i],
          probe.error ? null : probe.isOpen ? 1 : 0, probe.error ? null : probe.responseMs, String(probe.error || probe.text).slice(0, 120),
          agentPort ? (agentPort.is_listening ? 1 : 0) : null, agentPort ? clientList.reduce((sum, client) => sum + client.connections, 0) : null,
          agentPort ? JSON.stringify(clientList) : null]);
    }
  } catch (err) {
    console.error('Port watch failed:', err.message);
  }
}
