'use client';
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';

export const databasesChangedEvent = 'sd-databases-changed';
export const engineLabels = { mysql: 'MySQL', postgres: 'PostgreSQL' };
export const databasesEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/databases`;

export function useDatabases() {
  const [databaseList, setDatabaseList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadDatabases = useCallback(async () => {
    const result = await mosyGetData({ endpoint: databasesEndpoint() });
    if (result?.status === 'success') {
      setDatabaseList(result.data || []);
      setLoadError('');
    } else {
      setLoadError(result?.message || 'Could not load databases.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadDatabases();
    window.addEventListener(databasesChangedEvent, loadDatabases);
    return () => window.removeEventListener(databasesChangedEvent, loadDatabases);
  }, [loadDatabases]);

  return { databaseList, isLoading, loadError };
}
