// The people who get an email when a server or web app has a problem, and a record of the emails that were sent.
import { randomBytes } from 'crypto';
import { connectGuardianDb } from '../guardianDb';
import { processAuthToken } from '../../auth/authManager';
import { validateRoleAccess } from '../../devops/validateRoleAccess';
import { notifyRecipients } from '../notify/alerts';

const logRows = 50;
const looksLikeEmail = (text) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

const reply = (status, message, httpStatus = 200, extra = {}) => Response.json({ status, message, ...extra }, { status: httpStatus });
const cleanText = (value, maxLength) => String(value ?? '').trim().slice(0, maxLength);

async function withTenant(request, action, role, handler) {
  const { valid, reason, data: authData } = processAuthToken(request);
  if (!valid) return reply('unauthorized', reason, 403);
  const access = validateRoleAccess({ table: 'notification_recipients', source: 'notification_recipients', action, role, authData });
  if (!access.valid) return reply('error', access.message, 403);

  let conn;
  try {
    conn = await connectGuardianDb();
    return await handler(conn, { siteId: authData?.hive_site_id || '', siteName: authData?.hive_site_name || '' });
  } catch (err) {
    console.error(`Notifications ${action} failed:`, err.message);
    return reply('error', 'Could not complete the request.', 500);
  } finally {
    if (conn) await conn.end();
  }
}

export async function GET(request) {
  return withTenant(request, 'select', 'view_notifications', async (conn, tenant) => {
    const [recipientRows] = await conn.execute(
      'SELECT record_id, name, email, is_active FROM notification_recipients WHERE hive_site_id = ? ORDER BY name, email LIMIT 500', [tenant.siteId]);
    const [logList] = await conn.execute(
      `SELECT record_id, kind, target_name, subject, outcome, sent_count, failed_count, sent_at FROM notification_log WHERE hive_site_id = ? ORDER BY sent_at DESC LIMIT ${logRows}`, [tenant.siteId]);
    return reply('success', 'ok', 200, { data: recipientRows, log: logList });
  });
}

// Adds a person, or changes one when recordId is given.
export async function POST(request) {
  return withTenant(request, 'update', 'manage_notifications', async (conn, tenant) => {
    const body = await request.json();
    const recordId = cleanText(body.recordId, 50);
    const email = cleanText(body.email, 190).toLowerCase();
    const isActive = body.isActive === false ? 0 : 1;
    if (!looksLikeEmail(email)) return reply('error', 'Enter a valid email address.', 400);

    const [sameEmailRows] = await conn.execute('SELECT 1 FROM notification_recipients WHERE hive_site_id = ? AND email = ? AND record_id <> ?', [tenant.siteId, email, recordId]);
    if (sameEmailRows.length) return reply('error', 'That email is already on the list.', 400);

    if (recordId) {
      const [updateResult] = await conn.execute('UPDATE notification_recipients SET name = ?, email = ?, is_active = ? WHERE record_id = ? AND hive_site_id = ?',
        [cleanText(body.name, 120) || null, email, isActive, recordId, tenant.siteId]);
      if (!updateResult.affectedRows) return reply('error', 'Person not found.', 404);
    } else {
      await conn.execute(
        'INSERT INTO notification_recipients (record_id, hive_site_id, hive_site_name, name, email, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())',
        [randomBytes(8).toString('hex'), tenant.siteId, tenant.siteName, cleanText(body.name, 120) || null, email, isActive]);
    }
    return reply('success', 'Saved.');
  });
}

// Sends a test email, to one person (recordId) or to everyone who is switched on.
export async function PUT(request) {
  return withTenant(request, 'update', 'manage_notifications', async (conn, tenant) => {
    const { recordId } = await request.json();
    const result = await notifyRecipients(conn, {
      siteId: tenant.siteId, kind: 'test', targetName: 'Test', onlyRecipientId: recordId ? String(recordId) : null,
      subject: '[Guardian] Test email', body: 'This is a test from Guardian. If you can read this, you will receive alerts when a server or web app has a problem.',
    });
    if (result.outcome === 'no_recipients') return reply('error', 'Nobody is switched on to receive emails. Add a person first.', 400);
    if (result.sentCount === 0) return reply('error', 'The email could not be sent. Ask your administrator to check the email settings of the app.', 500);
    return reply('success', `Test email sent to ${result.sentCount} ${result.sentCount === 1 ? 'person' : 'people'}.`);
  });
}

export async function DELETE(request) {
  return withTenant(request, 'delete', 'manage_notifications', async (conn, tenant) => {
    const { recordId } = await request.json();
    await conn.execute('DELETE FROM notification_recipients WHERE record_id = ? AND hive_site_id = ?', [String(recordId ?? ''), tenant.siteId]);
    return reply('success', 'Removed.');
  });
}
