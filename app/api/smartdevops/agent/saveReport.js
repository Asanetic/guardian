// SAVING A SERVER'S REPORT
//
// What this file does: takes the report a server's Guardian agent sent (CPU and memory, disks, sign-ins, blocked
// visitors, checks, database row counts) and stores it in the database, one table per kind of information.
//
// All of it is saved in one go: if any part fails, nothing from this report is kept (the "transaction" below).
// Everything the server sent is treated as untrusted: text is cut to a safe length and numbers are forced into a
// sensible range before they are stored.
//
// Used by: pullServer.js (the pull) and the older push endpoint (agent/report).
import { createHash, randomBytes } from 'crypto';
import { syncFirewallIps } from '../whitelist/syncFirewallIps';

/* ============================================================================================
   1. SMALL HELPERS for cleaning what the server sent
   ============================================================================================ */

const sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');
const makeRecordId = () => randomBytes(8).toString('hex');

// Text, cut to a maximum length (and an empty text if nothing was sent).
const cleanText = (value, maxLength) => String(value ?? '').slice(0, maxLength);

// A number between 0 and maxValue. Anything that is not a number becomes 0.
const cleanNumber = (value, maxValue = Number.MAX_SAFE_INTEGER) => {
  const parsedNumber = Number(value);
  return Number.isFinite(parsedNumber) ? Math.min(Math.max(parsedNumber, 0), maxValue) : 0;
};

// A whole number, for counts and sizes.
const cleanWholeNumber = (value, maxValue) => Math.floor(cleanNumber(value, maxValue));

// The list, but only if it really is a list, and never longer than maxItems.
const cleanList = (value, maxItems) => (Array.isArray(value) ? value.slice(0, maxItems) : []);

/* ============================================================================================
   2. DATABASE ROW COUNTS
   ============================================================================================ */

// Saves the row counts of one database, on the database profile saved in the app.
// The same database can be listed on two servers (primary and replica): counts from the primary server go in
// "row_count" and counts from the replica server go in "replica_row_count", so the two can be compared.
async function saveDatabaseCounts(conn, serverId, serverRow, countedDatabase) {
  const siteId = serverRow.hive_site_id || '';

  // FOR UPDATE: the primary and the replica may be saved at the same moment, so wait for each other.
  const [matchingProfiles] = await conn.execute(
    `SELECT record_id, server_id, UNIX_TIMESTAMP(checked_at) AS primary_counted, UNIX_TIMESTAMP(replica_checked_at) AS replica_counted
     FROM db_instances WHERE hive_site_id = ? AND engine = ? AND db_name = ? AND (server_id = ? OR replica_server_id = ?) FOR UPDATE`,
    [siteId, cleanText(countedDatabase.engine, 12), cleanText(countedDatabase.db_name, 100), serverId, serverId]);

  const countedAtSeconds = cleanWholeNumber(countedDatabase.counted_at);
  const maxTablesPerDatabase = 300;
  const tableCounts = cleanList(countedDatabase.tables, maxTablesPerDatabase)
    .map((table) => [cleanText(table.table_name, 64), cleanWholeNumber(table.row_count), table.size_bytes == null ? null : cleanWholeNumber(table.size_bytes, 1e15)]);
  const totalRows = tableCounts.reduce((sum, [, rowCount]) => sum + rowCount, 0);   // (size is the third value of each entry)

  for (const profile of matchingProfiles) {
    const isPrimaryServer = profile.server_id === serverId;

    if (isPrimaryServer && !countedDatabase.is_reachable) {
      await conn.execute('UPDATE db_instances SET is_reachable = 0 WHERE record_id = ?', [profile.record_id]);
    }

    // The agent repeats its last count between recounts, so only save a count that is newer than the one we have.
    const previousCountAt = Number((isPrimaryServer ? profile.primary_counted : profile.replica_counted) || 0);
    if (!countedDatabase.is_reachable || countedAtSeconds <= previousCountAt) continue;

    const countColumn = isPrimaryServer ? 'row_count' : 'replica_row_count';
    await saveTableCounts(conn, profile.record_id, countColumn, tableCounts, countedAtSeconds, serverRow);

    if (isPrimaryServer) {
      await conn.execute('UPDATE db_instances SET total_rows = ?, response_ms = ?, is_reachable = 1, checked_at = FROM_UNIXTIME(?) WHERE record_id = ?',
        [totalRows, cleanWholeNumber(countedDatabase.response_ms, 600000), countedAtSeconds, profile.record_id]);
    } else {
      await conn.execute('UPDATE db_instances SET replica_total_rows = ?, replica_checked_at = FROM_UNIXTIME(?) WHERE record_id = ?',
        [totalRows, countedAtSeconds, profile.record_id]);
    }
  }
}

// Writes the per-table counts of one database into the chosen column (primary or replica), then removes tables
// that no longer exist on either side.
async function saveTableCounts(conn, databaseProfileId, countColumn, tableCounts, countedAtSeconds, serverRow) {
  // Clear the old counts first, so a table that was dropped does not keep showing its last number.
  await conn.execute(`UPDATE db_table_stats SET ${countColumn} = NULL WHERE db_instance_id = ?`, [databaseProfileId]);

  // The size goes in the matching column: the primary's size or the replica's size (an older agent sends none, so it stays empty).
  const sizeColumn = countColumn === 'row_count' ? 'size_bytes' : 'replica_size_bytes';
  for (const [tableName, rowCount, sizeBytes] of tableCounts) {
    const [existingRows] = await conn.execute(
      'SELECT primkey FROM db_table_stats WHERE db_instance_id = ? AND table_name = ? LIMIT 1', [databaseProfileId, tableName]);
    if (existingRows.length) {
      await conn.execute(`UPDATE db_table_stats SET ${countColumn} = ?, ${sizeColumn} = ?, checked_at = FROM_UNIXTIME(?) WHERE primkey = ?`,
        [rowCount, sizeBytes, countedAtSeconds, existingRows[0].primkey]);
    } else {
      await conn.execute(
        `INSERT INTO db_table_stats (record_id, db_instance_id, table_name, ${countColumn}, ${sizeColumn}, checked_at, created_at, hive_site_id, hive_site_name)
         VALUES (?,?,?,?,?,FROM_UNIXTIME(?),NOW(),?,?)`,
        [makeRecordId(), databaseProfileId, tableName, rowCount, sizeBytes, countedAtSeconds, serverRow.hive_site_id || '', serverRow.hive_site_name || '']);
    }
  }

  await conn.execute('DELETE FROM db_table_stats WHERE db_instance_id = ? AND row_count IS NULL AND replica_row_count IS NULL', [databaseProfileId]);
}

/* ============================================================================================
   3. FILE AUDIT (the app no longer shows it, but it still saves it if the agent sends it)
   ============================================================================================ */

async function saveFileAudit(conn, serverId, serverRow, audit) {
  const tenantColumns = [serverRow.hive_site_id || '', serverRow.hive_site_name || ''];

  // How many files each folder holds. One snapshot an hour is enough, unless the numbers change.
  const maxFolders = 5;
  for (const folder of cleanList(audit.folders, maxFolders)) {
    if (folder.error) continue;
    const snapshotValues = [serverId, cleanText(folder.folder, 190), cleanWholeNumber(folder.file_count), cleanWholeNumber(folder.total_bytes)];
    const [sameSnapshotRows] = await conn.execute(
      `SELECT primkey FROM app_snapshots WHERE server_id = ? AND folder = ? AND file_count = ? AND total_bytes = ?
       AND recorded_at > NOW() - INTERVAL 1 HOUR LIMIT 1`, snapshotValues);
    if (!sameSnapshotRows.length) {
      await conn.execute(
        `INSERT INTO app_snapshots (record_id, server_id, folder, file_count, total_bytes, recorded_at, created_at, hive_site_id, hive_site_name)
         VALUES (?,?,?,?,?,NOW(),NOW(),?,?)`, [makeRecordId(), ...snapshotValues, ...tenantColumns]);
    }
  }

  // Files added, edited or deleted. The agent repeats recent changes in every report, so each is stored only once.
  const maxChanges = 200;
  for (const change of cleanList(audit.changes, maxChanges)) {
    const changeIdentity = [serverId, cleanText(change.path, 500), cleanText(change.change, 10), cleanWholeNumber(change.detected_at)];
    const [existingChangeRows] = await conn.execute(
      'SELECT primkey FROM file_changes WHERE server_id = ? AND file_path = ? AND change_type = ? AND detected_at = FROM_UNIXTIME(?) LIMIT 1', changeIdentity);
    if (!existingChangeRows.length) {
      await conn.execute(
        `INSERT INTO file_changes (record_id, server_id, file_path, change_type, detected_at, file_hash, created_at, hive_site_id, hive_site_name)
         VALUES (?,?,?,?,FROM_UNIXTIME(?),?,NOW(),?,?)`,
        [makeRecordId(), ...changeIdentity, cleanText(change.hash, 64) || null, ...tenantColumns]);
    }
  }
}

/* ============================================================================================
   4. THE SERVER'S OWN READINGS
   Each function below saves one part of the report. "receivedAt" is the time the report arrived.
   ============================================================================================ */

// CPU, memory, load and uptime: one new row per report, so charts can be drawn over time.
async function saveMetrics(conn, serverId, metrics, receivedAt, tenantColumns) {
  await conn.execute(
    `INSERT INTO server_metrics (record_id, server_id, cpu_percent, ram_percent, load_1m, uptime_seconds, recorded_at, created_at, hive_site_id, hive_site_name)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [makeRecordId(), serverId, cleanNumber(metrics.cpu_percent, 100), cleanNumber(metrics.ram_percent, 100),
      cleanNumber(metrics.load_1m, 9999), cleanWholeNumber(metrics.uptime_seconds), receivedAt, receivedAt, ...tenantColumns]);
}

// Free and total space of each disk: one new row per disk per report.
async function saveDisks(conn, serverId, diskList, receivedAt, tenantColumns) {
  const maxDisks = 20;
  for (const disk of cleanList(diskList, maxDisks)) {
    await conn.execute(
      `INSERT INTO server_disks (record_id, server_id, mount_point, total_bytes, free_bytes, recorded_at, created_at, hive_site_id, hive_site_name)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [makeRecordId(), serverId, cleanText(disk.mount_point, 100), cleanWholeNumber(disk.total_bytes),
        cleanWholeNumber(disk.free_bytes), receivedAt, receivedAt, ...tenantColumns]);
  }
}

// Sign-in attempts. Each attempt has a fingerprint ("event_hash"), so an attempt that appears in several reports is
// stored only once. "is_whitelisted" records whether the address was on the allowed list at that moment.
async function saveSignIns(conn, serverId, serverRow, signInList, receivedAt, tenantColumns) {
  const maxSignIns = 200;
  for (const signIn of cleanList(signInList, maxSignIns)) {
    const fingerprint = sha256([signIn.happened_at, signIn.username, signIn.ip_address, signIn.method, signIn.result, signIn.source_port].join('|'));
    await conn.execute(
      `INSERT IGNORE INTO login_events (record_id, server_id, username, ip_address, method, result, is_whitelisted, happened_at, event_hash, created_at, hive_site_id, hive_site_name)
       VALUES (?,?,?,?,?,?,
         EXISTS(SELECT 1 FROM ip_whitelist WHERE ip_address = ? AND is_active = 1 AND hive_site_id <=> ?),
         FROM_UNIXTIME(?),?,?,?,?)`,
      [makeRecordId(), serverId, cleanText(signIn.username, 64), cleanText(signIn.ip_address, 45), cleanText(signIn.method, 20),
        cleanText(signIn.result, 10), cleanText(signIn.ip_address, 45), serverRow.hive_site_id,
        cleanWholeNumber(signIn.happened_at), fingerprint, receivedAt, ...tenantColumns]);
  }
}

// Visitors the firewall blocked. The agent counts per hour, so a repeat of the same hour updates the existing row
// (keeping the higher count) instead of adding a new one.
async function saveBlockedConnections(conn, serverId, blockedList, receivedAt, tenantColumns) {
  const maxBlockedGroups = 200;
  for (const blocked of cleanList(blockedList, maxBlockedGroups)) {
    await conn.execute(
      `INSERT INTO port_events (record_id, server_id, port, protocol, source_ip, action, hits, period_start, last_seen_at, created_at, hive_site_id, hive_site_name)
       VALUES (?,?,?,?,?,?,?,FROM_UNIXTIME(?),FROM_UNIXTIME(?),?,?,?)
       ON DUPLICATE KEY UPDATE hits = GREATEST(hits, VALUES(hits)), last_seen_at = GREATEST(last_seen_at, VALUES(last_seen_at))`,
      [makeRecordId(), serverId, cleanWholeNumber(blocked.port, 65535), cleanText(blocked.protocol, 5),
        cleanText(blocked.source_ip, 45), cleanText(blocked.action, 10), cleanWholeNumber(blocked.hits),
        cleanWholeNumber(blocked.period_start), cleanWholeNumber(blocked.last_seen_at), receivedAt, ...tenantColumns]);
  }
}

// Named checks (firewall on or off, busiest programs, terminal screens...). Only the latest result of each check is
// kept: a new report replaces the old one.
async function saveChecks(conn, serverId, checkList, receivedAt, tenantColumns) {
  const maxChecks = 30;
  const maxDetailCharacters = 20000;
  for (const check of cleanList(checkList, maxChecks)) {
    const detailText = cleanText(check.detail, maxDetailCharacters);
    await conn.execute(
      `INSERT INTO server_checks (record_id, server_id, check_key, status, value, detail, detail_hash, checked_at, created_at, hive_site_id, hive_site_name)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE status = VALUES(status), value = VALUES(value), detail = VALUES(detail),
         detail_hash = VALUES(detail_hash), checked_at = VALUES(checked_at), updated_at = VALUES(checked_at)`,
      [makeRecordId(), serverId, cleanText(check.check_key, 50), cleanText(check.status, 20), cleanText(check.value, 255),
        detailText, sha256(detailText), receivedAt, receivedAt, ...tenantColumns]);
  }
}

/* ============================================================================================
   5. SAVING THE WHOLE REPORT
   ============================================================================================ */

// Runs one part of the save. If it fails, the error says which part, so a problem in the log is easy to find.
// The database's own message (and the start of the statement, without any values) is kept for the same reason.
async function runSaveStep(stepName, saveFunction) {
  try {
    await saveFunction();
  } catch (err) {
    const statementStart = err.sql ? ` [${String(err.sql).replace(/\s+/g, ' ').slice(0, 90)}]` : '';
    const stepError = new Error(`while saving ${stepName}: ${err.message}${statementStart}`);
    stepError.code = err.code;
    throw stepError;
  }
}

// Saves everything in one report. serverRow needs: hive_site_id, hive_site_name and received_at (the database's clock).
// If any part fails, the whole report is undone and the error is passed on.
export async function saveAgentReport(conn, serverId, serverRow, report) {
  try {
    const receivedAt = serverRow.received_at;
    const tenantColumns = [serverRow.hive_site_id, serverRow.hive_site_name];
    await conn.beginTransaction();

    // An agent that only counts databases sends no server readings.
    if (report.metrics) await runSaveStep('CPU and memory', () => saveMetrics(conn, serverId, report.metrics, receivedAt, tenantColumns));
    await runSaveStep('disks', () => saveDisks(conn, serverId, report.disks, receivedAt, tenantColumns));
    await runSaveStep('sign-ins', () => saveSignIns(conn, serverId, serverRow, report.logins, receivedAt, tenantColumns));
    await runSaveStep('blocked visitors', () => saveBlockedConnections(conn, serverId, report.ports, receivedAt, tenantColumns));
    await runSaveStep('checks', () => saveChecks(conn, serverId, report.checks, receivedAt, tenantColumns));
    await runSaveStep('allowed IPs from the firewall', () => syncFirewallIps(conn, serverRow.hive_site_id, serverRow.hive_site_name));

    // The server answered with a valid report, so it is online and was seen now.
    await runSaveStep('the server status', () => conn.execute('UPDATE servers SET last_seen_at = ?, status = ? WHERE record_id = ?', [receivedAt, 'online', serverId]));

    const maxDatabases = 20;
    for (const countedDatabase of cleanList(report.databases, maxDatabases)) {
      await runSaveStep('database row counts', () => saveDatabaseCounts(conn, serverId, serverRow, countedDatabase));
    }
    if (report.audit) await runSaveStep('file audit', () => saveFileAudit(conn, serverId, serverRow, report.audit));
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  }
}
