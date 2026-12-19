// Removes history older than the longest chart range (30 days), so the tables stop growing. Runs after each cron pull.
const retentionDays = 31;
const batchRows = 5000;
const maxBatches = 20;

const pruneStatements = [
  `DELETE FROM server_pull_logs WHERE attempted_at < NOW() - INTERVAL ${retentionDays} DAY LIMIT ${batchRows}`,
  `DELETE FROM app_check_logs WHERE attempted_at < NOW() - INTERVAL ${retentionDays} DAY LIMIT ${batchRows}`,
  `DELETE FROM notification_log WHERE sent_at < NOW() - INTERVAL ${retentionDays * 3} DAY LIMIT ${batchRows}`,
  `DELETE FROM port_watch_logs WHERE checked_at < NOW() - INTERVAL ${retentionDays} DAY LIMIT ${batchRows}`,
  `DELETE FROM server_metrics WHERE recorded_at < NOW() - INTERVAL ${retentionDays} DAY LIMIT ${batchRows}`,
  // the newest disk reading of each server is kept, even when it is old
  `DELETE disk FROM server_disks disk
     JOIN (SELECT server_id, MAX(recorded_at) AS newest FROM server_disks GROUP BY server_id) latest ON latest.server_id = disk.server_id
     WHERE disk.recorded_at < NOW() - INTERVAL ${retentionDays} DAY AND disk.recorded_at < latest.newest`,
];

// Never throws: pruning must not fail a pull run.
export async function pruneOldRows(conn) {
  try {
    for (const statement of pruneStatements) {
      for (let i = 0; i < maxBatches; i++) {
        const [result] = await conn.query(statement);
        if (result.affectedRows < batchRows) break;
      }
    }
  } catch (err) {
    console.error('Pruning old rows failed:', err.message);
  }
}
