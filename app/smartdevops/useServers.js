'use client';
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';

export const serversChangedEvent = 'sd-servers-changed';
const freshWindowMs = 15 * 60 * 1000;

export function formatAgo(dateText) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(dateText).getTime()) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 2880) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} days ago`;
}

// Status comes from the last time the app called the server. Not having called it for a while is not "offline":
// that only says the data is old. Red appears only when the last call itself failed.
export function getServerStatus(serverRow) {
  const checkedAt = serverRow.last_checked_at || serverRow.last_seen_at;
  if (!checkedAt) return { tone: 'white', dot: 'grey', text: 'Not checked yet' };
  const checkedText = `last checked ${formatAgo(checkedAt)}`;
  if (serverRow.status === 'unreachable') return { tone: 'red', dot: 'red', text: `Not responding · ${checkedText}` };
  if (serverRow.status === 'check_failed') return { tone: 'orange', dot: 'orange', text: `Answered with an error · ${checkedText}` };
  const isFresh = Date.now() - new Date(checkedAt).getTime() <= freshWindowMs;
  return isFresh
    ? { tone: 'green', dot: 'green', text: `Online · ${checkedText}` }
    : { tone: 'white', dot: 'grey', text: `Last checked ${formatAgo(checkedAt)}` };
}

export function useServers() {
  const [serverList, setServerList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadServers = useCallback(async () => {
    const result = await mosyGetData({ endpoint: getApiRoutes().servers.base, params: { pageSize: 100 } });
    if (result?.status === 'success') {
      setServerList(result.data || []);
      setLoadError('');
    } else {
      setLoadError(result?.message || 'Could not load servers.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadServers();
    window.addEventListener(serversChangedEvent, loadServers);
    return () => window.removeEventListener(serversChangedEvent, loadServers);
  }, [loadServers]);

  return { serverList, isLoading, loadError };
}
