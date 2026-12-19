'use client';
import Link from 'next/link';
import { useDatabases, engineLabels } from './useDatabases';
import { databaseHref } from './serverLinks';

export default function ServerDatabases({ serverId }) {
  const { databaseList } = useDatabases();
  const serverDatabases = databaseList.filter((row) => row.server_id === serverId || row.replica_server_id === serverId);
  return (
    <section className="sd-card">
      <h2>Databases associated with this server</h2>
      {serverDatabases.map((databaseRow) => (
        <div className="sd-rowline" key={databaseRow.record_id}>
          <span><Link className="sd-inline" href={databaseHref(databaseRow.record_id)}>{databaseRow.alias || databaseRow.db_name}</Link> · {engineLabels[databaseRow.engine]}</span>
          <b>{databaseRow.server_id === serverId ? 'Primary' : 'Replica'}</b>
        </div>
      ))}
      {!serverDatabases.length && (
        <p className="sd-sub sd-muted" style={{ margin: '6px 0 0' }}>None yet. <Link className="sd-inline" href="/smartdevops/databases/new">Add a database</Link></p>
      )}
    </section>
  );
}
