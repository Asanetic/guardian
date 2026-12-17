'use client';
import { Suspense, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import SdSidebar from './SdSidebar';
import { hasLiveSession, sdLoginPath } from './sdAuth';

export default function SdFrame({ appName, appLogo, children }) {
  const currentPath = usePathname();
  const isLoginPage = currentPath === '/smartdevops/login';
  const [isSignedIn, setIsSignedIn] = useState(false);

  useEffect(() => {
    if (isLoginPage) return;
    if (hasLiveSession()) setIsSignedIn(true);
    else window.location.replace(`${sdLoginPath}?ref_url_go_to=${btoa(window.location.href)}`);
  }, [currentPath, isLoginPage]);

  if (isLoginPage) return <main className="sd-main">{children}</main>;
  // render nothing until the session is confirmed, so no data is requested when logged out
  if (!isSignedIn) return null;

  return (
    <>
      <Suspense>
        <SdSidebar appName={appName} appLogo={appLogo} />
      </Suspense>
      <main className="sd-main">{children}</main>
    </>
  );
}
