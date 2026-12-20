// Saves the history of server and web-app checks without filling the database.
//
// Problems (down or error) get their own row with the full detail.
// Successful checks are folded into ONE row per hour: how many checks, the average and the slowest answer.
// Uptime figures stay exact because every row says how many checks it stands for (check_count).

import { randomBytes } from 'crypto';

// The two history tables. Names come from this list only, never from a request.
const historyTables = {
  server: { tableName: 'server_pull_logs', targetColumn: 'server_id', hasSiteName: true },
  app: { tableName: 'app_check_logs', targetColumn: 'app_id', hasSiteName: false },
};

export async function saveCheckHistory(conn, { kind, targetId, siteId, siteName = '', outcome, httpStatus, durationMs, detail }) {
  const { tableName, targetColumn, hasSiteName } = historyTables[kind];
  const safeDuration = Math.max(0, Math.round(durationMs || 0));
  const columns = ['record_id', targetColumn, 'hive_site_id', ...(hasSiteName ? ['hive_site_name'] : []), 'attempted_at', 'outcome', 'http_status', 'duration_ms', 'detail', 'check_count', 'total_ms', 'slowest_ms', 'summary_hour'];
  const isSuccess = outcome === 'up';
  const values = [randomBytes(8).toString('hex'), targetId, siteId || '', ...(hasSiteName ? [siteName || ''] : []),
    outcome, httpStatus ?? null, safeDuration, isSuccess || !detail ? null : detail.slice(0, 190), safeDuration, safeDuration];

  // Success: start this hour's row, or add to it if it already exists (summary_hour + target is unique).
  // Failure: summary_hour stays empty, so every problem keeps its own row.
  const sql = `INSERT INTO ${tableName} (${columns.join(', ')})
    VALUES (${columns.map((column) => (column === 'attempted_at' ? 'NOW()' : column === 'check_count' ? '1' : column === 'summary_hour' ? (isSuccess ? "DATE_FORMAT(NOW(), '%Y-%m-%d %H:00:00')" : 'NULL') : '?')).join(', ')})
    ${isSuccess ? `ON DUPLICATE KEY UPDATE attempted_at = NOW(), http_status = VALUES(http_status), check_count = check_count + 1,
      total_ms = total_ms + VALUES(total_ms), slowest_ms = GREATEST(slowest_ms, VALUES(slowest_ms)), duration_ms = ROUND(total_ms / check_count)` : ''}`;
  await conn.execute(sql, values);
}
