'use client';
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';

const subscriptionsEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/subscriptions`;
const emptyForm = { recordId: '', provider: '', service: '', plan_name: '', description: '' };

function SubscriptionForm({ initialValues, onSaved, onCancel }) {
  const [formValues, setFormValues] = useState(initialValues);
  const [errorText, setErrorText] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const setValue = (fieldName) => (e) => setFormValues({ ...formValues, [fieldName]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorText('');
    const result = await mosyPostData({ url: subscriptionsEndpoint(), data: formValues });
    setIsSaving(false);
    if (result?.status === 'success') onSaved();
    else setErrorText(result?.message || 'Could not save.');
  };

  return (
    <form className="sd-card" onSubmit={save}>
      <h2>{formValues.recordId ? 'Edit subscription' : 'Add subscription'}</h2>
      <div className="sd-form-grid">
        <label className="sd-field">Provider<input value={formValues.provider} onChange={setValue('provider')} placeholder="Google, Contabo, Cloudflare…" maxLength={100} required /></label>
        <label className="sd-field">Service<input value={formValues.service} onChange={setValue('service')} placeholder="Maps API, VPS, DNS…" maxLength={100} required /></label>
        <label className="sd-field">Plan<input value={formValues.plan_name} onChange={setValue('plan_name')} placeholder="Pay as you go, Pro…" maxLength={100} /></label>
      </div>
      <label className="sd-field" style={{ marginTop: 12 }}>What it does
        <textarea className="sd-textarea" rows={3} value={formValues.description} onChange={setValue('description')} maxLength={2000} />
      </label>
      {errorText && <div className="sd-status sd-red" role="alert">{errorText}</div>}
      <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
      <button type="button" className="sd-secondary-btn" onClick={onCancel}>Cancel</button>
    </form>
  );
}

export default function SubscriptionsPage() {
  const [subscriptionRows, setSubscriptionRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [editingForm, setEditingForm] = useState(null);
  const [confirmingId, setConfirmingId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadSubscriptions = useCallback(async () => {
    const result = await mosyGetData({ endpoint: subscriptionsEndpoint() });
    if (result?.status === 'success') setSubscriptionRows(result.data);
    else setLoadError(result?.message || 'Could not load subscriptions.');
    setIsLoading(false);
  }, []);

  useEffect(() => { loadSubscriptions(); }, [loadSubscriptions]);

  const deleteSubscription = async (recordId) => {
    const result = await mosyPostData({ url: subscriptionsEndpoint(), method: 'DELETE', data: { recordId } });
    if (result?.status !== 'success') setLoadError(result?.message || 'Could not delete.');
    setConfirmingId('');
    loadSubscriptions();
  };

  const needle = searchText.trim().toLowerCase();
  const visibleRows = subscriptionRows.filter((row) => [row.provider, row.service, row.plan_name, row.description].join(' ').toLowerCase().includes(needle));

  return (
    <SdShell crumb="Workspace / Subscriptions" title="Subscriptions" hasSampleData={false}
      statusText={loadError || (isLoading ? 'Loading…' : `${subscriptionRows.length} subscription${subscriptionRows.length === 1 ? '' : 's'}`)}
      statusTone={loadError ? 'red' : 'white'}>
      {editingForm ? (
        <SubscriptionForm key={editingForm.recordId} initialValues={editingForm} onCancel={() => setEditingForm(null)}
          onSaved={() => { setEditingForm(null); loadSubscriptions(); }} />
      ) : (
        <div className="sd-head" style={{ marginBottom: 14 }}>
          <label className="sd-field">Search
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Provider, service or plan" />
          </label>
          <button type="button" className="sd-primary-btn" onClick={() => setEditingForm(emptyForm)}>+ Add subscription</button>
        </div>
      )}

      <div className="sd-cards">
        {visibleRows.map((row) => (
          <article key={row.record_id} className="sd-card sd-sub-card">
            <span className="sd-sub-provider">{row.provider}</span>
            <h2>{row.service}</h2>
            {row.plan_name && <span className="sd-badge">{row.plan_name}</span>}
            <p className="sd-sub-text">{row.description || 'No description.'}</p>
            <div className="sd-sub-actions">
              <button type="button" className="sd-secondary-btn" onClick={() => setEditingForm({ recordId: row.record_id, provider: row.provider, service: row.service, plan_name: row.plan_name || '', description: row.description || '' })}>Edit</button>
              {confirmingId === row.record_id ? (
                <>
                  <button type="button" className="sd-primary-btn sd-danger-btn" onClick={() => deleteSubscription(row.record_id)}>Confirm delete</button>
                  <button type="button" className="sd-secondary-btn" onClick={() => setConfirmingId('')}>Keep</button>
                </>
              ) : <button type="button" className="sd-secondary-btn sd-red" onClick={() => setConfirmingId(row.record_id)}>Delete</button>}
            </div>
          </article>
        ))}
      </div>
      {!isLoading && visibleRows.length === 0 && <div className="sd-card">{subscriptionRows.length ? 'Nothing matches your search.' : 'No subscriptions yet. Add the first one.'}</div>}
    </SdShell>
  );
}
