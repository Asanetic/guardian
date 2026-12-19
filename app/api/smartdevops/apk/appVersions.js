// Shared rules for the mobile-app (APK) pages: which kinds of app exist, how version numbers are compared,
// and how a user's installed version is judged against the newest active release.

export const appTypes = [
  { value: 'admin', label: 'Admin' },
  { value: 'technician', label: 'Technician' },
  { value: 'response_team', label: 'Response team' },
];
export const isKnownAppType = (appType) => appTypes.some((type) => type.value === appType);

export const releaseStatuses = ['active', 'inactive'];

// Versions look like 1.4.10 or 2.0.0-beta. Letters are ignored when comparing, so only the numbers decide.
export const isValidVersion = (version) => /^[0-9A-Za-z][0-9A-Za-z._+-]{0,39}$/.test(version);

// Returns a negative number when firstVersion is older, 0 when equal, positive when newer. 1.10 is newer than 1.9.
export function compareVersions(firstVersion, secondVersion) {
  const toNumbers = (version) => String(version).split(/[^0-9]+/).filter(Boolean).map(Number);
  const firstNumbers = toNumbers(firstVersion);
  const secondNumbers = toNumbers(secondVersion);
  const longestLength = Math.max(firstNumbers.length, secondNumbers.length);
  for (let i = 0; i < longestLength; i++) {
    const difference = (firstNumbers[i] || 0) - (secondNumbers[i] || 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

// A build time ("signature") is written as 2026-06-17 14:24:00. Accepts that or the ISO form 2026-06-17T14:24:00(Z); returns null if it is neither.
// The digits are kept exactly as written so the phone and this page always agree.
export function normalizeBuildTime(buildTimeText) {
  const match = String(buildTimeText ?? '').trim().match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return match ? `${match[1]} ${match[2]}` : null;
}

// Among the active releases of one app type, the most recently built one (decided by build time; version breaks a tie). Null when there is none.
export function pickLatestActiveRelease(releaseRows, appType) {
  const activeRows = releaseRows.filter((release) => release.app_type === appType && release.status === 'active');
  const isNewer = (release, best) => {
    const releaseBuiltAt = release.built_at || '';   // a missing time sorts as the oldest
    const bestBuiltAt = best.built_at || '';
    if (releaseBuiltAt !== bestBuiltAt) return releaseBuiltAt > bestBuiltAt;
    return compareVersions(release.version, best.version) > 0;
  };
  return activeRows.reduce((best, release) => (!best || isNewer(release, best) ? release : best), null);
}

// Compares the build time the phone reports with the newest active release.
// 'up_to_date', 'needs_update', 'unknown' (the phone gave no build time), or 'no_release' (nothing active, or it has no build time).
export function judgeInstalledBuild(installedBuiltAt, latestRelease) {
  if (!latestRelease?.built_at) return 'no_release';
  if (!installedBuiltAt) return 'unknown';
  return installedBuiltAt >= latestRelease.built_at ? 'up_to_date' : 'needs_update';
}
