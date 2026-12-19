'use client';
import Link from 'next/link';
import { serverHref } from './serverLinks';

const riskyPort = /^(22|3306|5432|OpenSSH)\b/;
// A port scan lists hundreds of ports: show the first few.
const summarisePorts = (portText) => {
  const portList = String(portText || '').split(',');
  return portList.length > 6 ? `${portList.slice(0, 6).join(', ')} +${portList.length - 6} more` : portList.join(', ');
};
const shortTime = (dateText) => String(dateText || '').slice(0, 16).replace('T', ' ');

// One firewall row per server, from the UFW checks the agent reports.
function buildFirewallRows(firewallChecks, serverNameById) {
  const serverIds = [...new Set(firewallChecks.map((check) => check.server_id))];
  return serverIds.map((serverId) => {
    const checkByKey = Object.fromEntries(firewallChecks.filter((check) => check.server_id === serverId).map((check) => [check.check_key, check]));
    const ruleList = String(checkByKey.ufw_rules?.detail || '').split('\n').filter(Boolean).map((line) => line.split('|'));
    const openToAnyone = ruleList.filter(([, openTo = '']) => openTo.startsWith('Anywhere')).map(([port]) => port);
    return {
      serverId, name: serverNameById[serverId] || '—',
      status: checkByKey.ufw_status?.value || '—', incoming: checkByKey.ufw_incoming?.value || '—',
      ruleCount: ruleList.length, openToAnyone,
    };
  });
}

export default function SecurityOverview({ overview, serverNameById }) {
  const attempts = overview.loginAttempts;
  const acceptedCount = attempts.filter((attempt) => attempt.result === 'success').length;
  const firewallRows = buildFirewallRows(overview.firewallChecks, serverNameById);
  const serverLink = (serverId) => <Link href={serverHref(serverId)}>{serverNameById[serverId] || '—'}</Link>;

  return (
    <>
      <h3 className="sd-section">Firewall (UFW)</h3>
      <section className="sd-card">
        <table className="sd-table">
          <thead><tr><th>Server</th><th>Firewall</th><th>Incoming traffic</th><th>Rules</th><th>Open to anyone</th></tr></thead>
          <tbody>
            {firewallRows.map((row) => (
              <tr key={row.serverId}>
                <td>{serverLink(row.serverId)}</td>
                <td className={`is-strong sd-${row.status === 'Active' ? 'green' : 'red'}`}>{row.status}</td>
                <td className={`is-strong sd-${row.incoming === 'Blocked' ? 'green' : 'red'}`}>{row.incoming === 'Blocked' ? 'Blocked by default' : row.incoming}</td>
                <td>{row.ruleCount}</td>
                <td className={row.openToAnyone.some((port) => riskyPort.test(port)) ? 'sd-red' : ''}>{row.openToAnyone.join(', ') || 'None'}</td>
              </tr>
            ))}
            {!firewallRows.length && <tr><td colSpan="5" className="sd-muted">No firewall data yet. It appears after a server's first check.</td></tr>}
          </tbody>
        </table>
      </section>

      <h3 className="sd-section">Sign-ins in the last 24 hours <Link href="/smartdevops/whitelist" className="sd-inline" style={{ fontSize: 12, fontWeight: 600, marginLeft: 8 }}>Manage allowed IPs</Link></h3>
      <section className="sd-card">
        <p className="sd-sub sd-muted">{acceptedCount} accepted · {attempts.length - acceptedCount} rejected (wrong password or unknown user)</p>
        <table className="sd-table">
          <thead><tr><th>When</th><th>Server</th><th>User</th><th>From IP address</th><th>How</th><th>Result</th><th>On allowed list</th></tr></thead>
          <tbody>
            {attempts.map((attempt) => (
              <tr key={attempt.record_id}>
                <td>{shortTime(attempt.happened_at)}</td>
                <td>{serverLink(attempt.server_id)}</td>
                <td>{attempt.username}</td>
                <td>{attempt.ip_address}</td>
                <td>{attempt.method}</td>
                <td className={`is-strong sd-${attempt.result === 'success' ? 'green' : 'red'}`}>{attempt.result === 'success' ? 'Accepted' : 'Rejected'}</td>
                <td className={overview.hasWhitelist && !attempt.is_whitelisted ? 'sd-red' : ''}>{!overview.hasWhitelist ? '—' : attempt.is_whitelisted ? 'Yes' : 'No'}</td>
              </tr>
            ))}
            {!attempts.length && <tr><td colSpan="7" className="sd-muted">No sign-ins recorded.</td></tr>}
          </tbody>
        </table>
      </section>

      <h3 className="sd-section">Blocked by the firewall in the last 24 hours</h3>
      <section className="sd-card">
        <table className="sd-table">
          <thead><tr><th>From IP address</th><th>Server</th><th>Ports tried</th><th>Attempts</th><th>Last attempt</th></tr></thead>
          <tbody>
            {overview.blockedIps.map((blocked) => (
              <tr key={`${blocked.server_id}-${blocked.source_ip}`}>
                <td>{blocked.source_ip}</td>
                <td>{serverLink(blocked.server_id)}</td>
                <td>{summarisePorts(blocked.ports)}</td>
                <td>{Number(blocked.tries).toLocaleString('en-US')}</td>
                <td>{shortTime(blocked.last_seen_at)}</td>
              </tr>
            ))}
            {!overview.blockedIps.length && <tr><td colSpan="5" className="sd-muted">Nothing was blocked.</td></tr>}
          </tbody>
        </table>
      </section>
    </>
  );
}
