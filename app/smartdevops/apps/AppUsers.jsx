'use client';
// App users: everyone whose phone has reported in, with their app, device, version, whether they are up to date,
// when they were last seen, and whether their account is active (an administrator can switch it on or off here).
// People appear by themselves when their phone opens the app. The list is searched and paged because there can be thousands.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { appTypes } from '../../api/smartdevops/apk/appVersions';
import { formatAgo } from '../useServers';

const appTypeLabel = Object.fromEntries(appTypes.map((type) => [type.value, type.label]));
const pageSize = 50;
const searchDelayMilliseconds = 400;
const formatCount = (value) => Number(value).toLocaleString('en-US');

// "2,000 / 15,000 updated" for everyone, and the same for each app.
function UpdateSummary({ totalsByApp }) {
  const sumOf = (fieldName) => totalsByApp.reduce((sum, app) => sum + app[fieldName], 0);
  const total = sumOf('total');
  const updated = sumOf('updated');
  const inactive = sumOf('inactive');
  const percent = total ? Math.round((updated / total) * 100) : 0;
  return (
    <div className="sd-tiles" style={{ marginTop: 12 }}>
      <div className="sd-tile">
        <span className="sd-muted">Updated users</span>
        <b className={updated === total && total ? 'sd-green' : 'sd-orange'}>{formatCount(updated)} / {formatCount(total)}</b>
        <span className="sd-muted" style={{ fontSize: 11 }}>{percent}% on the newest version</span>
      </div>
      {totalsByApp.map((app) => (
        <div className="sd-tile" key={app.appType}>
          <span className="sd-muted">{appTypeLabel[app.appType] || app.appType}</span>
          <b>{formatCount(app.updated)} / {formatCount(app.total)}</b>
          <span className="sd-muted" style={{ fontSize: 11 }}>updated</span>
        </div>
      ))}
      <div className="sd-tile"><span className="sd-muted">Switched off</span><b className={inactive ? 'sd-orange' : ''}>{formatCount(inactive)}</b></div>
    </div>
  );
}

export default function AppUsers({ usersEndpoint, refreshToken, onError }) {
  const [listing, setListing] = useState(null);
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [appType, setAppType] = useState('');
  const [searchText, setSearchText] = useState('');
  const [searchWords, setSearchWords] = useState('');   // the search text after the person stops typing

  useEffect(() => {
    const timer = setTimeout(() => { setSearchWords(searchText); setPage(1); }, searchDelayMilliseconds);
    return () => clearTimeout(timer);
  }, [searchText]);

  const loadUsers = useCallback(async () => {
    const result = await mosyGetData({ endpoint: usersEndpoint, params: { page, pageSize, filter, appType, search: searchWords } });
    if (result?.status === 'success') setListing(result);
    else onError(result?.message || 'Could not load the app users.');
  }, [usersEndpoint, page, filter, appType, searchWords, onError, refreshToken]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const changeAccess = async (appUser) => {
    const result = await mosyPostData({ url: usersEndpoint, method: 'PUT', data: { recordId: appUser.record_id, status: appUser.status === 'active' ? 'inactive' : 'active' } });
    if (result?.status !== 'success') onError(result?.message || 'Could not change the user.');
    loadUsers();
  };

  const rows = listing?.data || [];
  const firstShown = listing?.matchingCount ? (listing.page - 1) * pageSize + 1 : 0;

  return (
    <section className="sd-card">
      <h2>App users</h2>
      <p className="sd-sub sd-muted" style={{ margin: 0 }}>People appear here by themselves when their phone opens the app. Switching someone off tells their phone to stop them using it.</p>
      {listing && <UpdateSummary totalsByApp={listing.totalsByApp} />}

      <div className="sd-head" style={{ marginTop: 10, gap: 8, flexWrap: 'wrap' }}>
        <label className="sd-field" style={{ flex: '1 1 220px' }}>Search
          <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Name, role, device or IMEI" />
        </label>
        <label className="sd-field">App
          <select value={appType} onChange={(e) => { setAppType(e.target.value); setPage(1); }}>
            <option value="">All apps</option>
            {appTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
          </select>
        </label>
        <label className="sd-field">Show
          <select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
            <option value="all">Everyone</option>
            <option value="outdated">Needs update</option>
            <option value="updated">Up to date</option>
            <option value="unknown">Not known</option>
            <option value="active">Active accounts</option>
            <option value="inactive">Switched off</option>
          </select>
        </label>
      </div>

      <div className="sd-wide-table">
        <table className="sd-table">
          <thead><tr><th>User</th><th>Role</th><th>App</th><th>Device</th><th>Version / build</th><th>Up to date</th><th>Last seen</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((appUser) => (
              <tr key={appUser.record_id}>
                <td className="is-strong">{appUser.user_name || 'Unnamed user'}</td>
                <td>{appUser.user_role_name || '—'}</td>
                <td>{appTypeLabel[appUser.app_type] || appUser.app_type}</td>
                <td>{appUser.device_type || '—'}<div className="sd-muted" style={{ fontSize: 11 }}>{appUser.device_imei}</div></td>
                <td>{appUser.installed_version || '—'}<div className="sd-muted" style={{ fontSize: 11 }}>{appUser.installed_built_at ? `built ${appUser.installed_built_at}` : ''}</div></td>
                <td>
                  {appUser.is_up_to_date === null
                    ? <span className="sd-badge-state is-grey">Not known</span>
                    : <span className={`sd-badge-state ${Number(appUser.is_up_to_date) ? 'is-green' : 'is-orange'}`}>{Number(appUser.is_up_to_date) ? 'Yes' : 'No'}</span>}
                </td>
                <td title={appUser.last_seen_at}>{formatAgo(appUser.last_seen_at)}</td>
                <td><span className={`sd-badge-state ${appUser.status === 'active' ? 'is-green' : 'is-grey'}`}>{appUser.status === 'active' ? 'Active' : 'Inactive'}</span></td>
                <td><button type="button" className="sd-inline-link" onClick={() => changeAccess(appUser)}>{appUser.status === 'active' ? 'Deactivate' : 'Activate'}</button></td>
              </tr>
            ))}
            {listing && !rows.length && <tr><td colSpan={9} className="sd-muted">{listing.totalsByApp.length ? 'Nobody matches this search.' : 'No one has reported in yet. People appear here when they open the app on their phone.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {listing && listing.matchingCount > 0 && (
        <div className="sd-head" style={{ marginTop: 8 }}>
          <span className="sd-muted">Showing {formatCount(firstShown)}–{formatCount(firstShown + rows.length - 1)} of {formatCount(listing.matchingCount)}</span>
          <span>
            <button type="button" className="sd-secondary-btn" disabled={listing.page <= 1} onClick={() => setPage(listing.page - 1)}>Previous</button>
            <button type="button" className="sd-secondary-btn" disabled={listing.page >= listing.lastPage} onClick={() => setPage(listing.page + 1)}>Next</button>
          </span>
        </div>
      )}
    </section>
  );
}
