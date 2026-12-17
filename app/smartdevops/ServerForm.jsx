'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { serverHref } from './serverLinks';
import { serversChangedEvent } from './useServers';
import { mosyGetData, mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';

const emptyServerForm = {
  name: '', ip_address: '', app_url: '', role: 'Web',
  provider: '', plan_name: '', cpu_cores: '', ram_gb: '', storage_gb: '', storage_type: 'SSD',
};
const roleOptions = ['Main', 'Standby', 'Web', 'Database', 'Staging', 'Other'];
const storageTypeOptions = ['SSD', 'NVMe', 'HDD'];
const ipv4Pattern = /^((25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(25[0-5]|2[0-4]\d|1?\d?\d)$/;
const ipv6Pattern = /^[0-9a-f]*:[0-9a-f:]+$/i;

const toFormValues = (serverRow) => Object.fromEntries(
  Object.keys(emptyServerForm).map((fieldName) => [fieldName, serverRow[fieldName] ?? '']));

const noPullSettings = { pullUrl: '', hasKey: false };

// The shared insert returns the row number (primkey), so look the new server's record_id up.
async function findRecordId(primkey) {
  const result = await mosyGetData({ endpoint: getApiRoutes().servers.base, params: { pageSize: 100 } });
  return result?.data?.find((serverRow) => String(serverRow.primkey) === String(primkey))?.record_id;
}

// Without existingServer it creates a server; with it, it edits that server.
export default function ServerForm({ existingServer, pullSettings = noPullSettings, onSaved, onCancel }) {
  const isEditing = Boolean(existingServer);
  const [serverForm, setServerForm] = useState(() => (isEditing ? toFormValues(existingServer) : emptyServerForm));
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  // null = not touched, so settings that load late are never mistaken for "cleared".
  const [typedPullUrl, setTypedPullUrl] = useState(null);
  const [viewKey, setViewKey] = useState('');
  const [createdId, setCreatedId] = useState('');   // set once saved, so a retry cannot create a duplicate
  const router = useRouter();
  const pullUrl = typedPullUrl ?? pullSettings.pullUrl;

  const updateField = (e) => setServerForm({ ...serverForm, [e.target.name]: e.target.value });

  // Saves the Guardian URL and key, only when they changed. Returns '' or what went wrong.
  const saveConnection = async (serverId) => {
    if (pullUrl.trim() === pullSettings.pullUrl && !viewKey.trim()) return '';
    const basePath = getApiRoutes().servers.base.split('/api/')[0];
    const result = await mosyPostData({ url: `${basePath}/api/smartdevops/servers/pull-settings`, data: { serverId, pullUrl, viewKey } });
    return result?.status === 'success' ? '' : result?.message || 'The connection could not be saved.';
  };

  const saveServer = async (e) => {
    e.preventDefault();
    const ipAddress = serverForm.ip_address.trim();
    if (ipAddress && !ipv4Pattern.test(ipAddress) && !ipv6Pattern.test(ipAddress)) {
      setNotice({ tone: 'red', text: 'Enter a valid IP address.' });
      return;
    }
    setIsSaving(true);
    setNotice(null);
    // Create: empty values are left out. Edit: they are sent as null so a field can be cleared.
    // Status is set automatically and never changed by an edit.
    const formValues = { ...serverForm, ip_address: ipAddress };
    const payload = isEditing
      ? {
          ...Object.fromEntries(Object.entries(formValues).map(([fieldName, value]) => [fieldName, value === '' ? null : value])),
          ip_address: ipAddress,   // this column does not accept null
          servers_dataNode: btoa(String(existingServer.primkey)),
        }
      : { ...Object.fromEntries(Object.entries({ ...formValues, status: 'pending' }).filter(([, value]) => value !== '')), ip_address: ipAddress };
    try {
      const result = await mosyPostData({ url: getApiRoutes().servers.base, data: payload, method: isEditing ? 'PUT' : 'POST' });
      if (result?.status === 'success') {
        const serverId = isEditing ? existingServer.record_id : await findRecordId(result.servers_dataNode);
        const connectionError = serverId ? await saveConnection(serverId) : 'Open it from the menu and add the connection there.';
        window.dispatchEvent(new Event(serversChangedEvent));
        if (!isEditing) setCreatedId(serverId || 'unknown');
        if (connectionError) {
          setNotice({ tone: 'orange', text: `${serverForm.name} saved. ${connectionError}`, serverId: isEditing ? '' : serverId });
        } else if (isEditing) {
          onSaved?.();
        } else {
          router.push(serverHref(serverId));
        }
      } else {
        setNotice({ tone: 'red', text: result?.message || 'Could not save the server.' });
      }
    } catch {
      setNotice({ tone: 'red', text: 'Could not reach the server. Try again.' });
    } finally {
      setIsSaving(false);
    }
  };

  const renderInput = (fieldName, label, inputProps = {}) => (
    <label className="sd-field">
      <span>{label}{inputProps.required ? ' *' : ''}</span>
      <input name={fieldName} value={serverForm[fieldName]} onChange={updateField} {...inputProps} />
    </label>
  );
  const renderSelect = (fieldName, label, optionList) => (
    <label className="sd-field">
      <span>{label}</span>
      <select name={fieldName} value={serverForm[fieldName]} onChange={updateField}>
        {[...new Set([...optionList, serverForm[fieldName]])].map((option) => <option key={option} value={option}>{option || '—'}</option>)}
      </select>
    </label>
  );

  return (
    <form onSubmit={saveServer}>
      <section className="sd-card">
        <h2>Connect to server</h2>
        <p className="sd-sub sd-muted">All that is needed. Saving pulls once to test the connection.</p>
        <div className="sd-form-grid">
          {renderInput('name', 'Server name', { required: true, maxLength: 100 })}
          <label className="sd-field">
            <span>Guardian URL{isEditing ? '' : ' *'}</span>
            <input type="url" required={!isEditing} value={pullUrl} onChange={(e) => setTypedPullUrl(e.target.value)} placeholder="https://example.com/guardian" maxLength={255} />
          </label>
          <label className="sd-field">
            <span>View key{pullSettings.hasKey ? ' (saved)' : isEditing ? '' : ' *'}</span>
            <input type="password" required={!isEditing} value={viewKey} onChange={(e) => setViewKey(e.target.value)} maxLength={100} autoComplete="new-password"
              placeholder={pullSettings.hasKey ? '•••••••• leave empty to keep' : ''} />
          </label>
        </div>
      </section>
      <section className="sd-card">
        <h2>Server details (optional)</h2>
        <div className="sd-form-grid">
          {renderInput('ip_address', 'IP address', { placeholder: '192.0.2.10' })}
          {renderSelect('role', 'Role', roleOptions)}
          {renderInput('app_url', 'Domain', { placeholder: 'app.example.com', maxLength: 190 })}
        </div>
      </section>
      <section className="sd-card">
        <h2>Specs (optional)</h2>
        <div className="sd-form-grid">
          {renderInput('provider', 'Provider', { placeholder: 'Hetzner, Contabo, AWS…', maxLength: 80 })}
          {renderInput('plan_name', 'Plan', { maxLength: 80 })}
          {renderInput('cpu_cores', 'CPU cores', { type: 'number', min: 1, max: 1024, step: 1 })}
          {renderInput('ram_gb', 'RAM (GB)', { type: 'number', min: 0.5, step: 0.5 })}
          {renderInput('storage_gb', 'Storage (GB)', { type: 'number', min: 1, step: 1 })}
          {renderSelect('storage_type', 'Storage type', storageTypeOptions)}
        </div>
      </section>
      {notice && (
        <p className={`sd-status sd-${notice.tone}`}>
          {notice.text}{' '}
          {notice.serverId && <Link className="sd-inline" href={serverHref(notice.serverId)}>Open server →</Link>}
        </p>
      )}
      <button type="submit" className="sd-primary-btn" disabled={isSaving || Boolean(createdId)}>{isSaving ? 'Saving…' : isEditing ? 'Save changes' : 'Save server'}</button>
      {onCancel && <button type="button" className="sd-secondary-btn" onClick={onCancel}>Cancel</button>}
    </form>
  );
}
