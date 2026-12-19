'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { serverHref, databaseHref, decodeSid } from './serverLinks';
import { useEffect, useState } from 'react';
import { removeAuthSession } from '../auth/AuthUtils';
import { sdLoginPath } from './sdAuth';
import { useDatabases, engineLabels } from './useDatabases';
import { useServers, getServerStatus } from './useServers';

function SidebarGroup({ title, isOpenByDefault = false, children }) {
  const [isOpen, setIsOpen] = useState(isOpenByDefault);
  return (
    <div className="sd-group">
      <button type="button" className="sd-group-btn" onClick={() => setIsOpen(!isOpen)}>
        <span>{title}</span><span>{isOpen ? '−' : '+'}</span>
      </button>
      {isOpen && children}
    </div>
  );
}

export default function SdSidebar({ appName, appLogo }) {
  const currentPath = usePathname();
  const searchParams = useSearchParams();
  const selectedServerId = decodeSid(searchParams.get('sid'));
  const selectedDatabaseId = decodeSid(searchParams.get('dbid'));
  const { databaseList } = useDatabases();
  const { serverList, isLoading, loadError } = useServers();
  const [isMenuOpen, setIsMenuOpen] = useState(false); // drawer state, used on small screens only
  useEffect(() => setIsMenuOpen(false), [currentPath, searchParams]);
  const linkClass = (href, extra = '') => `sd-link${extra}${currentPath === href ? ' is-active' : ''}`;

  const logOut = () => {
    removeAuthSession();
    window.location.replace(sdLoginPath);
  };

  return (
    <>
    <button type="button" className={`sd-menu-tab${isMenuOpen ? ' is-open' : ''}`} aria-expanded={isMenuOpen}
      aria-label={isMenuOpen ? 'Close menu' : 'Open menu'} onClick={() => setIsMenuOpen(!isMenuOpen)}>
      {isMenuOpen ? '‹' : '☰'}
    </button>
    {isMenuOpen && <div className="sd-backdrop" onClick={() => setIsMenuOpen(false)} />}
    <aside className={`sd-side${isMenuOpen ? ' is-open' : ''}`}>
      <div className="sd-side-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sd-side-logo" src={appLogo} alt={appName} />
        <div>{appName}<small>Servers and databases</small></div>
      </div>

      <SidebarGroup title="Monitoring" isOpenByDefault>
        <Link href="/smartdevops/main" className={linkClass('/smartdevops/main')}>Overview</Link>
        <Link href="/smartdevops/app-checks" className={linkClass('/smartdevops/app-checks')}>App checks</Link>
      </SidebarGroup>

      <SidebarGroup title={`Servers (${serverList.length})`} isOpenByDefault>
        <Link href="/smartdevops/servers/new" className={linkClass('/smartdevops/servers/new')}>+ Add server</Link>
        {serverList.map((serverRow) => {
          const status = getServerStatus(serverRow);
          return (
            <Link key={serverRow.record_id} href={serverHref(serverRow.record_id)} title={status.text}
              className={`sd-link${selectedServerId === serverRow.record_id ? ' is-active' : ''}`}>
              <i className={`sd-dot sd-dot-${status.dot}`} />{serverRow.name}<small>{serverRow.role}</small>
            </Link>
          );
        })}
        {serverList.length === 0 && (
          <span className="sd-link is-disabled">{isLoading ? 'Loading…' : loadError || 'No servers yet'}</span>
        )}
      </SidebarGroup>

      <SidebarGroup title={`Databases (${databaseList.length})`} isOpenByDefault>
        <Link href="/smartdevops/databases/new" className={linkClass('/smartdevops/databases/new')}>+ Add database</Link>
        {databaseList.map((databaseRow) => (
          <Link key={databaseRow.record_id} href={databaseHref(databaseRow.record_id)}
            className={`sd-link${selectedDatabaseId === databaseRow.record_id ? ' is-active' : ''}`}>
            {databaseRow.alias || databaseRow.db_name}<small>{engineLabels[databaseRow.engine]}</small>
          </Link>
        ))}
      </SidebarGroup>

      <SidebarGroup title="Workspace" isOpenByDefault>
        <Link href="/smartdevops/subscriptions" className={linkClass('/smartdevops/subscriptions')}>Subscriptions</Link>
        <Link href="/smartdevops/files" className={linkClass('/smartdevops/files')}>Files</Link>
        <Link href="/smartdevops/apps" className={linkClass('/smartdevops/apps')}>Mobile apps</Link>
      </SidebarGroup>

      <SidebarGroup title="Settings" isOpenByDefault>
        <Link href="/smartdevops/users" className={linkClass('/smartdevops/users')}>Users</Link>
        <Link href="/smartdevops/whitelist" className={linkClass('/smartdevops/whitelist')}>Allowed IPs</Link>
        <Link href="/smartdevops/notifications" className={linkClass('/smartdevops/notifications')}>Notifications</Link>
      </SidebarGroup>

      <button type="button" className="sd-logout" onClick={logOut}>Log out</button>
    </aside>
    </>
  );
}
