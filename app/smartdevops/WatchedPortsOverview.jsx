'use client';
import { useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import WatchedPortsTable from './WatchedPortsTable';

const refreshMs = 60 * 1000;

// Dashboard card: every watched port of every server.
export default function WatchedPortsOverview() {
  const [serverList, setServerList] = useState(null);

  useEffect(() => {
    let isActive = true;
    const loadWatched = async () => {
      const result = await mosyGetData({ endpoint: `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/watch-ports` });
      if (isActive && result?.status === 'success') setServerList(result.data);
    };
    loadWatched();
    const refreshTimer = setInterval(loadWatched, refreshMs);
    return () => { isActive = false; clearInterval(refreshTimer); };
  }, []);

  if (!serverList) return null;
  const rows = serverList.flatMap((server) => server.ports.map((stat) => ({ serverId: server.serverId, serverName: server.serverName, stat })));
  return (
    <>
      <h3 className="sd-section">Watched ports</h3>
      <section className="sd-card">
        {rows.length
          ? <WatchedPortsTable rows={rows} showServer />
          : <p className="sd-muted">No ports are watched yet. Open a server and add the ports your devices send data to.</p>}
      </section>
    </>
  );
}
