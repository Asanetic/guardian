'use client';
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import WatchedPortsTable from './WatchedPortsTable';

const watchEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/watch-ports`;

// Server page: the ports to watch for this server, and how they are doing.
export default function WatchedPorts({ serverId }) {
  const [watched, setWatched] = useState(null);
  const [portText, setPortText] = useState('');
  const [notice, setNotice] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadWatched = useCallback(async () => {
    const result = await mosyGetData({ endpoint: watchEndpoint(), params: { serverId } });
    if (result?.status === 'success' && result.data[0]) {
      setWatched(result.data[0]);
      setPortText(result.data[0].watchPorts.split(',').join(', '));
    }
  }, [serverId]);

  useEffect(() => { loadWatched(); }, [loadWatched]);

  const savePorts = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setNotice(null);
    const result = await mosyPostData({ url: watchEndpoint(), data: { serverId, ports: portText } });
    setIsSaving(false);
    setNotice({ tone: result?.status === 'success' ? 'green' : 'red', text: result?.message || 'Could not save.' });
    if (result?.status === 'success') loadWatched();
  };

  return (
    <section className="sd-card">
      <h2>Watched ports</h2>
      <p className="sd-sub sd-muted">Ports your devices send data to. They are checked first on every pull: does the port answer from outside, is something listening, who is connected, and what the firewall blocked.</p>
      <form className="sd-port-form" onSubmit={savePorts}>
        <label className="sd-field" style={{ flex: 1, minWidth: 220 }}>
          <span>Ports, separated by commas</span>
          <input value={portText} onChange={(e) => setPortText(e.target.value)} placeholder="5001, 5002, 8883" maxLength={200} />
        </label>
        <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save ports'}</button>
      </form>
      {notice && <p className={`sd-status sd-${notice.tone}`} style={{ margin: '8px 0 0' }}>{notice.text}</p>}
      {watched?.ports.length > 0 && <WatchedPortsTable rows={watched.ports.map((stat) => ({ serverId, serverName: watched.serverName, stat }))} />}
    </section>
  );
}
