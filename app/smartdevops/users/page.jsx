'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';

const profilePath = '/devops/systemusers/profile';
const profileHref = (primkey) => `${profilePath}?system_users_dataNode=${btoa(String(primkey))}`;

export default function UsersPage() {
  const [userRows, setUserRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const usersEndpoint = `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/users`;
    mosyGetData({ endpoint: usersEndpoint }).then((result) => {
      if (result?.status === 'success') setUserRows(result.data);
      else setLoadError(result?.message || 'Could not load users.');
      setIsLoading(false);
    });
  }, []);

  const needle = searchText.trim().toLowerCase();
  const visibleRows = userRows.filter((userRow) =>
    [userRow.name, userRow.email, userRow.tel, userRow.user_role].join(' ').toLowerCase().includes(needle));

  return (
    <SdShell crumb="Settings / Users" title="Users" hasSampleData={false}
      statusText={loadError || (isLoading ? 'Loading…' : `${userRows.length} user${userRows.length === 1 ? '' : 's'}`)}
      statusTone={loadError ? 'red' : 'white'}>
      <div className="sd-card">
        <div className="sd-head">
          <label className="sd-field">Search
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Name, username, phone or role" />
          </label>
          <Link href={profilePath} className="sd-primary-btn">+ Add user</Link>
        </div>
        <table className="sd-table">
          <thead><tr><th>Name</th><th>Username / email</th><th>Phone</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {visibleRows.map((userRow) => (
              <tr key={userRow.record_id}>
                <td className="is-strong">{userRow.name}</td>
                <td>{userRow.email}</td>
                <td>{userRow.tel}</td>
                <td>{userRow.user_role}</td>
                <td>{userRow.account_status}</td>
                <td><Link href={profileHref(userRow.primkey)}>Edit</Link></td>
              </tr>
            ))}
            {!isLoading && visibleRows.length === 0 && <tr><td colSpan={6}>No users found.</td></tr>}
          </tbody>
        </table>
      </div>
    </SdShell>
  );
}
