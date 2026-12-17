'use client';
import { useState } from 'react';
import { ProcessUserLogin } from '../../auth/AuthUtils';
import mosyThemeConfigs from '../../appConfigs/mosyTheme';
import { sdHomePath } from '../sdAuth';

export default function SmartDevopsLoginPage() {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  const signIn = async (e) => {
    e.preventDefault();
    setIsSigningIn(true);
    setLoginError('');
    try {
      const loginResult = await ProcessUserLogin(e, { splashUrl: sdHomePath });
      if (loginResult.success) return; // browser is redirecting
      setLoginError('Invalid username or password');
    } catch {
      setLoginError('Could not sign in. Try again.');
    }
    setIsSigningIn(false);
  };

  return (
    <div className="sd-login">
      <form id="mosy_form" className="sd-card sd-login-card" onSubmit={signIn}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="sd-login-logo" src={mosyThemeConfigs.mosyAppLogo} alt={mosyThemeConfigs.mosyAppName} />
        <h1 className="sd-h1">{mosyThemeConfigs.mosyAppName}</h1>
        <p className="sd-muted">Servers and databases</p>
        <input type="hidden" name="auth_mosy_action" value="auth_login" />
        <label className="sd-field">Username or email
          <input type="text" autoCapitalize="none" name="txt_username" autoComplete="username" required />
        </label>
        <label className="sd-field">Password
          <input type="password" name="txt_password" autoComplete="current-password" required />
        </label>
        {loginError && <div className="sd-status sd-red" role="alert">{loginError}</div>}
        <button type="submit" className="sd-primary-btn" disabled={isSigningIn}>
          {isSigningIn ? 'Signing in…' : 'Log in'}
        </button>
      </form>
    </div>
  );
}
