// Tries to open a TCP connection to one of the tenant's own servers, from the Guardian app.
// The address always comes from the server record, never from the request.
import { connectDB } from '../../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { pickProbeHost, probePort } from '../portProbe';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'update', role: 'manage_servers', authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    const body = await request.json();
    const port = Number(body.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return reply('error', 'Enter a port from 1 to 65535.', 400);

    conn = await connectDB();
    const [serverRows] = await conn.execute('SELECT ip_address, app_url FROM servers WHERE record_id = ? AND hive_site_id <=> ?',
      [String(body.serverId || ''), authData?.hive_site_id ?? null]);
    if (!serverRows.length) return reply('error', 'Server not found.', 404);

    const host = pickProbeHost(serverRows[0]);
    if (!host) return reply('error', 'Add an IP address or domain under Edit server first.', 400);

    const result = await probePort(host, port);
    if (result.error) return reply('error', result.error, 400);
    return reply('success', result.text, 200, { isOpen: result.isOpen, host, port });
  } catch (err) {
    console.error('Port test failed:', err.message);
    return reply('error', 'Could not run the test.', 500);
  } finally {
    if (conn) await conn.end();
  }
}
