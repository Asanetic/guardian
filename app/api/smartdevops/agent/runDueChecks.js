// Automatic checks: looks at every server whose turn has come and pulls its Guardian report.
//
// Each tenant chooses in the app whether automatic checks are on and how often (guardian_schedule).
// A single server can follow that default, use its own interval, or be left out (servers.check_interval_minutes:
// empty = follow the default, 0 = never check automatically). The timer in scheduler.js calls this once a minute.
import { connectGuardianDb } from '../guardianDb';
import { pullColumns, pullServer } from './pullServer';
import { pruneOldRows } from './pruneOldRows';
import { checkApp } from './checkApp';

const serversPerBatch = 4;                 // each check uses its own database connection
const schedulerLockName = 'guardian_scheduler';
const earlyAllowanceSeconds = 20;          // the timer ticks once a minute, so a server is checked slightly early rather than a whole tick late
const pruneEveryMilliseconds = 60 * 60 * 1000;
let lastPruneAt = 0;

// Checks one server on its own connection, so a slow server never blocks the others.
async function pullWithOwnConnection(serverRow) {
  const conn = await connectGuardianDb();
  try {
    await pullServer(conn, serverRow);
  } finally {
    await conn.end();
  }
}

// Checks one web app on its own connection, for the same reason.
async function checkAppWithOwnConnection(appRow) {
  const conn = await connectGuardianDb();
  try {
    await checkApp(conn, appRow);
  } finally {
    await conn.end();
  }
}

// Web apps of one tenant that are due. They follow the same schedule as servers, unless the app has its own interval.
async function findDueApps(conn, tenantSiteId, defaultIntervalMinutes) {
  const [dueRows] = await conn.execute(
    `SELECT record_id, hive_site_id, name, url FROM monitored_apps
     WHERE hive_site_id = ? AND is_enabled = 1
       AND (last_checked_at IS NULL
            OR TIMESTAMPDIFF(SECOND, last_checked_at, NOW()) >= COALESCE(check_interval_minutes, ?) * 60 - ?)`,
    [tenantSiteId, defaultIntervalMinutes, earlyAllowanceSeconds]);
  return dueRows;
}

// Servers of one tenant that are due: they have a Guardian address, are not switched off, and their interval has passed.
async function findDueServers(conn, tenantSiteId, defaultIntervalMinutes) {
  const [dueRows] = await conn.execute(
    `SELECT ${pullColumns} FROM servers
     WHERE hive_site_id = ? AND pull_url <> '' AND pull_key <> ''
       AND COALESCE(check_interval_minutes, ?) > 0
       AND (last_checked_at IS NULL
            OR TIMESTAMPDIFF(SECOND, last_checked_at, NOW()) >= COALESCE(check_interval_minutes, ?) * 60 - ?)`,
    [tenantSiteId, defaultIntervalMinutes, defaultIntervalMinutes, earlyAllowanceSeconds]);
  return dueRows;
}

// Once an hour, removes old history so the tables stay small.
async function pruneIfDue(conn) {
  if (Date.now() - lastPruneAt < pruneEveryMilliseconds) return;
  lastPruneAt = Date.now();
  await pruneOldRows(conn);
}

// Runs one round of automatic checks. The database lock makes sure only one round runs at a time,
// even if the app is running in several copies.
export async function runDueChecks() {
  const lockConn = await connectGuardianDb();
  try {
    const [[lockRow]] = await lockConn.query('SELECT GET_LOCK(?, 0) AS isLocked', [schedulerLockName]);
    if (!lockRow.isLocked) return;

    try {
      const [scheduleRows] = await lockConn.execute('SELECT hive_site_id, interval_minutes FROM guardian_schedule WHERE is_enabled = 1');
      for (const schedule of scheduleRows) {
        const dueServers = await findDueServers(lockConn, schedule.hive_site_id, schedule.interval_minutes);
        for (let i = 0; i < dueServers.length; i += serversPerBatch) {
          await Promise.all(dueServers.slice(i, i + serversPerBatch).map(pullWithOwnConnection));
        }
        const dueApps = await findDueApps(lockConn, schedule.hive_site_id, schedule.interval_minutes);
        for (let i = 0; i < dueApps.length; i += serversPerBatch) {
          await Promise.all(dueApps.slice(i, i + serversPerBatch).map(checkAppWithOwnConnection));
        }
      }
      await pruneIfDue(lockConn);
    } finally {
      await lockConn.query('SELECT RELEASE_LOCK(?)', [schedulerLockName]);
    }
  } finally {
    await lockConn.end();
  }
}
