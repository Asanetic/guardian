'use client';
import { useState } from 'react';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { serversChangedEvent } from './useServers';

// Pulls fresh data from the server now, using its saved URL and key.
export default function CheckStatusButton({ serverRow, pullSettings, isLink = false }) {
  const [isChecking, setIsChecking] = useState(false);
  const [notice, setNotice] = useState(null);
  const isConnected = Boolean(pullSettings.pullUrl && pullSettings.hasKey);

  const checkStatus = async () => {
    setIsChecking(true);
    setNotice(null);
    const basePath = getApiRoutes().servers.base.split('/api/')[0];
    // An empty view key keeps the saved one (same URL), then the endpoint pulls once.
    const result = await mosyPostData({
      url: `${basePath}/api/smartdevops/servers/pull-settings`,
      data: { serverId: serverRow.record_id, pullUrl: pullSettings.pullUrl, viewKey: '' },
    });
    const isSuccess = result?.status === 'success';
    setNotice({ tone: isSuccess ? 'green' : 'red', text: isSuccess ? 'Updated just now.' : result?.message || 'Check failed.' });
    setIsChecking(false);
    window.dispatchEvent(new Event(serversChangedEvent));
  };

  if (isLink) {
    if (!isConnected) return null;
    return (
      <>
        {notice && <span className={`sd-${notice.tone}`} style={{ marginLeft: 8 }}>{notice.text}</span>}
        <button type="button" className="sd-inline-link" onClick={checkStatus} disabled={isChecking}>{isChecking ? 'Checking…' : 'Click here to check now'}</button>
      </>
    );
  }
  return (
    <>
      {!isConnected && <span className="sd-muted" style={{ marginRight: 10 }}>Add the Guardian URL under Edit server to enable checks.</span>}
      {notice && <span className={`sd-${notice.tone}`} style={{ marginRight: 10, fontWeight: 600 }}>{notice.text}</span>}
      <button type="button" className="sd-primary-btn" onClick={checkStatus} disabled={isChecking || !isConnected}>
        {isChecking ? 'Checking…' : 'Check status'}
      </button>
    </>
  );
}
