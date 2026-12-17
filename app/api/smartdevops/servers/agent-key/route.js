// Creates (or replaces) a server's agent key. Only the hash is stored; the key is returned once.
import { createHash, randomBytes } from 'crypto';
import { connectDB } from '../../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';

export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'update', role: 'manage_servers', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  let conn;
  try {
    const { serverId } = await request.json();
    const agentKey = randomBytes(32).toString('hex');
    conn = await connectDB();
    const [result] = await conn.execute(
      'UPDATE servers SET agent_key_hash = ? WHERE record_id = ? AND hive_site_id <=> ?',
      [createHash('sha256').update(agentKey).digest('hex'), String(serverId || ''), authData?.hive_site_id ?? null]);
    if (!result.affectedRows) return Response.json({ status: 'error', message: 'Server not found' }, { status: 404 });
    return Response.json({ status: 'success', agentKey });
  } catch (err) {
    console.error('Agent key creation failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not create the key' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
