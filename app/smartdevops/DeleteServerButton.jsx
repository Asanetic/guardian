'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { serversChangedEvent } from './useServers';

export default function DeleteServerButton({ serverRow }) {
  const [isConfirming, setIsConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorText, setErrorText] = useState('');
  const router = useRouter();

  const deleteServer = async () => {
    setIsDeleting(true);
    setErrorText('');
    const basePath = getApiRoutes().servers.base.split('/api/')[0];
    const result = await mosyPostData({ url: `${basePath}/api/smartdevops/servers/delete`, data: { serverId: serverRow.record_id } });
    if (result?.status === 'success') {
      window.dispatchEvent(new Event(serversChangedEvent));
      router.push('/smartdevops/main');
    } else {
      setErrorText(result?.message || 'Could not delete the server.');
      setIsDeleting(false);
      setIsConfirming(false);
    }
  };

  if (!isConfirming) {
    return (
      <>
        {errorText && <span className="sd-red" style={{ marginLeft: 10 }}>{errorText}</span>}
        <button type="button" className="sd-secondary-btn sd-red" onClick={() => setIsConfirming(true)}>Delete</button>
      </>
    );
  }
  return (
    <div className="sd-alert sd-alert-red" style={{ textAlign: 'left', marginTop: 10 }}>
      <b>Delete {serverRow.name}?</b> Everything linked to it is removed too: CPU, disk, login and port history, its databases, deployments, alerts and logs. This cannot be undone.
      <div style={{ marginTop: 8 }}>
        <button type="button" className="sd-primary-btn sd-danger-btn" onClick={deleteServer} disabled={isDeleting}>
          {isDeleting ? 'Deleting…' : 'Yes, delete'}
        </button>
        <button type="button" className="sd-secondary-btn" onClick={() => setIsConfirming(false)} disabled={isDeleting}>Cancel</button>
      </div>
    </div>
  );
}
