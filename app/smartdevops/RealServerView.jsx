'use client';
import { useState } from 'react';
import ServerForm from './ServerForm';
import ServerSections from './ServerSections';
import ServerDatabases from './ServerDatabases';
import PortTester from './PortTester';
import DeleteServerButton from './DeleteServerButton';
import CheckStatusButton from './CheckStatusButton';
import { ServerAvailabilityPanel } from './HistoryCharts';
import WatchedPorts from './WatchedPorts';
import { useLiveServer } from './useLiveServer';
import { usePullSettings } from './usePullSettings';
import { buildAvailabilityFromLive, buildSectionsFromLive } from './liveSample';
import SdShell from './SdShell';
import { useServers, getServerStatus } from './useServers';

const withUnit = (value, unit) => (value ? `${Number(value)} ${unit}` : null);

function DetailCard({ title, detailList }) {
  return (
    <section className="sd-card">
      <h2>{title}</h2>
      {detailList.map(([label, value]) => (
        <div className="sd-rowline" key={label}><span>{label}</span><b>{value || '—'}</b></div>
      ))}
    </section>
  );
}

export default function RealServerView({ serverId }) {
  const { serverList, isLoading, loadError } = useServers();
  const [isEditing, setIsEditing] = useState(false);
  const { liveData, liveError } = useLiveServer(serverId);
  const pullSettings = usePullSettings(serverId);
  const serverRow = serverList.find((row) => row.record_id === serverId);

  if (!serverRow) {
    const emptyText = isLoading ? 'Loading…' : loadError || 'This server was not found.';
    return <SdShell crumb="Servers" title="Server" statusText={emptyText} statusTone="white" hasSampleData={false} />;
  }

  const status = getServerStatus(serverRow);
  const availability = liveData && buildAvailabilityFromLive(liveData.availability);
  return (
    <SdShell crumb="Servers" title={serverRow.name} statusText={<>{status.text}{' '}<CheckStatusButton key={`link-${serverId}`} serverRow={serverRow} pullSettings={pullSettings} isLink /></>} statusTone={status.tone} hasSampleData={false}>
      {isEditing ? (
        <div style={{ marginBottom: 16 }}>
          <ServerForm key={serverId} existingServer={serverRow} pullSettings={pullSettings} onSaved={() => setIsEditing(false)} onCancel={() => setIsEditing(false)} />
        </div>
      ) : (
      <>
      <div style={{ textAlign: 'right', marginBottom: 10 }}>
        <CheckStatusButton key={serverId} serverRow={serverRow} pullSettings={pullSettings} />
        <button type="button" className="sd-secondary-btn" onClick={() => setIsEditing(true)}>Edit server</button>
        <DeleteServerButton key={`delete-${serverId}`} serverRow={serverRow} />
      </div>
      <div className="sd-grid2">
        <DetailCard title="Server and address" detailList={[
          ['IP address', serverRow.ip_address],
          ['Domain', serverRow.app_url],
          ['Role', serverRow.role],
          ['Guardian URL', pullSettings.pullUrl || 'Not connected'],
        ]} />
        <DetailCard title="Specs" detailList={[
          ['Provider', serverRow.provider],
          ['Plan', serverRow.plan_name],
          ['CPU', withUnit(serverRow.cpu_cores, 'cores')],
          ['RAM', withUnit(serverRow.ram_gb, 'GB')],
          ['Storage', serverRow.storage_gb ? `${serverRow.storage_gb} GB ${serverRow.storage_type || ''}` : null],
        ]} />
      </div>
      </>
      )}
      <ServerDatabases serverId={serverId} />
      <WatchedPorts key={`watch-${serverId}`} serverId={serverId} />
      <PortTester key={`port-${serverId}`} serverId={serverId} />
      {liveError && <p className="sd-status sd-red">{liveError}</p>}
      {availability ? (
        <>
          <ServerAvailabilityPanel availability={availability} serverId={serverId} />
          <ServerSections serverSample={buildSectionsFromLive(liveData)} />
        </>
      ) : (
        <section className="sd-card">
          <p className="sd-sub sd-muted" style={{ margin: 0 }}>No data yet. It appears here after the agent sends its first report.</p>
        </section>
      )}
    </SdShell>
  );
}
