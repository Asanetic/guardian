'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import SdShell from './SdShell';
import { engineLabels } from './useDatabases';
import { summariseOverview } from './overviewSummary';
import SecurityOverview from './SecurityOverview';
import WatchedPortsOverview from './WatchedPortsOverview';
import AutomaticChecks from './AutomaticChecks';
import { formatAgo } from './useServers';

const refreshMs = 60 * 1000;
const formatCount = (value) => (value === null ? '—' : Number(value).toLocaleString('en-US'));

export default function OverviewView() {
  const [overview, setOverview] = useState(null);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    let isActive = true;
    const loadOverview = async () => {
      const basePath = getApiRoutes().servers.base.split('/api/')[0];
      const result = await mosyGetData({ endpoint: `${basePath}/api/smartdevops/overview` });
      if (!isActive) return;
      if (result?.status === 'success') {
        setOverview(result.data);
        setErrorText('');
      } else {
        setErrorText(result?.message || 'Could not load the overview.');
      }
    };
    loadOverview();
    const refreshTimer = setInterval(loadOverview, refreshMs);
    return () => {
      isActive = false;
      clearInterval(refreshTimer);
    };
  }, []);

  if (!overview) return <SdShell crumb="Monitoring" title="Overview" statusText={errorText || 'Loading…'} statusTone="white" hasSampleData={false} />;

  const { serverRows, appRows, databaseRows, attentionList, serverNameById } = summariseOverview(overview);
  const respondingCount = serverRows.filter((server) => server.statusView.tone === 'green').length;
  const problemCount = serverRows.filter((server) => ['red', 'orange'].includes(server.statusView.tone)).length;
  const activeApps = appRows.filter((app) => !app.isPaused);
  const workingAppCount = activeApps.filter((app) => app.state === 'up').length;
  const differingCount = databaseRows.filter((database) => database.replica_server_id && database.difference).length;
  const headline = attentionList.length
    ? `${attentionList.length} ${attentionList.length === 1 ? 'thing needs' : 'things need'} attention`
    : serverRows.length ? 'All clear' : 'No servers yet';
  const headlineTone = !attentionList.length ? 'green' : attentionList.some((item) => item.tone === 'red') ? 'red' : 'orange';
  const tileList = [
    ['Servers', serverRows.length, 'white'],
    ['Responding', respondingCount, problemCount ? 'orange' : 'green'],
    ...(activeApps.length ? [['Apps working', `${workingAppCount} / ${activeApps.length}`, workingAppCount === activeApps.length ? 'green' : 'red']] : []),
    ['Databases', databaseRows.length, 'white'],
    ['Replicas differing', differingCount, differingCount ? 'orange' : 'green'],
    ['Need attention', attentionList.length, attentionList.length ? headlineTone : 'green'],
  ];

  return (
    <SdShell crumb="Monitoring" title={headline} statusText={errorText} statusTone={errorText ? 'red' : headlineTone} hasSampleData={false}>
      <AutomaticChecks />

      <div className="sd-tiles">
        {tileList.map(([label, value, tone]) => (
          <div className="sd-tile" key={label}><span className="sd-muted">{label}</span><b className={`sd-${tone}`}>{value}</b></div>
        ))}
      </div>

      {attentionList.length > 0 && <h3 className="sd-section">Needs attention</h3>}
      {attentionList.map((item, i) => (
        <div key={i} className={`sd-alert sd-alert-${item.tone}`}>
          <b className="sd-alert-title"><Link href={item.href} className={`sd-${item.tone}`}>{item.title}</Link></b>
          <div className="sd-muted" style={{ fontSize: 12 }}>{item.detail}</div>
        </div>
      ))}

      <h3 className="sd-section">Servers</h3>
      <section className="sd-card">
        <table className="sd-table">
          <thead><tr><th>Server</th><th>Role</th><th>State</th><th>CPU</th><th>RAM</th><th>Lowest free disk</th><th>Last data</th></tr></thead>
          <tbody>
            {serverRows.map((server) => (
              <tr key={server.record_id}>
                <td><Link href={server.href}>{server.name}</Link></td>
                <td>{server.role}</td>
                <td className={`is-strong sd-${server.statusView.tone}`}>{server.statusView.text}</td>
                <td>{server.metric ? `${Math.round(server.metric.cpu_percent)}%` : '—'}</td>
                <td>{server.metric ? `${Math.round(server.metric.ram_percent)}%` : '—'}</td>
                <td>{server.fullestDisk ? `${server.fullestDisk.percent}% (${server.fullestDisk.mountPoint})` : '—'}</td>
                <td>{server.last_seen_at?.slice(0, 16) || '—'}</td>
              </tr>
            ))}
            {!serverRows.length && <tr><td colSpan="7"><Link href="/smartdevops/servers/new">Add your first server</Link></td></tr>}
          </tbody>
        </table>
      </section>

      <h3 className="sd-section">Web apps <Link href="/smartdevops/app-checks" className="sd-inline" style={{ fontSize: 12, fontWeight: 600, marginLeft: 8 }}>Manage app checks</Link></h3>
      <section className="sd-card">
        <table className="sd-table">
          <thead><tr><th>App</th><th>Status</th><th>Last answer</th><th>Checked</th></tr></thead>
          <tbody>
            {appRows.map((app) => {
              const look = { up: ['Working', 'sd-green'], warn: ['Check the address', 'sd-orange'], down: ['Not working', 'sd-red'] }[app.state];
              return (
                <tr key={app.record_id}>
                  <td><Link href="/smartdevops/app-checks">{app.name}</Link></td>
                  <td className={`is-strong ${app.isPaused || !look ? 'sd-muted' : look[1]}`}>{app.isPaused ? 'Paused' : look ? look[0] : 'Not checked yet'}</td>
                  <td>{app.last_detail || '—'}{app.last_response_ms != null && <span className="sd-muted"> · {app.last_response_ms} ms</span>}</td>
                  <td>{app.last_checked_at ? formatAgo(app.last_checked_at) : '—'}</td>
                </tr>
              );
            })}
            {!appRows.length && <tr><td colSpan="4"><Link href="/smartdevops/app-checks">Add your first web app to watch</Link></td></tr>}
          </tbody>
        </table>
      </section>

      <h3 className="sd-section">Databases</h3>
      <section className="sd-card">
        <table className="sd-table">
          <thead><tr><th>Database</th><th>Engine</th><th>Primary server</th><th>Primary rows</th><th>Replica rows</th><th>Difference</th></tr></thead>
          <tbody>
            {databaseRows.map((database) => (
              <tr key={database.record_id}>
                <td><Link href={database.href}>{database.alias || database.db_name}</Link></td>
                <td>{engineLabels[database.engine]}</td>
                <td>{database.primaryName || '—'}</td>
                <td>{formatCount(database.total_rows)}</td>
                <td>{database.replica_server_id ? formatCount(database.replica_total_rows) : 'No replica'}</td>
                <td className={`is-strong ${database.difference ? 'sd-orange' : 'sd-green'}`}>
                  {database.difference === null ? '—' : database.difference === 0 ? 'In sync' : formatCount(database.difference)}
                </td>
              </tr>
            ))}
            {!databaseRows.length && <tr><td colSpan="6"><Link href="/smartdevops/databases/new">Add your first database</Link></td></tr>}
          </tbody>
        </table>
      </section>

      <WatchedPortsOverview />
      <SecurityOverview overview={overview} serverNameById={serverNameById} />
    </SdShell>
  );
}
