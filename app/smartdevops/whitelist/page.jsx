'use client';
// Allowed IPs (read only): the addresses your servers' firewalls (UFW) allow to connect over SSH, which are the people
// expected to sign in. The list fills itself from the firewall rules; nothing is typed in here. If a firewall rule is
// taken away, the address stays listed as Removed so you can see what changed and when.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';

const whitelistEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/whitelist`;

export default function AllowedIpsPage() {
  const [ipRows, setIpRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [isShowingRemoved, setIsShowingRemoved] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [errorText, setErrorText] = useState('');

  const loadIps = useCallback(async () => {
    const result = await mosyGetData({ endpoint: whitelistEndpoint() });
    if (result?.status === 'success') { setIpRows(result.data); setErrorText(''); }
    else setErrorText(result?.message || 'Could not load the allowed IPs.');
    setIsLoading(false);
  }, []);

  useEffect(() => { loadIps(); }, [loadIps]);

  const activeCount = ipRows.filter((ipRow) => Number(ipRow.is_active)).length;
  const removedCount = ipRows.length - activeCount;
  const needle = searchText.trim().toLowerCase();
  const visibleRows = ipRows.filter((ipRow) =>
    (isShowingRemoved || Number(ipRow.is_active)) && `${ipRow.ip_address} ${ipRow.label}`.toLowerCase().includes(needle));

  return (
    <SdShell crumb="Settings / Allowed IPs" title="Allowed IPs" hasSampleData={false}
      statusText={errorText || (isLoading ? 'Loading…' : `${activeCount} active${removedCount ? ` · ${removedCount} removed` : ''}`)}
      statusTone={errorText ? 'red' : 'white'}>
      <div className="sd-card">
        <p className="sd-sub sd-muted" style={{ margin: '0 0 8px' }}>
          These come straight from your servers' firewall (UFW): every address allowed to connect over SSH. You cannot edit the list here.
          To allow or stop an address, change the firewall rule on the server and it appears here within a minute or two.
          A sign-in from an <b>Active</b> address is marked Allowed in the Security section; any other address shows in red.
          When a rule is taken away, the address stays here as <b>Removed</b>.
        </p>
        <div className="sd-head">
          <label className="sd-field">Search
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Address or label" />
          </label>
          <label className="sd-switch-row" style={{ margin: 0 }}>
            <input type="checkbox" checked={isShowingRemoved} onChange={(e) => setIsShowingRemoved(e.target.checked)} />
            <span>Show removed addresses</span>
          </label>
        </div>
        <table className="sd-table">
          <thead><tr><th>IP address</th><th>Where it comes from</th><th>Status</th><th>First seen</th><th>Removed on</th></tr></thead>
          <tbody>
            {visibleRows.map((ipRow) => (
              <tr key={ipRow.record_id}>
                <td className="is-strong">{ipRow.ip_address}</td>
                <td>{ipRow.label}{!ipRow.added_from && <span className="sd-badge-state is-grey" style={{ marginLeft: 6 }}>Added earlier</span>}</td>
                <td><span className={`sd-badge-state ${Number(ipRow.is_active) ? 'is-green' : 'is-orange'}`}>{Number(ipRow.is_active) ? 'Active' : 'Removed'}</span></td>
                <td>{ipRow.created_at?.slice(0, 16)}</td>
                <td>{ipRow.removed_at?.slice(0, 16) || '—'}</td>
              </tr>
            ))}
            {!isLoading && !visibleRows.length && <tr><td colSpan={5} className="sd-muted">{ipRows.length ? 'No address matches.' : 'No SSH rules with a single address were found in your servers\' firewalls yet. Run Check status on a server.'}</td></tr>}
          </tbody>
        </table>
      </div>
    </SdShell>
  );
}
