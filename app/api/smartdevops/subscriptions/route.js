// Subscriptions (provider, service, plan, what it does) of the logged-in tenant.
import { randomBytes } from 'crypto';
import { connectDB } from '../../apiUtils/dataControl/conn';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'subscriptions', source: 'subscriptions', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectDB();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '' });
  } catch (err) {
    console.error(`Subscriptions ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_subscriptions', async (conn, tenant) => {
    const [subscriptionRows] = await conn.execute(
      'SELECT record_id, provider, service, plan_name, description FROM subscriptions WHERE hive_site_id = ? ORDER BY provider, service LIMIT 500', [tenant.siteId]);
    return reply('success', 'ok', 200, { data: subscriptionRows });
  });
}

// Creates a subscription, or updates it when recordId is given.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_subscriptions', async (conn, tenant) => {
    const body = await request.json();
    const recordId = cleanText(body.recordId, 50);
    const provider = cleanText(body.provider, 100);
    const service = cleanText(body.service, 100);
    if (!provider || !service) return reply('error', 'Provider and service are required.', 400);
    const values = [provider, service, cleanText(body.plan_name, 100) || null, cleanText(body.description, 2000) || null];

    if (recordId) {
      const [result] = await conn.execute(
        'UPDATE subscriptions SET provider = ?, service = ?, plan_name = ?, description = ?, updated_at = NOW() WHERE record_id = ? AND hive_site_id = ?',
        [...values, recordId, tenant.siteId]);
      if (!result.affectedRows) return reply('error', 'Subscription not found.', 404);
      return reply('success', 'Saved.', 200, { recordId });
    }

    const newRecordId = randomBytes(8).toString('hex');
    await conn.execute(
      'INSERT INTO subscriptions (provider, service, plan_name, description, record_id, hive_site_id, hive_site_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
      [...values, newRecordId, tenant.siteId, tenant.siteName]);
    return reply('success', 'Saved.', 200, { recordId: newRecordId });
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_subscriptions', async (conn, tenant) => {
    const { recordId } = await request.json();
    const [result] = await conn.execute('DELETE FROM subscriptions WHERE record_id = ? AND hive_site_id = ?', [cleanText(recordId, 50), tenant.siteId]);
    if (!result.affectedRows) return reply('error', 'Subscription not found.', 404);
    return reply('success', 'Deleted.');
  });
}
