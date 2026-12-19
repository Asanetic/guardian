// Users of the logged-in tenant for Guardian: list them, add a new one, or change an existing one.
// Only safe columns are ever returned (never the password). Every query is limited to the user's own tenant.
//
// Note: the app's sign-in compares the password exactly as stored, so the password is stored the same way
// the existing "System users" page stores it. Hashing it here would stop the user from signing in.
import { connectGuardianDb } from '../guardianDb';
import { magicRandomStr } from '../../apiUtils/dataControl/dataUtils';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

const minimumPasswordLength = 6;

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'system_users', source: 'system_users', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '' });
  } catch (err) {
    console.error(`Guardian users ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_system_users', async (conn, tenant) => {
    const [userRows] = await conn.execute(
      'SELECT primkey, record_id, name, email, tel, user_role, account_status FROM system_users WHERE hive_site_id = ? ORDER BY name LIMIT 500', [tenant.siteId]);
    const [roleRows] = await conn.execute('SELECT record_id, role_name FROM system_roles WHERE hive_site_id = ? ORDER BY role_name', [tenant.siteId]);
    return reply('success', 'ok', 200, { data: userRows, roles: roleRows });
  });
}

// Checks the form fields and returns a plain-words problem, or '' when everything is fine.
async function findProblem(conn, tenant, fields, existingRecordId) {
  if (!fields.name) return 'Enter the name.';
  if (!fields.email) return 'Enter the username or email the person will sign in with.';
  if (!existingRecordId && fields.password.length < minimumPasswordLength) return `Choose a password of at least ${minimumPasswordLength} characters.`;
  if (existingRecordId && fields.password && fields.password.length < minimumPasswordLength) return `The new password must be at least ${minimumPasswordLength} characters.`;

  const [roleRows] = await conn.execute('SELECT 1 FROM system_roles WHERE record_id = ? AND hive_site_id = ?', [fields.userRole, tenant.siteId]);
  if (!roleRows.length) return 'Choose a role from the list.';

  // The sign-in name must be unique across the whole app, because people sign in with it alone.
  const [takenRows] = await conn.execute('SELECT 1 FROM system_users WHERE email = ? AND record_id <> ?', [fields.email, existingRecordId || '']);
  if (takenRows.length) return 'Someone already uses that username or email. Choose another.';
  return '';
}

// Adds a new user, or changes an existing one when recordId is given. An empty password keeps the current one.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_system_users', async (conn, tenant) => {
    const body = await request.json();
    const recordId = cleanText(body.recordId, 50);
    const fields = {
      name: cleanText(body.name, 190), email: cleanText(body.email, 190), tel: cleanText(body.tel, 50),
      userRole: cleanText(body.userRole, 100), password: String(body.password ?? ''),
    };
    const problem = await findProblem(conn, tenant, fields, recordId);
    if (problem) return reply('error', problem, 400);

    if (recordId) {
      const passwordPart = fields.password ? ', login_password = ?' : '';
      const passwordValue = fields.password ? [fields.password] : [];
      const [updateResult] = await conn.execute(
        `UPDATE system_users SET name = ?, email = ?, tel = ?, user_role = ?${passwordPart} WHERE record_id = ? AND hive_site_id = ?`,
        [fields.name, fields.email, fields.tel, fields.userRole, ...passwordValue, recordId, tenant.siteId]);
      if (!updateResult.affectedRows) return reply('error', 'User not found.', 404);
      return reply('success', 'Saved.');
    }

    // New users share their company's billing account, as the sign-in expects. Signing in without one fails the first time.
    const [billingRows] = await conn.execute("SELECT payment_account FROM system_users WHERE hive_site_id = ? AND payment_account <> '' LIMIT 1", [tenant.siteId]);
    const paymentAccount = billingRows[0]?.payment_account || null;

    // Columns the table requires but Guardian does not use are left empty.
    await conn.execute(
      `INSERT INTO system_users (record_id, name, email, tel, login_password, ref_id, regdate, user_no, user_pic, user_gender, last_seen, about,
         hive_site_id, hive_site_name, auth_token, token_status, token_expiring_in, project_id, project_name, user_role, account_status,
         company_id, company_name, clusters, regions, payment_account)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), '', '', '', '', '', ?, ?, '', '', '', '', '', ?, 'approved', '', '', '', '', ?)`,
      [magicRandomStr(7), fields.name, fields.email, fields.tel, fields.password, magicRandomStr(10), tenant.siteId, tenant.siteName, fields.userRole, paymentAccount]);
    return reply('success', 'User added.');
  });
}
