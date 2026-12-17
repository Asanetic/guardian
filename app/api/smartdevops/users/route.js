// Users of the logged-in tenant for the Guardian grid. Only safe columns are selected.
import { connectDB } from '../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return Response.json({ status: 'unauthorized', message: reason }, { status: 403 });
  const access = validateRoleAccess({ table: 'system_users', source: 'system_users', action: 'select', role: 'view_system_users', authData });
  if (!access.valid) return Response.json({ status: 'error', message: access.message }, { status: 403 });

  let conn;
  try {
    conn = await connectDB();
    const [userRows] = await conn.execute(
      'SELECT primkey, record_id, name, email, tel, user_role, account_status FROM system_users WHERE hive_site_id = ? ORDER BY name LIMIT 500',
      [authData?.hive_site_id || '']);
    return Response.json({ status: 'success', data: userRows });
  } catch (err) {
    console.error('Guardian users list failed:', err.message);
    return Response.json({ status: 'error', message: 'Could not load users.' }, { status: 500 });
  } finally {
    if (conn) await conn.end();
  }
}
