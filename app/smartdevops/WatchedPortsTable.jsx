'use client';
import Link from 'next/link';
import { formatAgo } from './useServers';
import { serverHref } from './serverLinks';

// What the latest check of a port says, with the colour to show it in.
function describeNow(latest) {
  if (!latest) return { tone: 'white', text: 'Not checked yet' };
  if (latest.isOpen === null) return { tone: 'orange', text: latest.detail || 'Could not be tested' };
  if (latest.isOpen === 0) return { tone: 'red', text: latest.detail.split('.')[0] };
  if (latest.isListening === 0) return { tone: 'red', text: 'Open, but nothing is listening on the server' };
  return { tone: 'green', text: `Open · ${latest.responseMs} ms` };
}

// rows: [{ serverId, serverName, stat }]. showServer adds a server column (dashboard).
export default function WatchedPortsTable({ rows, showServer = false }) {
  return (
    <table className="sd-table">
      <thead>
        <tr>{showServer && <th>Server</th>}<th>Port</th><th>Now</th><th>Devices connected now</th><th>Failed checks (24 h)</th><th>Blocked by firewall (24 h)</th><th>Devices seen (24 h)</th></tr>
      </thead>
      <tbody>
        {rows.map(({ serverId, serverName, stat }) => {
          const now = describeNow(stat.latest);
          return (
            <tr key={`${serverId}-${stat.port}`}>
              {showServer && <td><Link href={serverHref(serverId)}>{serverName}</Link></td>}
              <td className="is-strong">{stat.port}</td>
              <td className={`is-strong sd-${now.tone}`}>{now.text}{stat.latest && <span className="sd-muted"> · {formatAgo(stat.latest.checkedAt)}</span>}</td>
              <td>{stat.latest?.clientCount ?? '—'}</td>
              <td className={stat.failedChecks ? 'sd-red' : ''}>{stat.failedChecks} of {stat.checks}</td>
              <td>{stat.blockedAttempts ? `${stat.blockedAttempts.toLocaleString('en-US')} from ${stat.blockedIps} address${stat.blockedIps === 1 ? '' : 'es'}` : 'None'}</td>
              <td>
                {stat.clients.length ? (
                  <details>
                    <summary>{stat.clients.length} device{stat.clients.length === 1 ? '' : 's'}</summary>
                    {stat.clients.map((client) => <div key={client.ip} className="sd-muted">{client.ip} · connected in {client.seenInChecks} of {stat.checks} checks</div>)}
                  </details>
                ) : '—'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
