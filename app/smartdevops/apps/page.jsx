'use client';
// Mobile apps page: the uploaded app versions (APKs) and the people using each app.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';
import ApkReleases from './ApkReleases';
import AppUsers from './AppUsers';

const apkEndpoint = (name) => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/apk/${name}`;

export default function MobileAppsPage() {
  const [releaseRows, setReleaseRows] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorText, setErrorText] = useState('');
  const [usersRefreshToken, setUsersRefreshToken] = useState(0);   // changes whenever a release changes, so the users list re-checks who is up to date

  const loadReleases = useCallback(async () => {
    const result = await mosyGetData({ endpoint: apkEndpoint('releases') });
    if (result?.status === 'success') { setReleaseRows(result.data); setErrorText(''); }
    else setErrorText(result?.message || 'Could not load the mobile apps.');
    setIsLoading(false);
  }, []);

  useEffect(() => { loadReleases(); }, [loadReleases]);

  const onReleasesChanged = () => { loadReleases(); setUsersRefreshToken((token) => token + 1); };

  const activeCount = releaseRows.filter((release) => release.status === 'active').length;
  return (
    <SdShell crumb="Workspace / Mobile apps" title="Mobile apps" hasSampleData={false}
      statusText={errorText || (isLoading ? 'Loading…' : `${releaseRows.length} version${releaseRows.length === 1 ? '' : 's'} uploaded · ${activeCount} active`)}
      statusTone={errorText ? 'red' : 'white'}>
      <ApkReleases releaseRows={releaseRows} releasesEndpoint={apkEndpoint('releases')} onChanged={onReleasesChanged} onError={setErrorText} />
      <AppUsers usersEndpoint={apkEndpoint('users')} refreshToken={usersRefreshToken} onError={setErrorText} />
    </SdShell>
  );
}
