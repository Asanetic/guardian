// ALERTS: emails the people on the notification list when a server or a web app stops answering, and again when it is back.
//
// Every check (a server pull, or a web app address check) reports its result here. To avoid false alarms and
// repeat emails:
//   * a problem email is sent only after several failed checks in a row (a single hiccup is ignored),
//   * only ONE problem email is sent per outage, a reminder every few hours while it stays down, and ONE "back again" email when it recovers,
//   * a check that "answered, but with a warning" (for example a wrong key or a missing page) is a settings matter,
//     not an outage, so it neither raises nor clears an alert.
import { randomBytes } from 'crypto';
import { mosySendEmail } from '../../apiUtils/dataControl/send-gmail';

export const failedChecksBeforeAlert = 2;
const reminderEveryHours = 3;          // while a problem lasts, remind the list this often
const maxFailedChecksCounted = 1000;   // the count only needs to pass the limit above; a cap keeps it from growing for weeks
const subjectPrefix = '[Guardian]';
const kindLabels = { server: 'Server', app: 'Web app' };

const makeRecordId = () => randomBytes(8).toString('hex');
const formatTime = (date) => date.toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', dateStyle: 'medium', timeStyle: 'short' });

// Sends one email to every active person on the list, and writes what happened in the notification log. Never throws.
export async function notifyRecipients(conn, { siteId, kind, targetName, subject, body, onlyRecipientId = null }) {
  try {
    const recipientQuery = onlyRecipientId
      ? ['SELECT email FROM notification_recipients WHERE hive_site_id = ? AND record_id = ?', [siteId, onlyRecipientId]]
      : ['SELECT email FROM notification_recipients WHERE hive_site_id = ? AND is_active = 1', [siteId]];
    const [recipientRows] = await conn.execute(...recipientQuery);

    let sentCount = 0;
    let failedCount = 0;
    for (const { email } of recipientRows) {
      const sendResult = await mosySendEmail(email, subject, body);
      if (sendResult?.status === 'success') sentCount++; else failedCount++;
    }
    const outcome = !recipientRows.length ? 'no_recipients' : failedCount ? (sentCount ? 'partly_sent' : 'failed') : 'sent';
    await conn.execute(
      'INSERT INTO notification_log (record_id, hive_site_id, kind, target_name, subject, outcome, sent_count, failed_count, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())',
      [makeRecordId(), siteId, kind, String(targetName || '').slice(0, 190), subject.slice(0, 250), outcome, sentCount, failedCount]);
    return { outcome, sentCount, failedCount };
  } catch (err) {
    console.error('Sending notifications failed:', err.message);
    return { outcome: 'failed', sentCount: 0, failedCount: 0 };
  }
}

const buildProblemEmail = ({ targetKind, targetName, detail }) => ({
  kind: `${targetKind}_down`,
  subject: `${subjectPrefix} PROBLEM: ${targetName} is not responding`,
  body: [
    `${kindLabels[targetKind]} "${targetName}" is not responding.`, '',
    `What Guardian saw: ${detail || 'No answer.'}`,
    `Noticed at: ${formatTime(new Date())}`, '',
    'Guardian keeps checking and will email you once when it is back.',
  ].join('\n'),
});

// 135 minutes -> "2 hours 15 minutes".
function describeDuration(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hoursText = hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '';
  const minutesText = minutes || !hours ? `${minutes} minute${minutes === 1 ? '' : 's'}` : '';
  return [hoursText, minutesText].filter(Boolean).join(' ');
}

const buildReminderEmail = ({ targetKind, targetName, detail }, minutesDown) => ({
  kind: `${targetKind}_reminder`,
  subject: `${subjectPrefix} STILL DOWN: ${targetName} (${describeDuration(minutesDown)})`,
  body: [
    `${kindLabels[targetKind]} "${targetName}" has still not recovered. It has been down for ${describeDuration(minutesDown)}.`, '',
    `What Guardian sees now: ${detail || 'No answer.'}`,
    `Checked at: ${formatTime(new Date())}`, '',
    `Guardian will remind you again in ${reminderEveryHours} hours, and email once when it is back.`,
  ].join('\n'),
});

const buildRecoveryEmail = ({ targetKind, targetName }, minutesDown) => ({
  kind: `${targetKind}_recovered`,
  subject: `${subjectPrefix} RECOVERED: ${targetName} is back`,
  body: [
    `${kindLabels[targetKind]} "${targetName}" is answering again.`, '',
    `It was not responding for about ${describeDuration(minutesDown)}.`,
    `Back at: ${formatTime(new Date())}`,
  ].join('\n'),
});

// While an outage lasts, emails a reminder once every few hours. Only the check that moves the "last emailed" time forward sends it.
async function sendReminderIfDue(conn, check) {
  const [claim] = await conn.execute(
    `UPDATE alert_states SET last_notified_at = NOW()
     WHERE target_kind = ? AND target_id = ? AND is_alerting = 1
       AND TIMESTAMPDIFF(MINUTE, COALESCE(last_notified_at, problem_started_at), NOW()) >= ?`,
    [check.targetKind, check.targetId, reminderEveryHours * 60]);
  if (!claim.affectedRows) return;

  const [[stateRow]] = await conn.execute('SELECT TIMESTAMPDIFF(MINUTE, problem_started_at, NOW()) AS minutes_down FROM alert_states WHERE target_kind = ? AND target_id = ?', [check.targetKind, check.targetId]);
  const email = buildReminderEmail(check, Math.max(1, Number(stateRow.minutes_down) || 1));
  await notifyRecipients(conn, { siteId: check.siteId, kind: email.kind, targetName: check.targetName, subject: email.subject, body: email.body });
}

// Counts one more failed check. When enough fail in a row, claims the outage and sends the problem email once;
// after that, sends a reminder every few hours until it recovers.
async function handleFailure(conn, check) {
  await conn.execute(
    'UPDATE alert_states SET failed_checks_in_row = LEAST(failed_checks_in_row + 1, ?), updated_at = NOW() WHERE target_kind = ? AND target_id = ?',
    [maxFailedChecksCounted, check.targetKind, check.targetId]);
  const [[stateRow]] = await conn.execute('SELECT failed_checks_in_row FROM alert_states WHERE target_kind = ? AND target_id = ?', [check.targetKind, check.targetId]);
  if (stateRow.failed_checks_in_row < failedChecksBeforeAlert) return;

  // Only the check that flips "alerting" from 0 to 1 sends the email, so two checks at once never send it twice.
  const [claim] = await conn.execute(
    'UPDATE alert_states SET is_alerting = 1, problem_started_at = NOW(), last_notified_at = NOW() WHERE target_kind = ? AND target_id = ? AND is_alerting = 0', [check.targetKind, check.targetId]);
  if (!claim.affectedRows) return sendReminderIfDue(conn, check);
  const email = buildProblemEmail(check);
  await notifyRecipients(conn, { siteId: check.siteId, kind: email.kind, targetName: check.targetName, subject: email.subject, body: email.body });
}

// A good check ends any outage (and sends the "back again" email once), and resets the failure count.
async function handleSuccess(conn, check) {
  const [[stateRow]] = await conn.execute(
    'SELECT is_alerting, failed_checks_in_row, TIMESTAMPDIFF(MINUTE, problem_started_at, NOW()) AS minutes_down FROM alert_states WHERE target_kind = ? AND target_id = ?',
    [check.targetKind, check.targetId]);
  if (!Number(stateRow.is_alerting) && !stateRow.failed_checks_in_row) return;

  const [claim] = await conn.execute(
    'UPDATE alert_states SET is_alerting = 0, failed_checks_in_row = 0, updated_at = NOW() WHERE target_kind = ? AND target_id = ? AND (is_alerting = 1 OR failed_checks_in_row > 0)',
    [check.targetKind, check.targetId]);
  if (!claim.affectedRows || !Number(stateRow.is_alerting)) return;
  const email = buildRecoveryEmail(check, Math.max(1, Number(stateRow.minutes_down) || 1));
  await notifyRecipients(conn, { siteId: check.siteId, kind: email.kind, targetName: check.targetName, subject: email.subject, body: email.body });
}

// Called after every check.
//   check: { siteId, targetKind: 'server' | 'app', targetId, targetName, outcome: 'up' | 'warn' | 'down', detail }
// Never throws, so a problem with alerts can never break a check.
export async function recordCheckResult(conn, check) {
  try {
    if (check.outcome === 'warn') return;
    await conn.execute(
      'INSERT IGNORE INTO alert_states (target_kind, target_id, hive_site_id, failed_checks_in_row, is_alerting) VALUES (?, ?, ?, 0, 0)',
      [check.targetKind, check.targetId, check.siteId]);
    if (check.outcome === 'down') await handleFailure(conn, check);
    else await handleSuccess(conn, check);
  } catch (err) {
    console.error('Alert check failed:', err.message);
  }
}
