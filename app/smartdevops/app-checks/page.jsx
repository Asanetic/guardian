'use client';
// App checks: web addresses (for example https://app.example.com/health) that Guardian opens on a schedule to make sure
// the app is alive. If an app answers with an error such as 503, or does not answer, the people on the notification list get an email.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';
import { formatAgo } from '../useServers';

const appChecksEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/app-checks`;
const emptyForm = { recordId: '', name: '', url: '', checkIntervalMinutes: '', isEnabled: true };
const stateLook = {
  up: { text: 'Working', tone: 'is-green' },
  warn: { text: 'Check the address', tone: 'is-orange' },
  down: { text: 'Not working', tone: 'is-red' },
};
const describeMinutes = (minutes) => (minutes === 60 ? 'hour' : minutes === 1 ? 'minute' : `${minutes} minutes`);

export default function AppChecksPage() {
  const [listing, setListing] = useState(null);
  const [errorText, setErrorText] = useState('');
  const [form, setForm] = useState(null);   // null = pop-up closed
  const [formNotice, setFormNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [checkingId, setCheckingId] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const [historyApp, setHistoryApp] = useState(null);   // { name, rows, addresses }

  const loadApps = useCallback(async () => {
    const result = await mosyGetData({ endpoint: appChecksEndpoint() });
    if (result?.status === 'success') { setListing(result); setErrorText(''); }
    else setErrorText(result?.message || 'Could not load the apps.');
  }, []);

  useEffect(() => { loadApps(); }, [loadApps]);

  const openEdit = (appRow) => {
    setFormNotice('');
    setForm({ recordId: appRow.record_id, name: appRow.name, url: appRow.url, checkIntervalMinutes: appRow.check_interval_minutes ?? '', isEnabled: Boolean(Number(appRow.is_enabled)) });
  };

  const saveApp = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setFormNotice('');
    const result = await mosyPostData({ url: appChecksEndpoint(), data: form });
    if (result?.status === 'success') { setForm(null); await loadApps(); }
    else setFormNotice(result?.message || 'Could not save. Please try again.');
    setIsSaving(false);
  };

  const checkNow = async (appRow) => {
    setCheckingId(appRow.record_id);
    const result = await mosyPostData({ url: appChecksEndpoint(), method: 'PUT', data: { recordId: appRow.record_id } });
    if (result?.status !== 'success') setErrorText(result?.message || 'Could not check the app.');
    setCheckingId('');
    loadApps();
  };

  const removeApp = async (recordId) => {
    const result = await mosyPostData({ url: appChecksEndpoint(), method: 'DELETE', data: { recordId } });
    if (result?.status !== 'success') setErrorText(result?.message || 'Could not remove the app.');
    setConfirmingId('');
    loadApps();
  };

  const showHistory = async (appRow) => {
    const result = await mosyGetData({ endpoint: appChecksEndpoint(), params: { appId: appRow.record_id } });
    if (result?.status === 'success') setHistoryApp({ name: appRow.name, rows: result.data, addresses: result.addresses || [] });
  };

  const appRows = listing?.data || [];
  const notWorkingCount = appRows.filter((appRow) => appRow.state === 'down').length;
  const isAutomaticOff = listing && !listing.automaticChecks.isEnabled;

  return (
    <SdShell crumb="Monitoring / App checks" title="App checks" hasSampleData={false}
      statusText={errorText || (!listing ? 'Loading…' : notWorkingCount ? `${notWorkingCount} app${notWorkingCount === 1 ? '' : 's'} not working` : appRows.length ? 'All apps are working' : 'No apps added yet')}
      statusTone={errorText || notWorkingCount ? 'red' : appRows.length ? 'green' : 'white'}>
      <div className="sd-card">
        <div className="sd-head">
          <p className="sd-sub sd-muted" style={{ margin: 0, maxWidth: 640 }}>
            Guardian opens each address on a schedule. If an app answers with an error such as 503, or does not answer, the people on the{' '}
            <Link href="/smartdevops/notifications" className="sd-inline">notification list</Link> get an email, and another when it is back.
          </p>
          <button type="button" className="sd-primary-btn" onClick={() => { setFormNotice(''); setForm({ ...emptyForm }); }}>+ Add app</button>
        </div>
        {isAutomaticOff && <div className="sd-alert sd-alert-orange" style={{ marginTop: 10 }}>Automatic checks are switched off, so apps are only checked when you click Check now. Switch them on in <Link href="/smartdevops/main" className="sd-inline">Overview → Automatic checks</Link>.</div>}

        <table className="sd-table">
          <thead><tr><th>App</th><th>Status</th><th>Last answer</th><th>Checked</th><th>Every</th><th></th></tr></thead>
          <tbody>
            {appRows.map((appRow) => {
              const look = stateLook[appRow.state];
              return (
                <tr key={appRow.record_id}>
                  <td className="is-strong">{appRow.name}<div className="sd-muted" style={{ fontSize: 11, fontWeight: 400, wordBreak: 'break-all' }}>{appRow.url}</div></td>
                  <td>
                    {!Number(appRow.is_enabled) ? <span className="sd-badge-state is-grey">Paused</span>
                      : look ? <span className={`sd-badge-state ${look.tone}`}>{look.text}</span> : <span className="sd-badge-state is-grey">Not checked yet</span>}
                    {Number(appRow.is_alerting) === 1 && <div className="sd-red" style={{ fontSize: 11 }}>Email sent</div>}
                  </td>
                  <td style={{ maxWidth: 280 }}>{appRow.last_detail || '—'}<div className="sd-muted" style={{ fontSize: 11 }}>{appRow.last_response_ms != null ? `${appRow.last_response_ms} ms` : ''}</div></td>
                  <td>{appRow.last_checked_at ? formatAgo(appRow.last_checked_at) : '—'}</td>
                  <td>{appRow.check_interval_minutes ? describeMinutes(appRow.check_interval_minutes) : listing.automaticChecks.intervalMinutes ? `${describeMinutes(listing.automaticChecks.intervalMinutes)} (default)` : 'default'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {confirmingId === appRow.record_id ? (
                      <>
                        <span className="sd-red" style={{ marginRight: 6 }}>Remove this app?</span>
                        <button type="button" className="sd-secondary-btn" onClick={() => removeApp(appRow.record_id)}>Yes, remove</button>
                        <button type="button" className="sd-secondary-btn" onClick={() => setConfirmingId('')}>Keep</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="sd-inline-link" disabled={checkingId === appRow.record_id} onClick={() => checkNow(appRow)}>{checkingId === appRow.record_id ? 'Checking…' : 'Check now'}</button>
                        <button type="button" className="sd-inline-link" onClick={() => showHistory(appRow)}>History</button>
                        <button type="button" className="sd-inline-link" onClick={() => openEdit(appRow)}>Edit</button>
                        <button type="button" className="sd-inline-link" onClick={() => setConfirmingId(appRow.record_id)}>Remove</button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {listing && !appRows.length && <tr><td colSpan={6} className="sd-muted">No apps yet. Click “+ Add app” and paste the address of an app or its health page.</td></tr>}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="sd-modal-backdrop" onClick={() => setForm(null)}>
          <form className="sd-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveApp}>
            <h2>{form.recordId ? 'Edit app' : 'Add an app'}</h2>
            <label className="sd-field">Name
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="For example Customer portal" required />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Address to open
              <input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://app.example.com/health" required autoComplete="off" />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Check every
              <select value={form.checkIntervalMinutes} onChange={(e) => setForm({ ...form, checkIntervalMinutes: e.target.value })}>
                <option value="">Same as automatic checks</option>
                {(listing?.allowedIntervalMinutes || []).map((minutes) => <option key={minutes} value={minutes}>{describeMinutes(minutes)}</option>)}
              </select>
            </label>
            <label className="sd-switch-row">
              <input type="checkbox" checked={form.isEnabled} onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })} />
              <span>Check this app (untick to pause)</span>
            </label>
            {formNotice && <div className="sd-red" style={{ fontWeight: 600 }}>{formNotice}</div>}
            <div className="sd-modal-actions">
              <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
              <button type="button" className="sd-secondary-btn" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {historyApp && (
        <div className="sd-modal-backdrop" onClick={() => setHistoryApp(null)}>
          <div className="sd-modal" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <h2>History: {historyApp.name}</h2>
            <h3>Server addresses seen</h3>
            <p className="sd-muted">The addresses this domain pointed to when checked. More than one means the traffic is shared between servers (load balancing).</p>
            <table className="sd-table">
              <thead><tr><th>Address</th><th>Times seen</th><th>First seen</th><th>Last seen</th></tr></thead>
              <tbody>
                {historyApp.addresses.map((seen) => (
                  <tr key={seen.ip_address}><td>{seen.ip_address}</td><td>{seen.times_seen}</td><td>{String(seen.first_seen_at).replace('T', ' ').slice(0, 16)}</td><td>{String(seen.last_seen_at).replace('T', ' ').slice(0, 16)}</td></tr>
                ))}
                {!historyApp.addresses.length && <tr><td colSpan={4} className="sd-muted">No addresses recorded yet. They appear after the next check.</td></tr>}
              </tbody>
            </table>
            <h3>Checks</h3>
            <table className="sd-table">
              <thead><tr><th>When</th><th>Result</th><th>What happened</th></tr></thead>
              <tbody>
                {historyApp.rows.map((row) => (
                  <tr key={row.attempted_at + row.detail}>
                    <td>{row.attempted_at?.slice(0, 16)}</td>
                    <td><span className={`sd-badge-state ${stateLook[row.outcome]?.tone || 'is-grey'}`}>{stateLook[row.outcome]?.text || row.outcome}</span></td>
                    <td>{row.check_count > 1 ? `${row.check_count} checks this hour, slowest ${row.slowest_ms} ms` : row.detail}{row.duration_ms != null && <span className="sd-muted"> · {row.duration_ms} ms</span>}</td>
                  </tr>
                ))}
                {!historyApp.rows.length && <tr><td colSpan={3} className="sd-muted">No checks yet.</td></tr>}
              </tbody>
            </table>
            <div className="sd-modal-actions"><button type="button" className="sd-secondary-btn" style={{ marginLeft: 0 }} onClick={() => setHistoryApp(null)}>Close</button></div>
          </div>
        </div>
      )}
    </SdShell>
  );
}
