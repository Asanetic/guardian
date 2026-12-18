// Saves a server's guardian URL and view key, then pulls once so the user sees whether it works.
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { encryptSecret, isAllowedPullUrl, pullColumns, pullServer } from '../../agent/pullServer';

const reply = (status, message, httpStatus = 200) => Response.json({ status, message }, { status: httpStatus });

// What the server page shows: the saved URL and whether a key exists. The key itself is never returned.
export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'select', role: 'view_servers', authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    const [serverRows] = await conn.execute('SELECT pull_url, pull_key FROM servers WHERE record_id = ? AND hive_site_id <=> ?',
      [new URL(request.url).searchParams.get('serverId') || '', authData?.hive_site_id ?? null]);
    if (!serverRows.length) return reply('error', 'Server not found', 404);
    return Response.json({ status: 'success', pullUrl: serverRows[0].pull_url || '', hasKey: Boolean(serverRows[0].pull_key) });
  } catch (err) {
    console.error('Pull settings read failed:', err.message);
    return reply('error', 'Could not load the connection settings.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'update', role: 'manage_servers', authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    const body = await request.json();
    const serverId = String(body.serverId || '');
    const pullUrl = String(body.pullUrl || '').trim().slice(0, 255);
    const viewKey = String(body.viewKey || '').trim();
    if (pullUrl && !isAllowedPullUrl(pullUrl)) return reply('error', 'The URL must start with https://', 400);
    if (viewKey.length > 100) return reply('error', 'The view key is too long', 400);

    conn = await connectGuardianDb();
    const scope = [serverId, authData?.hive_site_id ?? null];
    const [serverRows] = await conn.execute('SELECT pull_url, pull_key FROM servers WHERE record_id = ? AND hive_site_id <=> ?', scope);
    if (!serverRows.length) return reply('error', 'Server not found', 404);

    // An empty URL turns pulling off. An empty key keeps the saved one, but only for the same URL,
    // so a stored key can never be redirected to a new address.
    const isSameUrl = serverRows[0].pull_url === pullUrl;
    const storedKey = !pullUrl ? null : viewKey ? encryptSecret(viewKey) : isSameUrl ? serverRows[0].pull_key : null;
    if (pullUrl && !storedKey) return reply('error', 'Enter the view key for this URL', 400);

    await conn.execute('UPDATE servers SET pull_url = ?, pull_key = ? WHERE record_id = ? AND hive_site_id <=> ?', [pullUrl || null, storedKey, ...scope]);
    if (!pullUrl) return reply('success', 'Pulling is off for this server.');

    const [pullRows] = await conn.execute(`SELECT ${pullColumns} FROM servers WHERE record_id = ? AND hive_site_id <=> ?`, scope);
    const failureReason = await pullServer(conn, pullRows[0]);
    return failureReason ? reply('error', `Saved, but the test pull failed. ${failureReason}.`) : reply('success', 'Saved. The test pull worked.');
  } catch (err) {
    console.error('Pull settings failed:', err.message);
    return reply('error', 'Could not save the pull settings. Check the server logs.', 500);
  } finally {
    if (conn) await conn.end();
  }
}
