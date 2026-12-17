// Private file storage of the logged-in tenant. Files live outside public/ and are only served to a logged-in tenant member.
import { randomBytes } from 'crypto';
import path from 'path';
import { mkdir, writeFile, readFile, unlink } from 'fs/promises';
import { connectDB } from '../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

const maxFileBytes = 25 * 1024 * 1024;
const allowedExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'json', 'md', 'zip', 'sql', 'log']);
const storageDir = () => path.join(process.cwd(), 'storage', 'guardian-files');
// Display name from the user: no folders or control characters, and it always ends with the file's real extension.
function buildFileName(typedName, realExtension) {
  const cleaned = path.basename(String(typedName ?? '').replace(/\\/g, '/')).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 240);
  const baseName = cleaned.toLowerCase().endsWith(`.${realExtension}`) ? cleaned.slice(0, -(realExtension.length + 1)) : cleaned;
  return baseName ? `${baseName}.${realExtension}` : '';
}
const cleanDescription = (value) => String(value ?? '').trim().slice(0, 2000) || null;
const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'guardian_files', source: 'guardian_files', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectDB();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '', userLabel: authData?.name || authData?.email || '' });
  } catch (err) {
    console.error(`Files ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

// List, or with ?download=recordId the file itself.
export async function GET(request) {
  return withTenant(request, 'select', 'view_guardian_files', async (conn, tenant) => {
    const downloadId = new URL(request.url).searchParams.get('download');
    if (downloadId) {
      const [fileRows] = await conn.execute('SELECT file_name, stored_name FROM guardian_files WHERE record_id = ? AND hive_site_id = ?', [downloadId, tenant.siteId]);
      if (!fileRows.length) return reply('error', 'File not found.', 404);
      let fileBytes;
      try {
        fileBytes = await readFile(path.join(storageDir(), path.basename(fileRows[0].stored_name)));
      } catch {
        return reply('error', 'The file is missing on the server.', 404);
      }
      return new Response(fileBytes, { headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileRows[0].file_name)}`,
        'X-Content-Type-Options': 'nosniff',
      } });
    }
    const [fileRows] = await conn.execute(
      'SELECT record_id, file_name, description, size_bytes, uploaded_by, created_at FROM guardian_files WHERE hive_site_id = ? ORDER BY created_at DESC LIMIT 500', [tenant.siteId]);
    return reply('success', 'ok', 200, { data: fileRows });
  });
}

// multipart body: `file`, optional `name` and `description`.
export async function POST(request) {
  return withTenant(request, 'create', 'manage_guardian_files', async (conn, tenant) => {
    const formData = await request.formData();
    const uploaded = formData.get('file');
    if (!uploaded || typeof uploaded === 'string' || !uploaded.size) return reply('error', 'Choose a file.', 400);
    if (uploaded.size > maxFileBytes) return reply('error', 'A file can be at most 25 MB.', 400);

    const extension = path.extname(String(uploaded.name)).slice(1).toLowerCase();
    if (!allowedExtensions.has(extension)) return reply('error', `.${extension || 'this'} files are not allowed.`, 400);
    const fileName = buildFileName(formData.get('name') || path.basename(String(uploaded.name).replace(/\\/g, '/')), extension);
    if (!fileName) return reply('error', 'Enter a file name.', 400);

    const recordId = randomBytes(8).toString('hex');
    const storedName = `${recordId}.${extension}`;
    await mkdir(storageDir(), { recursive: true });
    await writeFile(path.join(storageDir(), storedName), Buffer.from(await uploaded.arrayBuffer()));
    try {
      await conn.execute(
        'INSERT INTO guardian_files (record_id, hive_site_id, hive_site_name, file_name, description, stored_name, size_bytes, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())',
        [recordId, tenant.siteId, tenant.siteName, fileName, cleanDescription(formData.get('description')), storedName, uploaded.size, String(tenant.userLabel).slice(0, 190)]);
    } catch (err) {
      await unlink(path.join(storageDir(), storedName)).catch(() => {});
      throw err;
    }
    return reply('success', 'Uploaded.', 200, { recordId });
  });
}

// Renames a file and edits its description.
export async function PUT(request) {
  return withTenant(request, 'update', 'manage_guardian_files', async (conn, tenant) => {
    const body = await request.json();
    const [fileRows] = await conn.execute('SELECT stored_name FROM guardian_files WHERE record_id = ? AND hive_site_id = ?', [String(body.recordId ?? ''), tenant.siteId]);
    if (!fileRows.length) return reply('error', 'File not found.', 404);
    const fileName = buildFileName(body.name, path.extname(fileRows[0].stored_name).slice(1));
    if (!fileName) return reply('error', 'Enter a file name.', 400);
    await conn.execute('UPDATE guardian_files SET file_name = ?, description = ? WHERE record_id = ? AND hive_site_id = ?',
      [fileName, cleanDescription(body.description), String(body.recordId), tenant.siteId]);
    return reply('success', 'Saved.');
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_guardian_files', async (conn, tenant) => {
    const { recordId } = await request.json();
    const [fileRows] = await conn.execute('SELECT stored_name FROM guardian_files WHERE record_id = ? AND hive_site_id = ?', [String(recordId ?? ''), tenant.siteId]);
    if (!fileRows.length) return reply('error', 'File not found.', 404);
    await conn.execute('DELETE FROM guardian_files WHERE record_id = ? AND hive_site_id = ?', [String(recordId), tenant.siteId]);
    await unlink(path.join(storageDir(), path.basename(fileRows[0].stored_name))).catch(() => {});
    return reply('success', 'Deleted.');
  });
}
