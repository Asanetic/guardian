'use client';
import { useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { serversChangedEvent } from './useServers';

const emptySettings = { pullUrl: '', hasKey: false };

export function usePullSettings(serverId) {
  const [pullSettings, setPullSettings] = useState(emptySettings);

  useEffect(() => {
    let isActive = true;
    setPullSettings(emptySettings);
    const loadPullSettings = async () => {
      const basePath = getApiRoutes().servers.base.split('/api/')[0];
      const result = await mosyGetData({ endpoint: `${basePath}/api/smartdevops/servers/pull-settings`, params: { serverId } });
      if (isActive && result?.status === 'success') setPullSettings({ pullUrl: result.pullUrl, hasKey: result.hasKey });
    };
    loadPullSettings();
    window.addEventListener(serversChangedEvent, loadPullSettings);
    return () => {
      isActive = false;
      window.removeEventListener(serversChangedEvent, loadPullSettings);
    };
  }, [serverId]);

  return pullSettings;
}
