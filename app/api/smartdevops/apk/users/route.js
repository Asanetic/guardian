// App users: who uses which mobile app, on which phone, with which version, whether they are up to date,
// and whether their account is active. Rows are added automatically when a phone reports in (see ../check-in).
// Built for thousands of people: the list is searched and paged here, and the totals are counted by the database.
import { connectGuardianDb } from '../../guardianDb';
import { processAuthToken } from '../../../auth/authManager';
import { validateRoleAccess } from '../../../devops/validateRoleAccess';
import { isKnownAppType } from '../appVersions';

const defaultPageSize = 50;
const maxPageSize = 200;
const allowedFilters = ['all', 'updated', 'outdated', 'unknown', 'active', 'inactive'];

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'apk_app_users', source: 'apk_app_users', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '' });
  } catch (err) {
    console.error(`App users ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

// The extra "AND ..." conditions for the chosen filter, app and search words.
function buildConditions(searchParams) {
  const conditions = [];
  const values = [];
  const filter = allowedFilters.includes(searchParams.get('filter')) ? searchParams.get('filter') : 'all';
  const filterConditions = {
    updated: 'is_up_to_date = 1', outdated: 'is_up_to_date = 0', unknown: 'is_up_to_date IS NULL',
    active: "status = 'active'", inactive: "status = 'inactive'",
  };
  if (filterConditions[filter]) conditions.push(filterConditions[filter]);

  const appType = searchParams.get('appType');
  if (isKnownAppType(appType)) { conditions.push('app_type = ?'); values.push(appType); }

  const searchText = String(searchParams.get('search') ?? '').trim().slice(0, 100);
  if (searchText) {
    const likeText = `%${searchText.replace(/[\\%_]/g, '\\$&')}%`;
    conditions.push('(user_name LIKE ? OR user_role_name LIKE ? OR device_type LIKE ? OR device_imei LIKE ?)');
    values.push(likeText, likeText, likeText, likeText);
  }
  return { conditions, values };
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_apk_app_users', async (conn, tenant) => {
    const searchParams = new URL(request.url).searchParams;
    const pageSize = Math.min(maxPageSize, Math.max(1, Number(searchParams.get('pageSize')) || defaultPageSize));
    const requestedPage = Math.max(1, Number(searchParams.get('page')) || 1);
    const { conditions, values } = buildConditions(searchParams);
    const whereText = ['hive_site_id = ?', ...conditions].join(' AND ');

    const [[matchRow]] = await conn.execute(`SELECT COUNT(*) AS matching_count FROM apk_app_users WHERE ${whereText}`, [tenant.siteId, ...values]);
    const lastPage = Math.max(1, Math.ceil(matchRow.matching_count / pageSize));
    const page = Math.min(requestedPage, lastPage);

    // pageSize and the offset are whole numbers worked out above, so they are safe to write into the query.
    const [appUserRows] = await conn.query(
      `SELECT record_id, user_name, user_role_name, app_type, device_type, device_imei, installed_version, installed_built_at, is_up_to_date, last_seen_at, status
       FROM apk_app_users WHERE ${whereText} ORDER BY last_seen_at DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`, [tenant.siteId, ...values]);

    // Totals for the whole company (not just this page), counted per app so the summary can show each one.
    const [totalRows] = await conn.execute(
      `SELECT app_type, COUNT(*) AS total, SUM(is_up_to_date = 1) AS updated, SUM(is_up_to_date = 0) AS outdated, SUM(status = 'inactive') AS inactive
       FROM apk_app_users WHERE hive_site_id = ? GROUP BY app_type`, [tenant.siteId]);
    const totalsByApp = totalRows.map((row) => ({
      appType: row.app_type, total: Number(row.total), updated: Number(row.updated), outdated: Number(row.outdated), inactive: Number(row.inactive),
    }));

    return reply('success', 'ok', 200, { data: appUserRows, page, lastPage, matchingCount: matchRow.matching_count, pageSize, totalsByApp });
  });
}

// Switches a person's app access on or off. The phone is told on its next check-in.
export async function PUT(request) {
  return withTenant(request, 'update', 'manage_apk_app_users', async (conn, tenant) => {
    const body = await request.json();
    const status = String(body.status ?? '');
    if (!['active', 'inactive'].includes(status)) return reply('error', 'Choose active or inactive.', 400);
    const [updateResult] = await conn.execute('UPDATE apk_app_users SET status = ? WHERE record_id = ? AND hive_site_id = ?', [status, String(body.recordId ?? ''), tenant.siteId]);
    if (!updateResult.affectedRows) return reply('error', 'User not found.', 404);
    return reply('success', status === 'active' ? 'User activated.' : 'User deactivated.');
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_apk_app_users', async (conn, tenant) => {
    const { recordId } = await request.json();
    await conn.execute('DELETE FROM apk_app_users WHERE record_id = ? AND hive_site_id = ?', [String(recordId ?? ''), tenant.siteId]);
    return reply('success', 'Removed.');
  });
}
