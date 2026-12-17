'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import { useServers } from './useServers';
import { databasesChangedEvent, databasesEndpoint, engineLabels } from './useDatabases';
import { databaseHref } from './serverLinks';

const defaultPorts = { mysql: 3306, postgres: 5432 };
const adminToolNames = { mysql: 'phpMyAdmin URL', postgres: 'pgAdmin URL' };
const emptyDatabaseForm = {
  alias: '', db_name: '', engine: 'mysql', server_id: '', replica_server_id: '', db_host: '', db_port: '', db_user: '', db_password: '', admin_url: '',
};

// Without existingDatabase it creates a profile; with it, it edits that one.
export default function DatabaseForm({ existingDatabase, onSaved, onCancel }) {
  const [databaseForm, setDatabaseForm] = useState(() => (existingDatabase
    ? Object.fromEntries(Object.keys(emptyDatabaseForm).map((fieldName) => [fieldName, existingDatabase[fieldName] ?? '']))   // the password is never loaded
    : emptyDatabaseForm));
  const [isSaving, setIsSaving] = useState(false);
  const [errorText, setErrorText] = useState('');
  const { serverList } = useServers();
  const router = useRouter();

  const updateField = (e) => setDatabaseForm({ ...databaseForm, [e.target.name]: e.target.value });

  const saveDatabase = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorText('');
    const result = await mosyPostData({ url: databasesEndpoint(), data: { ...databaseForm, recordId: existingDatabase?.record_id } });
    setIsSaving(false);
    if (result?.status !== 'success') return setErrorText(result?.message || 'Could not save the database.');
    window.dispatchEvent(new Event(databasesChangedEvent));
    if (existingDatabase) onSaved?.();
    else router.push(databaseHref(result.recordId));
  };

  const renderInput = (fieldName, label, inputProps = {}) => (
    <label className="sd-field">
      <span>{label}{inputProps.required ? ' *' : ''}</span>
      <input name={fieldName} value={databaseForm[fieldName]} onChange={updateField} {...inputProps} />
    </label>
  );
  const renderServerSelect = (fieldName, label, emptyLabel, isRequired) => (
    <label className="sd-field">
      <span>{label}{isRequired ? ' *' : ''}</span>
      <select name={fieldName} value={databaseForm[fieldName]} onChange={updateField} required={isRequired}>
        <option value="">{emptyLabel}</option>
        {serverList.map((serverRow) => <option key={serverRow.record_id} value={serverRow.record_id}>{serverRow.name}</option>)}
      </select>
    </label>
  );

  return (
    <form onSubmit={saveDatabase}>
      <section className="sd-card">
        <h2>Database</h2>
        <div className="sd-form-grid">
          {renderInput('alias', 'Alias', { placeholder: 'e.g. Sales (Contabo)', maxLength: 100 })}
          {renderInput('db_name', 'Database name', { required: true, maxLength: 64 })}
          <label className="sd-field">
            <span>Engine *</span>
            <select name="engine" value={databaseForm.engine} onChange={updateField}>
              {Object.entries(engineLabels).map(([engine, label]) => <option key={engine} value={engine}>{label}</option>)}
            </select>
          </label>
          {renderServerSelect('server_id', 'Primary server', 'Choose a server', true)}
          {renderServerSelect('replica_server_id', 'Replica server', 'No replica', false)}
        </div>
      </section>
      <section className="sd-card">
        <h2>Connection profile</h2>
        <p className="sd-sub sd-muted">User and password are needed for row counts. Use a read-only user. The password is stored encrypted.</p>
        <div className="sd-form-grid">
          {renderInput('db_port', 'Port', { type: 'number', min: 1, max: 65535, placeholder: String(defaultPorts[databaseForm.engine]) })}
          {renderInput('db_user', 'User', { maxLength: 64, autoComplete: 'off' })}
          {renderInput('db_password', existingDatabase?.has_password ? 'Password (saved)' : 'Password', {
            type: 'password', maxLength: 190, autoComplete: 'new-password',
            placeholder: existingDatabase?.has_password ? '•••••••• leave empty to keep' : '',
          })}
          {renderInput('admin_url', adminToolNames[databaseForm.engine], { type: 'url', placeholder: 'https://example.com/phpmyadmin', maxLength: 255 })}
        </div>
      </section>
      {errorText && <p className="sd-status sd-red">{errorText}</p>}
      <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save database'}</button>
      {onCancel && <button type="button" className="sd-secondary-btn" onClick={onCancel}>Cancel</button>}
    </form>
  );
}
