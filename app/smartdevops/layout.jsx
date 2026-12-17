import './smartdevops.css';
import mosyThemeConfigs from '../appConfigs/mosyTheme';
import SdFrame from './SdFrame';

export const metadata = { title: `${mosyThemeConfigs.mosyAppName} · Monitoring` };

export default function SmartDevopsLayout({ children }) {
  const themeVars = {
    '--sd-primary': mosyThemeConfigs.btnBg,
    '--sd-side-bg': mosyThemeConfigs.sideBarBg,
    '--sd-side-txt': mosyThemeConfigs.sideBarTxt,
    '--sd-radius': mosyThemeConfigs.systemBorderRadius,
  };
  return (
    <div className="sd-root" style={themeVars}>
      <SdFrame appName={mosyThemeConfigs.mosyAppName} appLogo={mosyThemeConfigs.mosyAppLogo}>{children}</SdFrame>
    </div>
  );
}
