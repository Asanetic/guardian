// Allowed IP addresses of the logged-in tenant, read only. The list is built from the firewall (UFW) rules your
// servers report (see syncFirewallIps.js); nobody adds, edits or deletes addresses here. A sign-in to a server from an
// Active address is marked "Allowed" in the Security section; any other address is marked as not allowed.
import { connectGuardianDb } from '../guardianDb';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';
import { syncFirewallIps } from './syncFirewallIps';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

export async function GET(request) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'ip_whitelist', source: 'ip_whitelist', action: 'select', role: 'view_ip_whitelist', authData });
  if (!access.valid) return reply('error', access.message, 403);

  const siteId = authData?.hive_site_id || '';
  let conn;
  try {
    conn = await connectGuardianDb();
    await syncFirewallIps(conn, siteId, authData?.hive_site_name || '');   // so the list is already up to date the moment it is opened
    const [ipRows] = await conn.execute(
      `SELECT record_id, ip_address, label, is_active, added_from, created_at, removed_at FROM ip_whitelist
       WHERE hive_site_id = ? ORDER BY is_active DESC, label, ip_address LIMIT 1000`, [siteId]);
    return reply('success', 'ok', 200, { data: ipRows });
  } catch (err) {
    console.error('Allowed IPs read failed:', err.message);
    return reply('error', 'Could not load the allowed IPs.', 500);
  } finally {
    if (conn) await conn.end();
  }
}
