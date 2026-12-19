// Keeps the Allowed IPs list in step with the firewall (UFW) rules your servers report. Nobody edits the list by hand.
//
// If a server's firewall only lets certain addresses reach SSH (port 22), those addresses are the people who are
// expected to sign in, so they are listed as Active. When a firewall rule is taken away, the address is NOT deleted:
// it stays on the list as Removed, with the date, so you keep the history. If the rule comes back it is Active again.
// Only exact addresses are used: "Anywhere" and address ranges are skipped, and rules for other ports (such as a
// database port) are ignored, because an address allowed to reach a database is not necessarily allowed to sign in.
// Rows that were put in the table by hand before this existed (added_from is empty) are left exactly as they are.
import { randomBytes } from 'crypto';
import { isIP } from 'net';

export const firewallSource = 'firewall';
const recentSignInDays = 2;   // sign-ins saved this recently are re-marked so the Security section is right straight away
const maxLabelLength = 100;

const isSshPort = (portText) => /^(22|OpenSSH)(\/(tcp|udp))?$/i.test(portText.trim());

// One firewall line looks like "22/tcp|102.210.221.118   # Head office". Returns { ipAddress, comment } or null if it is not a single-address SSH rule.
function readSshRule(ruleLine) {
  const [portText = '', whoText = ''] = ruleLine.split('|');
  if (!isSshPort(portText)) return null;
  const [addressPart, ...commentParts] = whoText.split('#');
  const ipAddress = addressPart.trim().split(/\s+/)[0].replace(/\/(32|128)$/, '');
  return isIP(ipAddress) ? { ipAddress, comment: commentParts.join('#').trim() } : null;
}

// Every address the firewalls allow to SSH in, and which servers allow it, from the latest rules each server reported.
// canJudgeRemovals is false when some server's firewall is off or unreadable: its rules are unknown, so nothing may be marked Removed.
async function readFirewallAddresses(conn, siteId) {
  const [checkRows] = await conn.execute(
    `SELECT c.server_id, c.check_key, c.value, c.detail, s.name AS server_name FROM server_checks c JOIN servers s ON s.record_id = c.server_id
     WHERE c.hive_site_id = ? AND c.check_key IN ('ufw_rules', 'ufw_status')`, [siteId]);

  const addressMap = new Map();   // ip -> { serverNames, comment }
  for (const { check_key: checkKey, detail, server_name: serverName } of checkRows) {
    if (checkKey !== 'ufw_rules') continue;
    for (const ruleLine of String(detail || '').split('\n')) {
      const rule = readSshRule(ruleLine);
      if (!rule) continue;
      const known = addressMap.get(rule.ipAddress) || { serverNames: [], comment: '' };
      if (!known.serverNames.includes(serverName)) known.serverNames.push(serverName);
      known.comment = known.comment || rule.comment;
      addressMap.set(rule.ipAddress, known);
    }
  }
  const canJudgeRemovals = checkRows.length > 0 && checkRows.filter((row) => row.check_key === 'ufw_status').every((row) => row.value === 'Active');
  return { addressMap, canJudgeRemovals };
}

const buildLabel = ({ serverNames, comment }) =>
  (comment ? `${comment} (firewall)` : `Firewall: SSH allowed on ${serverNames.join(', ')}`).slice(0, maxLabelLength);

async function remarkRecentSignIns(conn, siteId, ipAddresses, isAllowed) {
  if (!ipAddresses.length) return;
  await conn.execute(
    `UPDATE login_events SET is_whitelisted = ? WHERE hive_site_id = ? AND happened_at > NOW() - INTERVAL ? DAY AND ip_address IN (${ipAddresses.map(() => '?').join(',')})`,
    [isAllowed ? 1 : 0, siteId, recentSignInDays, ...ipAddresses]);
}

// Adds new addresses, brings back ones whose rule returned, and marks ones whose rule is gone as Removed.
export async function syncFirewallIps(conn, siteId, siteName) {
  const { addressMap, canJudgeRemovals } = await readFirewallAddresses(conn, siteId);
  const [existingRows] = await conn.execute('SELECT record_id, ip_address, label, added_from, is_active FROM ip_whitelist WHERE hive_site_id = ?', [siteId]);
  const existingByIp = new Map(existingRows.map((row) => [row.ip_address, row]));

  const nowAllowed = [];
  for (const [ipAddress, details] of addressMap) {
    const existing = existingByIp.get(ipAddress);
    const label = buildLabel(details);
    if (!existing) {
      await conn.execute(
        'INSERT INTO ip_whitelist (record_id, ip_address, label, is_active, added_from, created_at, hive_site_id, hive_site_name) VALUES (?, ?, ?, 1, ?, NOW(), ?, ?)',
        [randomBytes(8).toString('hex'), ipAddress, label, firewallSource, siteId, siteName]);
      nowAllowed.push(ipAddress);
    } else if (existing.added_from === firewallSource && (existing.label !== label || !Number(existing.is_active))) {
      await conn.execute('UPDATE ip_whitelist SET label = ?, is_active = 1, removed_at = NULL, updated_at = NOW() WHERE record_id = ?', [label, existing.record_id]);
      if (!Number(existing.is_active)) nowAllowed.push(ipAddress);
    }
  }

  const nowRemoved = [];
  if (canJudgeRemovals) {
    const goneRows = existingRows.filter((row) => row.added_from === firewallSource && Number(row.is_active) && !addressMap.has(row.ip_address));
    for (const goneRow of goneRows) {
      await conn.execute('UPDATE ip_whitelist SET is_active = 0, removed_at = NOW(), updated_at = NOW() WHERE record_id = ?', [goneRow.record_id]);
      nowRemoved.push(goneRow.ip_address);
    }
  }

  await remarkRecentSignIns(conn, siteId, nowAllowed, true);
  await remarkRecentSignIns(conn, siteId, nowRemoved, false);
}
