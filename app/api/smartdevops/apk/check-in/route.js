// The "usage" endpoint. The phone app (Admin, Technician or Response team) calls it each time it opens.
// The person is already signed in to the app, so their normal sign-in token says who they are (name and role).
// The phone adds its app type, app version, build time (its "signature"), device type and device IMEI.
// Whether the phone is up to date is decided by the build time, not the version, because small changes can ship without a new version. This adds the person to the App users
// list the first time and refreshes their row after that. The answer says whether the account is still active,
// whether the phone is up to date, and where to download the newest version.
import { randomBytes } from 'crypto';
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { isKnownAppType, isValidVersion, judgeInstalledBuild, normalizeBuildTime, pickLatestActiveRelease } from '../appVersions';
import { upToDateFlagFor } from '../refreshUpToDate';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength) || null;
const isValidImei = (imei) => /^[0-9A-Za-z-]{4,64}$/.test(imei);

export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);

  const userId = String(authData?.record_id || '');
  const siteId = String(authData?.hive_site_id || '');
  if (!userId || !siteId) return reply('error', 'Sign in again.', 403);

  const body = await request.json().catch(() => ({}));
  const appType = String(body.appType ?? '');
  const installedVersion = String(body.version ?? '').trim();
  const deviceImei = cleanText(body.deviceImei, 64);
  const installedBuiltAt = normalizeBuildTime(body.buildTime);   // the build time the app carries, e.g. 2026-06-17 14:24:00
  if (!isKnownAppType(appType)) return reply('error', 'Unknown app type.', 400);
  if (!isValidVersion(installedVersion)) return reply('error', 'Unknown app version.', 400);
  if (body.buildTime && !installedBuiltAt) return reply('error', 'The build time must look like 2026-06-17 14:24:00.', 400);
  if (deviceImei && !isValidImei(deviceImei)) return reply('error', 'The device IMEI looks wrong.', 400);

  let conn;
  try {
    conn = await connectGuardianDb();
    const [activeReleases] = await conn.execute(
      "SELECT record_id, app_type, version, built_at, status, signature_sha256, release_notes FROM apk_releases WHERE hive_site_id = ? AND app_type = ? AND status = 'active'", [siteId, appType]);
    const latestRelease = pickLatestActiveRelease(activeReleases, appType);
    const state = judgeInstalledBuild(installedBuiltAt, latestRelease);

    const [roleRows] = await conn.execute('SELECT role_name FROM system_roles WHERE record_id = ? AND hive_site_id = ?', [String(authData?.user_role || ''), siteId]);
    await conn.execute(
      `INSERT INTO apk_app_users (record_id, hive_site_id, hive_site_name, user_id, user_name, user_role_name, app_type, installed_version, installed_built_at, device_type, device_imei, is_up_to_date, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE user_name = VALUES(user_name), user_role_name = VALUES(user_role_name), installed_version = VALUES(installed_version), installed_built_at = VALUES(installed_built_at),
         device_type = VALUES(device_type), device_imei = VALUES(device_imei), is_up_to_date = VALUES(is_up_to_date), last_seen_at = NOW()`,
      [randomBytes(8).toString('hex'), siteId, String(authData?.hive_site_name || ''), userId, cleanText(authData?.name, 190), roleRows[0]?.role_name || null,
        appType, installedVersion, installedBuiltAt, cleanText(body.deviceType, 100), deviceImei, upToDateFlagFor(state)]);

    const [[appUserRow]] = await conn.execute('SELECT status FROM apk_app_users WHERE hive_site_id = ? AND user_id = ? AND app_type = ?', [siteId, userId, appType]);
    const isActive = appUserRow.status === 'active';

    const downloadUrl = new URL('./releases', request.url);
    if (latestRelease) downloadUrl.searchParams.set('download', latestRelease.record_id);
    return reply('success', 'ok', 200, {
      isActive,   // false means an administrator switched this person off; the phone should stop them using the app
      isUpToDate: state === 'up_to_date' ? true : state === 'needs_update' ? false : null,
      state,
      latest: isActive && latestRelease ? {
        version: latestRelease.version, signature: latestRelease.built_at, checksum: latestRelease.signature_sha256, releaseNotes: latestRelease.release_notes,
        downloadPath: downloadUrl.pathname + downloadUrl.search,   // added after the app's own address (including /svmt); downloaded with the same sign-in token
      } : null,
    });
  } catch (err) {
    console.error('App check-in failed:', err.message);
    return reply('error', 'Could not record the check-in.', 500);
  } finally {
    if (conn) await conn.end();
  }
}
