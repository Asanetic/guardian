'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import SdShell from './SdShell';
import DatabaseForm from './DatabaseForm';
import { useServers } from './useServers';
import { useDatabases, databasesChangedEvent, databasesEndpoint, engineLabels } from './useDatabases';
import { serverHref } from './serverLinks';
import DatabaseCounts from './DatabaseCounts';
import DatabaseCheck from './DatabaseCheck';

export default function RealDatabaseView({ databaseId }) {
  const { databaseList, isLoading, loadError } = useDatabases();
  const { serverList } = useServers();
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [errorText, setErrorText] = useState('');
  const router = useRouter();
  const databaseRow = databaseList.find((row) => row.record_id === databaseId);

  if (!databaseRow) {
    const emptyText = isLoading ? 'Loading…' : loadError || 'This database was not found.';
    return <SdShell crumb="Databases" title="Database" statusText={emptyText} statusTone="white" hasSampleData={false} />;
  }

  const deleteDatabase = async () => {
    const result = await mosyPostData({ url: databasesEndpoint(), data: { recordId: databaseRow.record_id }, method: 'DELETE' });
    if (result?.status !== 'success') return setErrorText(result?.message || 'Could not delete the database.');
    window.dispatchEvent(new Event(databasesChangedEvent));
    router.push('/smartdevops/main');
  };

  const renderServerLink = (serverId) => {
    const serverRow = serverList.find((row) => row.record_id === serverId);
    return serverRow ? <Link className="sd-inline" href={serverHref(serverRow.record_id)}>{serverRow.name}</Link> : '—';
  };

  const detailList = [
    ['Database name', databaseRow.db_name],
    ['Engine', engineLabels[databaseRow.engine]],
    ['Primary server', renderServerLink(databaseRow.server_id)],
    ['Replica server', renderServerLink(databaseRow.replica_server_id)],
    ['Port', databaseRow.db_port],
    ['User', databaseRow.db_user],
    ['Password', databaseRow.has_password ? 'Saved' : 'Not set'],
  ];

  return (
    <SdShell crumb="Databases" title={databaseRow.alias || databaseRow.db_name} statusText={databaseRow.checked_at ? `Rows counted ${databaseRow.checked_at.slice(0, 16)}` : 'Waiting for the first row count.'} statusTone="white" hasSampleData={false}>
      {isEditing ? (
        <DatabaseForm existingDatabase={databaseRow} onSaved={() => setIsEditing(false)} onCancel={() => setIsEditing(false)} />
      ) : (
        <>
          <div style={{ textAlign: 'right', marginBottom: 10 }}>
            {databaseRow.admin_url && (
              <a className="sd-primary-btn" href={databaseRow.admin_url} target="_blank" rel="noreferrer">
                Open {databaseRow.engine === 'postgres' ? 'pgAdmin' : 'phpMyAdmin'}
              </a>
            )}
            <button type="button" className="sd-secondary-btn" onClick={() => setIsEditing(true)}>Edit database</button>
            <button type="button" className="sd-secondary-btn sd-red" onClick={() => setIsConfirming(true)}>Delete</button>
          </div>
          {isConfirming && (
            <div className="sd-alert sd-alert-red">
              <b>Delete the profile for {databaseRow.alias || databaseRow.db_name}?</b> Only the record here is removed. The database itself is not touched.
              <div style={{ marginTop: 8 }}>
                <button type="button" className="sd-primary-btn sd-danger-btn" onClick={deleteDatabase}>Yes, delete</button>
                <button type="button" className="sd-secondary-btn" onClick={() => setIsConfirming(false)}>Cancel</button>
              </div>
            </div>
          )}
          {errorText && <p className="sd-status sd-red">{errorText}</p>}
          <DatabaseCheck databaseId={databaseRow.record_id} />
          <DatabaseCounts databaseRow={databaseRow} />
          <section className="sd-card">
            <h2>Profile</h2>
            {detailList.map(([label, value]) => (
              <div className="sd-rowline" key={label}><span>{label}</span><b>{value || '—'}</b></div>
            ))}
          </section>
        </>
      )}
    </SdShell>
  );
}
