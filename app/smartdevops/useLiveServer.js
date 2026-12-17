'use client';
import { useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { serversChangedEvent } from './useServers';

const refreshMs = 60 * 1000;

export function useLiveServer(serverId) {
  const [liveData, setLiveData] = useState(null);
  const [liveError, setLiveError] = useState('');

  useEffect(() => {
    let isActive = true;
    setLiveData(null);
    const loadLiveData = async () => {
      const basePath = getApiRoutes().servers.base.split('/api/')[0];
      const result = await mosyGetData({ endpoint: `${basePath}/api/smartdevops/servers/live`, params: { serverId } });
      if (!isActive) return;
      if (result?.status === 'success') {
        setLiveData(result.data);
        setLiveError('');
      } else {
        setLiveError(result?.message || 'Could not load server data.');
      }
    };
    loadLiveData();
    const refreshTimer = setInterval(loadLiveData, refreshMs);
    window.addEventListener(serversChangedEvent, loadLiveData);
    return () => {
      isActive = false;
      clearInterval(refreshTimer);
      window.removeEventListener(serversChangedEvent, loadLiveData);
    };
  }, [serverId]);

  return { liveData, liveError };
}
