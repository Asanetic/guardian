// APK releases of the logged-in tenant: upload a new app version, list them, download one, switch one on or off, delete one.
// The files are kept outside public/ and are only handed to a logged-in member of the same tenant.
import { createHash, randomBytes } from 'crypto';
import { inflateRawSync } from 'zlib';
import path from 'path';
import { mkdir, writeFile, readFile, unlink } from 'fs/promises';
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { isKnownAppType, isValidVersion, normalizeBuildTime, releaseStatuses } from '../appVersions';
import { inspectApk } from '../apkInspector';
import { refreshUpToDate } from '../refreshUpToDate';

const maxApkBytes = 150 * 1024 * 1024;
const zipFileStart = Buffer.from([0x50, 0x4b, 0x03, 0x04]);   // every APK is a zip file, and zip files start with "PK"
const storageDir = () => path.join(process.cwd(), 'storage', 'guardian-apks');

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanNotes = (value) => String(value ?? '').trim().slice(0, 4000) || null;

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'apk_releases', source: 'apk_releases', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '', userLabel: authData?.name || authData?.email || '' });
  } catch (err) {
    console.error(`APK releases ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

// The list, or with ?download=recordId the APK file itself.
export async function GET(request) {
  return withTenant(request, 'select', 'view_apk_releases', async (conn, tenant) => {
    const downloadId = new URL(request.url).searchParams.get('download');
    if (downloadId) {
      const [releaseRows] = await conn.execute('SELECT file_name, stored_name FROM apk_releases WHERE record_id = ? AND hive_site_id = ?', [downloadId, tenant.siteId]);
      if (!releaseRows.length) return reply('error', 'Release not found.', 404);
      let fileBytes;
      try {
        fileBytes = await readFile(path.join(storageDir(), path.basename(releaseRows[0].stored_name)));
      } catch {
        return reply('error', 'The file is missing on the server.', 404);
      }
      return new Response(fileBytes, { headers: {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(releaseRows[0].file_name)}`,
        'X-Content-Type-Options': 'nosniff',
      } });
    }
    const [releaseRows] = await conn.execute(
      `SELECT record_id, app_type, version, built_at, status, signature_sha256, file_name, size_bytes, release_notes, uploaded_by, created_at
       FROM apk_releases WHERE hive_site_id = ? ORDER BY created_at DESC LIMIT 500`, [tenant.siteId]);
    return reply('success', 'ok', 200, { data: releaseRows });
  });
}

// Reads the app's own version and build time from inside the APK. Returns {} when the file cannot be read, so the typed values are used.
async function readApkDetails(fileBytes, fileName) {
  try {
    return await inspectApk({
      readBytes: async (start, end) => new Uint8Array(fileBytes.subarray(start, end)),
      fileSize: fileBytes.length,
      inflateRaw: (packedBytes) => new Uint8Array(inflateRawSync(packedBytes)),
      fileName,
    });
  } catch {
    return {};
  }
}

// multipart body: file, appType, status, releaseNotes, and optionally version and buildTime.
// Version and build time ("signature") are read from the APK itself; what the person typed on the form wins if it is given.
export async function POST(request) {
  return withTenant(request, 'create', 'manage_apk_releases', async (conn, tenant) => {
    const formData = await request.formData();
    const uploaded = formData.get('file');
    const appType = String(formData.get('appType') ?? '');
    const status = String(formData.get('status') ?? 'active');

    if (!uploaded || typeof uploaded === 'string' || !uploaded.size) return reply('error', 'Choose the APK file.', 400);
    if (uploaded.size > maxApkBytes) return reply('error', 'An APK can be at most 150 MB.', 400);
    if (path.extname(String(uploaded.name)).toLowerCase() !== '.apk') return reply('error', 'Only .apk files can be uploaded here.', 400);
    if (!isKnownAppType(appType)) return reply('error', 'Choose which app this is for.', 400);
    if (!releaseStatuses.includes(status)) return reply('error', 'Choose active or inactive.', 400);

    const fileBytes = Buffer.from(await uploaded.arrayBuffer());
    if (!fileBytes.subarray(0, 4).equals(zipFileStart)) return reply('error', 'That file is not a real APK.', 400);

    const details = await readApkDetails(fileBytes, String(uploaded.name));
    const version = String(formData.get('version') || details.versionName || '').trim();
    const builtAt = normalizeBuildTime(formData.get('buildTime')) || details.builtAt || null;
    if (!isValidVersion(version)) return reply('error', 'The version could not be read from the APK. Enter it, for example 1.4.0.', 400);
    if (!builtAt) return reply('error', 'The build time could not be read from the APK. Enter it, for example 2026-06-17 14:24:00.', 400);

    // The same version can be uploaded again as long as it was built at a different time.
    const [sameBuildRows] = await conn.execute('SELECT 1 FROM apk_releases WHERE hive_site_id = ? AND app_type = ? AND built_at = ?', [tenant.siteId, appType, builtAt]);
    if (sameBuildRows.length) return reply('error', `A build made at ${builtAt} was already uploaded for this app.`, 400);

    // The checksum is the file's SHA-256 fingerprint. A phone or a person can compare it to prove the file was not changed.
    const checksum = createHash('sha256').update(fileBytes).digest('hex');
    const recordId = randomBytes(8).toString('hex');
    const storedName = `${recordId}.apk`;
    const displayName = path.basename(String(uploaded.name).replace(/\\/g, '/')).replace(/[\u0000-\u001f]/g, '').slice(0, 240);

    await mkdir(storageDir(), { recursive: true });
    await writeFile(path.join(storageDir(), storedName), fileBytes);
    try {
      await conn.execute(
        `INSERT INTO apk_releases (record_id, hive_site_id, hive_site_name, app_type, version, built_at, status, signature_sha256, file_name, stored_name, size_bytes, release_notes, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [recordId, tenant.siteId, tenant.siteName, appType, version, builtAt, status, checksum, displayName, storedName, uploaded.size,
          cleanNotes(formData.get('releaseNotes')), String(tenant.userLabel).slice(0, 190)]);
    } catch (err) {
      await unlink(path.join(storageDir(), storedName)).catch(() => {});
      throw err;
    }
    await refreshUpToDate(conn, tenant.siteId);   // a new active version can make people out of date
    return reply('success', 'Uploaded.', 200, { recordId, version, builtAt });
  });
}

// Switches a release active or inactive and edits its release notes.
export async function PUT(request) {
  return withTenant(request, 'update', 'manage_apk_releases', async (conn, tenant) => {
    const body = await request.json();
    const status = String(body.status ?? '');
    if (!releaseStatuses.includes(status)) return reply('error', 'Choose active or inactive.', 400);
    const [updateResult] = await conn.execute('UPDATE apk_releases SET status = ?, release_notes = ? WHERE record_id = ? AND hive_site_id = ?',
      [status, cleanNotes(body.releaseNotes), String(body.recordId ?? ''), tenant.siteId]);
    if (!updateResult.affectedRows) return reply('error', 'Release not found.', 404);
    await refreshUpToDate(conn, tenant.siteId);
    return reply('success', 'Saved.');
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_apk_releases', async (conn, tenant) => {
    const { recordId } = await request.json();
    const [releaseRows] = await conn.execute('SELECT stored_name FROM apk_releases WHERE record_id = ? AND hive_site_id = ?', [String(recordId ?? ''), tenant.siteId]);
    if (!releaseRows.length) return reply('error', 'Release not found.', 404);
    await conn.execute('DELETE FROM apk_releases WHERE record_id = ? AND hive_site_id = ?', [String(recordId), tenant.siteId]);
    await unlink(path.join(storageDir(), path.basename(releaseRows[0].stored_name))).catch(() => {});
    await refreshUpToDate(conn, tenant.siteId);
    return reply('success', 'Deleted.');
  });
}
