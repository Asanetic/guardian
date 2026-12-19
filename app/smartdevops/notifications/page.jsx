'use client';
// Notifications: who gets an email when a server or web app stops answering (and when it is back),
// plus a record of the emails that were sent.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';
import { formatAgo } from '../useServers';

const notificationsEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/notifications`;
const emptyForm = { recordId: '', name: '', email: '', isActive: true };
const outcomeLook = {
  sent: { text: 'Sent', tone: 'is-green' },
  partly_sent: { text: 'Partly sent', tone: 'is-orange' },
  failed: { text: 'Not sent', tone: 'is-red' },
  no_recipients: { text: 'Nobody to send to', tone: 'is-grey' },
};
const kindText = {
  server_down: 'Server not responding', server_recovered: 'Server back',
  server_reminder: 'Server still down', app_down: 'App not working', app_recovered: 'App back', app_reminder: 'App still down', test: 'Test email',
};

export default function NotificationsPage() {
  const [recipientRows, setRecipientRows] = useState([]);
  const [logRows, setLogRows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [notice, setNotice] = useState(null);   // { tone, text }
  const [form, setForm] = useState(null);       // null = pop-up closed
  const [formNotice, setFormNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [confirmingId, setConfirmingId] = useState('');

  const loadAll = useCallback(async () => {
    const result = await mosyGetData({ endpoint: notificationsEndpoint() });
    if (result?.status === 'success') { setRecipientRows(result.data); setLogRows(result.log); }
    else setNotice({ tone: 'red', text: result?.message || 'Could not load the notification list.' });
    setIsLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const saveRecipient = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setFormNotice('');
    const result = await mosyPostData({ url: notificationsEndpoint(), data: form });
    if (result?.status === 'success') { setForm(null); await loadAll(); }
    else setFormNotice(result?.message || 'Could not save. Please try again.');
    setIsSaving(false);
  };

  const switchRecipient = async (recipient) => {
    await mosyPostData({ url: notificationsEndpoint(), data: { recordId: recipient.record_id, name: recipient.name, email: recipient.email, isActive: !Number(recipient.is_active) } });
    loadAll();
  };

  const removeRecipient = async (recordId) => {
    await mosyPostData({ url: notificationsEndpoint(), method: 'DELETE', data: { recordId } });
    setConfirmingId('');
    loadAll();
  };

  const sendTest = async (recordId = '') => {
    setIsSendingTest(true);
    setNotice(null);
    const result = await mosyPostData({ url: notificationsEndpoint(), method: 'PUT', data: { recordId } });
    setNotice({ tone: result?.status === 'success' ? 'green' : 'red', text: result?.message || 'Could not send the test email.' });
    setIsSendingTest(false);
    loadAll();
  };

  const activeCount = recipientRows.filter((recipient) => Number(recipient.is_active)).length;
  return (
    <SdShell crumb="Settings / Notifications" title="Notifications" hasSampleData={false}
      statusText={isLoading ? 'Loading…' : activeCount ? `${activeCount} ${activeCount === 1 ? 'person gets' : 'people get'} emails` : 'Nobody gets emails yet'}
      statusTone={isLoading ? 'white' : activeCount ? 'green' : 'orange'}>
      {notice && <div className={`sd-alert sd-alert-${notice.tone === 'green' ? 'green' : 'red'}`} style={{ marginBottom: 12 }}>{notice.text}</div>}

      <div className="sd-card">
        <div className="sd-head">
          <div>
            <h2>Who gets emails</h2>
            <p className="sd-sub sd-muted" style={{ margin: 0 }}>
              Everyone switched on here is emailed when a server or a web app keeps failing (two checks in a row), then a reminder every 3 hours while it stays down, and once more when it is back.
            </p>
          </div>
          <span>
            <button type="button" className="sd-secondary-btn" disabled={isSendingTest || !activeCount} onClick={() => sendTest()}>{isSendingTest ? 'Sending…' : 'Send a test email'}</button>
            <button type="button" className="sd-primary-btn" style={{ marginLeft: 8 }} onClick={() => { setFormNotice(''); setForm({ ...emptyForm }); }}>+ Add person</button>
          </span>
        </div>
        <table className="sd-table">
          <thead><tr><th>Name</th><th>Email</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {recipientRows.map((recipient) => (
              <tr key={recipient.record_id}>
                <td className="is-strong">{recipient.name || '—'}</td>
                <td>{recipient.email}</td>
                <td><span className={`sd-badge-state ${Number(recipient.is_active) ? 'is-green' : 'is-grey'}`}>{Number(recipient.is_active) ? 'Gets emails' : 'Switched off'}</span></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {confirmingId === recipient.record_id ? (
                    <>
                      <span className="sd-red" style={{ marginRight: 6 }}>Remove this person?</span>
                      <button type="button" className="sd-secondary-btn" onClick={() => removeRecipient(recipient.record_id)}>Yes, remove</button>
                      <button type="button" className="sd-secondary-btn" onClick={() => setConfirmingId('')}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="sd-inline-link" onClick={() => { setFormNotice(''); setForm({ recordId: recipient.record_id, name: recipient.name || '', email: recipient.email, isActive: Boolean(Number(recipient.is_active)) }); }}>Edit</button>
                      <button type="button" className="sd-inline-link" onClick={() => switchRecipient(recipient)}>{Number(recipient.is_active) ? 'Switch off' : 'Switch on'}</button>
                      <button type="button" className="sd-inline-link" onClick={() => setConfirmingId(recipient.record_id)}>Remove</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!isLoading && !recipientRows.length && <tr><td colSpan={4} className="sd-muted">No one yet. Add the people who should be told when something breaks.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="sd-card">
        <h2>Emails sent</h2>
        <table className="sd-table">
          <thead><tr><th>When</th><th>About</th><th>Subject</th><th>Result</th></tr></thead>
          <tbody>
            {logRows.map((logRow) => (
              <tr key={logRow.record_id}>
                <td title={logRow.sent_at}>{formatAgo(logRow.sent_at)}</td>
                <td>{kindText[logRow.kind] || logRow.kind}<div className="sd-muted" style={{ fontSize: 11 }}>{logRow.target_name}</div></td>
                <td>{logRow.subject}</td>
                <td><span className={`sd-badge-state ${outcomeLook[logRow.outcome]?.tone || 'is-grey'}`}>{outcomeLook[logRow.outcome]?.text || logRow.outcome}</span>
                  {logRow.outcome !== 'no_recipients' && <div className="sd-muted" style={{ fontSize: 11 }}>{logRow.sent_count} sent{logRow.failed_count ? `, ${logRow.failed_count} failed` : ''}</div>}</td>
              </tr>
            ))}
            {!isLoading && !logRows.length && <tr><td colSpan={4} className="sd-muted">No emails have been sent yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="sd-modal-backdrop" onClick={() => setForm(null)}>
          <form className="sd-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveRecipient}>
            <h2>{form.recordId ? 'Edit person' : 'Add a person'}</h2>
            <label className="sd-field">Name (optional)
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="For example Night shift" />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Email address
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="off" />
            </label>
            <label className="sd-switch-row">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              <span>Send this person emails</span>
            </label>
            {formNotice && <div className="sd-red" style={{ fontWeight: 600 }}>{formNotice}</div>}
            <div className="sd-modal-actions">
              <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
              <button type="button" className="sd-secondary-btn" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </SdShell>
  );
}
