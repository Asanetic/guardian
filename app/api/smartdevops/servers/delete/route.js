// Deletes one server of the logged-in tenant, with the data its agent collected.
import { connectDB } from '../../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { linkedDataDeletes } from './deleteStatements';


export async function POST(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });

  const access = validateRoleAccess({ table: 'servers', source: 'servers', action: 'delete', role: 'manage_servers', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  let conn;
  try {
    const serverId = String((await request.json()).serverId || '');
    conn = await connectDB();
    await conn.beginTransaction();
    // Ownership first: nothing is touched unless the server belongs to this tenant.
    const scope = [serverId, authData?.hive_site_id ?? null];
    const [ownedRows] = await conn.execute('SELECT record_id FROM servers WHERE record_id = ? AND hive_site_id <=> ? FOR UPDATE', scope);
    if (!ownedRows.length) {
      await conn.rollback();
      return Response.json({ status: 'error', message: 'Server not found' }, { status: 404 });
    }
    for (const statement of linkedDataDeletes) {
      await conn.execute(statement, Array(statement.split('?').length - 1).fill(serverId));
    }
    await conn.execute('DELETE FROM servers WHERE record_id = ? AND hive_site_id <=> ?', scope);
    await conn.commit();
    return Response.json({ status: 'success' });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    console.error('Server delete failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not delete the server' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
