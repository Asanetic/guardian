#!/usr/bin/env node
/*
 * GUARDIAN: a small helper program that runs on one of your servers.
 *
 * What it does: when the Guardian app asks, it looks at this server (how busy it is, disk space,
 * firewall, who signed in, which ports devices are using) and answers with a short report.
 * It only reads. It never changes anything on the server, and it needs no extra packages.
 *
 * How to start it:
 *   node guardian.js                                    full report: server checks and database row counts
 *   node guardian.js server                             server checks only
 *   node guardian.js db                                 database row counts only
 *   pm2 start guardian.js --name guardian && pm2 save   keep it running, also after a restart
 *
 * How it is protected: the first time it runs it makes a secret key (saved in guardian.key). Every request
 * must carry that key, either as the "x-view-key" header or as ?key=YOUR_KEY. Point Nginx's /guardian at
 * 127.0.0.1:8765. The app keeps its own copy of the key and sends it with each request.
 *
 * Database row counts (optional): put a file called guardian-db.json beside this one, readable by root only:
 *   [{ "engine": "mysql", "db_name": "shop", "user": "guardian_ro", "password": "..." },
 *    { "engine": "postgres", "db_name": "assets", "user": "guardian_ro", "password": "..." }]
 * "host" and "port" are optional. Databases saved in the app are sent along with each request instead, so this
 * file is not needed for them. Those are kept in memory only and always connect to this same server.
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { execFile } = require('child_process');

/* ============================================================================================
   1. START-UP: which port to listen on, what to report, and the secret key
   ============================================================================================ */

const listenPort = Number(process.env.PORT) || 8765;
const runMode = process.argv[2] || 'all';   // 'all', 'server' or 'db'
if (!['all', 'server', 'db'].includes(runMode)) {
  console.error('Use: node guardian.js [server | db]');
  process.exit(1);
}

const viewKeyPath = path.join(__dirname, 'guardian.key');

// Reads the secret key. The first time, it makes a new random one that only the user running this program can read.
function loadViewKey() {
  if (!fs.existsSync(viewKeyPath)) {
    fs.writeFileSync(viewKeyPath, crypto.randomBytes(24).toString('hex'), { mode: 0o600 });
  }
  return fs.readFileSync(viewKeyPath, 'utf8').trim();
}
const viewKey = loadViewKey();

/* ============================================================================================
   2. SMALL HELPERS used by everything below
   ============================================================================================ */

// Runs a program on the server and returns what it printed. If it fails or is missing, returns '' instead of stopping.
const runCommand = (command, args) => new Promise((resolve) => {
  execFile(command, args, { timeout: 20000, maxBuffer: 8 * 1024 * 1024 }, (error, printedText) => resolve(printedText || ''));
});

const waitMilliseconds = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// Reads a text file, or '' if it does not exist (for example /proc files on a system that has none).
const readFileOrEmpty = (filePath) => {
  try { return fs.readFileSync(filePath, 'utf8'); } catch { return ''; }
};

const sha256 = (text) => crypto.createHash('sha256').update(String(text)).digest();

/* ============================================================================================
   3. SERVER CHECKS: how busy it is, disks, sign-ins, blocked visitors, watched ports, firewall
   ============================================================================================ */

// Adds up how much time each processor core has spent idle and in total, since the server started.
function readProcessorTimes() {
  return os.cpus().reduce((totals, core) => ({
    idle: totals.idle + core.times.idle,
    total: totals.total + Object.values(core.times).reduce((sum, time) => sum + time, 0),
  }), { idle: 0, total: 0 });
}

// How busy the processor and memory are right now. The processor is measured over one second.
async function collectMetrics() {
  const timesBefore = readProcessorTimes();
  await waitMilliseconds(1000);
  const timesAfter = readProcessorTimes();

  const totalTimeUsed = timesAfter.total - timesBefore.total || 1;   // never divide by zero
  const idleTime = timesAfter.idle - timesBefore.idle;
  const processorBusyPercent = 100 * (1 - idleTime / totalTimeUsed);

  // "Available" memory counts memory the system can hand back at once (for example file cache), which is the honest figure.
  const availableMemoryMatch = readFileOrEmpty('/proc/meminfo').match(/MemAvailable:\s+(\d+)/);
  const availableMemoryBytes = availableMemoryMatch ? Number(availableMemoryMatch[1]) * 1024 : os.freemem();
  const memoryUsedPercent = 100 * (1 - availableMemoryBytes / os.totalmem());

  return {
    cpu_percent: Number(processorBusyPercent.toFixed(2)),
    ram_percent: Number(memoryUsedPercent.toFixed(2)),
    load_1m: Number(os.loadavg()[0].toFixed(2)),
    uptime_seconds: Math.floor(os.uptime()),
  };
}

// Disk space of every real disk. Temporary and virtual file systems are left out.
async function collectDisks() {
  const dfOutput = await runCommand('df', ['-P', '-B1', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'overlay', '-x', 'squashfs']);
  return dfOutput.split('\n').slice(1)                       // the first line is the column titles
    .map((line) => line.trim().split(/\s+/))
    .filter((columns) => columns.length >= 6)
    .map((columns) => ({ mount_point: columns[5], total_bytes: Number(columns[1]), free_bytes: Number(columns[3]) }));
}

// Everyone who tried to sign in over SSH in the last 10 minutes, whether they got in or were refused.
// The app asks often, and it keeps each attempt only once, so a 10 minute window misses nothing.
async function collectSignIns() {
  const sshLog = await runCommand('journalctl', ['-t', 'sshd', '-t', 'sshd-session', '--since', '-10 min', '-o', 'short-unix', '--no-pager']);
  // Matches lines such as: 1765900000 host sshd[1]: Accepted password for root from 1.2.3.4 port 5555
  const signInLine = /^(\d+)\S* .*?(Accepted|Failed) (\S+) for (?:invalid user )?(\S+) from (\S+) port (\d+)/;
  const maxAttempts = 200;

  return sshLog.split('\n')
    .map((line) => line.match(signInLine))
    .filter(Boolean)
    .slice(-maxAttempts)
    .map(([, happenedAt, outcome, method, username, ipAddress, sourcePort]) => ({
      happened_at: Number(happenedAt),
      result: outcome === 'Accepted' ? 'success' : 'failed',
      method, username, ip_address: ipAddress, source_port: sourcePort,
    }));
}

// Visitors the firewall (UFW) turned away during the current hour, counted per address, port and protocol.
async function collectBlockedConnections() {
  const hourStartSeconds = Math.floor(Date.now() / 3600000) * 3600;
  const kernelLog = await runCommand('journalctl', ['-k', '--since', `@${hourStartSeconds}`, '-o', 'short-unix', '--no-pager']);
  // Matches the firewall's note: [UFW BLOCK] ... SRC=1.2.3.4 ... PROTO=TCP ... DPT=22
  const blockedLine = /^(\d+)\S* .*\[UFW BLOCK\].* SRC=(\S+) .*PROTO=(\S+) .*DPT=(\d+)/;
  const maxGroups = 200;

  const blockedByVisitor = new Map();
  for (const line of kernelLog.split('\n')) {
    const match = line.match(blockedLine);
    if (!match) continue;
    const [, seenAt, sourceIp, protocol, port] = match;

    const groupKey = `${sourceIp}|${protocol}|${port}`;
    const group = blockedByVisitor.get(groupKey) || {
      source_ip: sourceIp, protocol: protocol.toLowerCase(), port: Number(port), action: 'blocked',
      hits: 0, period_start: hourStartSeconds, last_seen_at: 0,
    };
    group.hits += 1;
    group.last_seen_at = Number(seenAt);
    blockedByVisitor.set(groupKey, group);
  }
  return [...blockedByVisitor.values()].sort((first, second) => second.hits - first.hits).slice(0, maxGroups);
}

// The ports the app asked us to keep an eye on (devices send their data to these). Set from each request.
let portsToWatch = [];
const maxPortsToWatch = 20;
const maxDevicesPerPort = 10;

// For each watched port: is a program listening on it, and which devices are connected to it right now.
async function collectWatchedPorts() {
  if (!portsToWatch.length) return [];
  // "ss" lists network connections. Each line: state, two queue counts, our address:port, the other side's address:port.
  const connectionList = await runCommand('ss', ['-Htan']);

  const portsWithListener = new Set();
  const devicesByPort = new Map();   // port -> (device address -> number of connections)

  for (const line of connectionList.split('\n')) {
    const [state, , , ourAddress, otherSideAddress] = line.trim().split(/\s+/);
    if (!ourAddress || !otherSideAddress) continue;

    const ourPort = Number(ourAddress.slice(ourAddress.lastIndexOf(':') + 1));
    if (!portsToWatch.includes(ourPort)) continue;

    if (state === 'LISTEN') portsWithListener.add(ourPort);
    if (state !== 'ESTAB') continue;   // only live connections count as "connected"

    // Tidy the other side's address: drop the port, the [] around IPv6, and the ::ffff: prefix some systems add.
    const deviceAddress = otherSideAddress.slice(0, otherSideAddress.lastIndexOf(':'))
      .replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
    const isThisServerItself = deviceAddress === '127.0.0.1' || deviceAddress === '::1';
    if (isThisServerItself) continue;

    const connectionsByDevice = devicesByPort.get(ourPort) || new Map();
    connectionsByDevice.set(deviceAddress, (connectionsByDevice.get(deviceAddress) || 0) + 1);
    devicesByPort.set(ourPort, connectionsByDevice);
  }

  return portsToWatch.map((watchedPort) => ({
    port: watchedPort,
    is_listening: portsWithListener.has(watchedPort),
    clients: [...(devicesByPort.get(watchedPort) || [])].slice(0, maxDevicesPerPort)
      .map(([ip, connections]) => ({ ip, connections })),
  }));
}

/* ---------- the list of checks shown on the server page ---------- */

// One check result: a name, whether it is fine, a short value to show, and optional longer text.
const makeCheck = (checkKey, isGood, shortValue, longText = '') => ({
  check_key: checkKey, status: isGood ? 'ok' : 'bad', value: shortValue, detail: longText,
});

// Optional: opens the web address in HEALTH_URL (if set) and says whether the app behind it answers.
function checkHealthUrl(healthUrl) {
  const startedAt = Date.now();
  const webClient = healthUrl.startsWith('https:') ? https : http;
  return new Promise((resolve) => {
    const reportNotReachable = () => resolve(makeCheck('health', false, 'Not reachable'));
    try {
      const request = webClient.get(healthUrl, { timeout: 10000 }, (response) => {
        response.resume();   // we only need the status, not the page itself
        if (response.statusCode >= 400) return resolve(makeCheck('health', false, `Error ${response.statusCode}`));
        resolve(makeCheck('health', true, `Reachable · ${Date.now() - startedAt} ms`));
      });
      request.on('timeout', () => request.destroy(new Error('timeout')));
      request.on('error', reportNotReachable);
    } catch {
      reportNotReachable();
    }
  });
}

// Reads the firewall (UFW) status text: is it on, is incoming traffic blocked by default, and which ports are allowed in.
async function readFirewall() {
  const ufwStatusText = await runCommand('ufw', ['status', 'verbose']);
  const isFirewallActive = ufwStatusText.includes('Status: active');
  const isIncomingBlocked = /(deny|reject) \(incoming\)/.test(ufwStatusText);

  // One text line per allowed rule, as "port|who may connect". The duplicate IPv6 lines are skipped.
  const allowRules = ufwStatusText.split('\n')
    .map((line) => (line.includes('(v6)') ? null : line.match(/^(.+?)\s+(?:ALLOW|LIMIT)(?: IN)?\s+(.+)$/)))
    .filter(Boolean)
    .map((match) => `${match[1].trim()}|${match[2].trim()}`);

  return { isFirewallActive, isIncomingBlocked, allowRules };
}

// The five busiest programs right now, one text line each: "program|user|processor %|memory %".
async function readBusiestPrograms() {
  const psOutput = await runCommand('ps', ['-eo', 'pcpu,pmem,user:32,comm', '--sort=-pcpu', '--no-headers']);
  const topCount = 5;
  return psOutput.split('\n').filter(Boolean).slice(0, topCount).map((line) => {
    const [processorShare, memoryShare, userName, ...programNameWords] = line.trim().split(/\s+/);
    return `${programNameWords.join(' ')}|${userName}|${processorShare}|${memoryShare}`;
  });
}

// The raw output of a few everyday commands, saved so the server page can show them as they look in a terminal.
async function readTerminalScreens() {
  const topLines = 27;
  const topOutput = (await runCommand('top', ['-b', '-n', '1', '-w', '160'])).split('\n').slice(0, topLines).join('\n').trim();
  const memoryOutput = (await runCommand('free', ['-h'])).trim();
  const diskOutput = (await runCommand('df', ['-h', '-x', 'tmpfs', '-x', 'devtmpfs', '-x', 'overlay', '-x', 'squashfs'])).trim();
  return [['top', topOutput], ['free', memoryOutput], ['df', diskOutput]];
}

async function collectChecks() {
  const { isFirewallActive, isIncomingBlocked, allowRules } = await readFirewall();
  const isFail2banRunning = (await runCommand('systemctl', ['is-active', 'fail2ban'])).trim() === 'active';
  const loadText = os.loadavg().map((load) => load.toFixed(2)).join(', ');

  const checks = [
    makeCheck('ufw_status', isFirewallActive, isFirewallActive ? 'Active' : 'Off'),
    makeCheck('ufw_incoming', isIncomingBlocked, isIncomingBlocked ? 'Blocked' : 'Open'),
    makeCheck('fail2ban', isFail2banRunning, isFail2banRunning ? 'Running' : 'Stopped'),
    makeCheck('ufw_rules', true, String(allowRules.length), allowRules.join('\n')),
    makeCheck('processes', true, `Load ${loadText} · ${os.cpus().length} cores`, (await readBusiestPrograms()).join('\n')),
  ];

  for (const [checkKey, screenText] of await readTerminalScreens()) {
    if (screenText) checks.push(makeCheck(checkKey, true, `${screenText.split('\n').length} lines`, screenText));
  }
  if (process.env.HEALTH_URL) checks.push(await checkHealthUrl(process.env.HEALTH_URL));
  return checks;
}

/* ============================================================================================
   4. DATABASE ROW COUNTS (MySQL and PostgreSQL): how many rows each table holds
   ============================================================================================ */

const databaseFilePath = path.join(__dirname, 'guardian-db.json');
const recountEveryMs = 15 * 60 * 1000;   // counting every row of a big table is slow, so we reuse the last counts for 15 minutes
const tablesPerQuery = 50;               // counting is done in batches of this many tables
const maxTablesPerDatabase = 300;
const maxDatabases = 20;

// Runs one query using the database's own command-line tool (mysql or psql) and returns the rows.
// The password travels in the environment, never on the command line, where the process list would show it.
function runDatabaseQuery(database, sqlText) {
  const isPostgres = database.engine === 'postgres';
  const toolArguments = isPostgres
    ? ['-X', '-At', '-F', '\t', '-h', database.host || '127.0.0.1', '-p', String(database.port || 5432), '-U', database.user, '-d', database.db_name, '-c', sqlText]
    : ['-N', '-B', '--connect-timeout=10',
      ...(database.host ? ['-h', database.host] : []), ...(database.port ? ['-P', String(database.port)] : []),
      '--local-infile=0', '-u', database.user, '-e', sqlText, database.db_name];
  const toolEnvironment = { ...process.env, [isPostgres ? 'PGPASSWORD' : 'MYSQL_PWD']: database.password || '', PGCONNECT_TIMEOUT: '10' };

  return new Promise((resolve, reject) => {
    execFile(isPostgres ? 'psql' : 'mysql', toolArguments, { env: toolEnvironment, timeout: 120000, maxBuffer: 8 * 1024 * 1024 }, (error, printedText, errorText) => {
      if (error) return reject(new Error(errorText.trim().split('\n')[0] || error.message));
      resolve(printedText.split(/\r?\n/).filter(Boolean).map((line) => line.split('\t')));
    });
  });
}

// Safe ways to put a name or text inside a query, so odd characters in a table name can never change the query.
const quoteText = (text) => `'${String(text).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
const quotePostgresName = (name) => `"${name.replace(/"/g, '""')}"`;
const quoteMysqlName = (name) => `\`${name.replace(/`/g, '``')}\``;

// Every table in the database: a "label" to show, the safely quoted "source" to count from, and its size on disk in bytes.
// The size comes from the database's own table list, so reading it does not scan any rows and costs almost nothing.
async function listTables(database) {
  if (database.engine === 'postgres') {
    const tableRows = await runDatabaseQuery(database, "SELECT schemaname, tablename, pg_total_relation_size(quote_ident(schemaname) || '.' || quote_ident(tablename)) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY 1, 2");
    return tableRows.map(([schemaName, tableName, sizeBytes]) => ({
      sizeBytes: Number(sizeBytes) || 0,
      label: schemaName === 'public' ? tableName : `${schemaName}.${tableName}`,
      source: `${quotePostgresName(schemaName)}.${quotePostgresName(tableName)}`,
    }));
  }
  const tableRows = await runDatabaseQuery(database, "SELECT table_name, COALESCE(data_length + index_length, 0) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY 1");
  return tableRows.map(([tableName, sizeBytes]) => ({ label: tableName, source: quoteMysqlName(tableName), sizeBytes: Number(sizeBytes) || 0 }));
}

// Counts the rows of every table in one database. If it cannot connect, says so (is_reachable: false) instead of failing.
async function countDatabase(database) {
  const startedAt = Date.now();
  const outcome = {
    engine: database.engine, db_name: database.db_name, counted_at: Math.floor(startedAt / 1000),
    is_reachable: false, response_ms: 0, tables: [],
  };
  try {
    if (!['mysql', 'postgres'].includes(database.engine)) throw new Error('engine must be mysql or postgres');
    const tableList = (await listTables(database)).slice(0, maxTablesPerDatabase);
    outcome.response_ms = Date.now() - startedAt;   // how long it took to answer the first question

    for (let firstIndex = 0; firstIndex < tableList.length; firstIndex += tablesPerQuery) {
      const batchSql = tableList.slice(firstIndex, firstIndex + tablesPerQuery)
        .map((table) => `SELECT ${quoteText(table.label)}, COUNT(*) FROM ${table.source}`)
        .join(' UNION ALL ');
      const countRows = await runDatabaseQuery(database, batchSql);
      const sizeByLabel = new Map(tableList.map((table) => [table.label, table.sizeBytes]));
      outcome.tables.push(...countRows.map(([tableName, rowCount]) => ({ table_name: tableName, row_count: Number(rowCount), size_bytes: sizeByLabel.get(tableName) ?? 0 })));
    }
    outcome.is_reachable = true;
  } catch (error) {
    console.error(`Could not count ${database.db_name}:`, error.message);
    outcome.tables = [];
  }
  return outcome;
}

/* ---------- which databases to count, and when ---------- */

let latestDatabaseCounts = [];     // the most recent results, handed out until it is time to count again
let lastCountedAt = 0;             // when we last finished counting (milliseconds)
let lastCountedSettings = '';      // fingerprint of the database list at that time, to notice changes
let countingInProgress = null;     // set while a count is running, so two never run at once
let databasesFromApp = [];         // sent by the app with each request. Kept in memory only, never written to disk.

// A database or user name may only use letters, numbers and _ $ . - and must not start with "-",
// so it can never be mistaken for a command option.
const allowedDatabaseName = /^[\w$][\w$.-]{0,63}$/;

// Takes the database list sent by the app and keeps only the entries that look safe.
function acceptDatabasesFromApp(databaseList) {
  databasesFromApp = (Array.isArray(databaseList) ? databaseList : []).slice(0, maxDatabases)
    .filter((database) => allowedDatabaseName.test(database.db_name) && allowedDatabaseName.test(database.user))
    .map((database) => ({
      engine: database.engine, db_name: database.db_name, user: database.user,
      password: String(database.password || ''), port: Number(database.port) || undefined,
    }));
}

// Databases listed in guardian-db.json, if that file exists.
function readDatabasesFromFile() {
  if (!fs.existsSync(databaseFilePath)) return [];
  try {
    return JSON.parse(fs.readFileSync(databaseFilePath, 'utf8'));
  } catch (error) {
    console.error('Could not read guardian-db.json:', error.message);
    return [];
  }
}

// All databases to count. When the app and the file both list the same database, the app's entry wins.
function listDatabasesToCount() {
  const databaseByName = new Map(
    [...readDatabasesFromFile(), ...databasesFromApp].map((database) => [`${database.engine}|${database.db_name}`, database]));
  return [...databaseByName.values()].slice(0, maxDatabases);
}

// Returns the latest counts. Counts again when the last counts are old or the database list has changed.
async function collectDatabases() {
  const databaseList = listDatabasesToCount();
  if (!databaseList.length) return [];

  const settingsFingerprint = sha256(JSON.stringify(databaseList)).toString('hex');
  const hasNewSettings = settingsFingerprint !== lastCountedSettings;
  const countsAreOld = Date.now() - lastCountedAt > recountEveryMs;

  if (!countingInProgress && (hasNewSettings || countsAreOld)) {
    countingInProgress = (async () => {
      const results = [];
      for (const database of databaseList) results.push(await countDatabase(database));
      latestDatabaseCounts = results;
      lastCountedAt = Date.now();
    })().finally(() => { countingInProgress = null; });
    lastCountedSettings = settingsFingerprint;
  }

  // With new settings (or no counts yet) wait a little, so the very first answer already has figures.
  const waitForFirstCountMs = 12000;
  if (countingInProgress && (hasNewSettings || !lastCountedAt)) {
    let giveUpTimer;
    await Promise.race([countingInProgress, new Promise((resolve) => { giveUpTimer = setTimeout(resolve, waitForFirstCountMs); })]);
    clearTimeout(giveUpTimer);
  }
  return latestDatabaseCounts;
}

/* ============================================================================================
   5. FILE AUDIT: which files were added, edited or removed in folders the app names.
   (The app no longer shows this, so it only runs if the app sends folder names. Kept so it can be switched on again.)
   ============================================================================================ */

const lastScanFilePath = path.join(__dirname, 'guardian-files.json');   // remembers the previous scan to compare with
const rescanEveryMs = 5 * 60 * 1000;
const maxFilesPerFolder = 50000;
const maxFoldersToAudit = 5;
const largestFileToFingerprintBytes = 5 * 1024 * 1024;
const foldersNeverScanned = new Set(['node_modules', '.git', '.next', 'cache', 'logs']);

let foldersToAudit = [];                                  // set from each request
let lastScan = { folders: {}, changes: [] };              // files seen last time, and the changes found so far
try { lastScan = JSON.parse(fs.readFileSync(lastScanFilePath, 'utf8')); } catch { /* first run: nothing to compare with yet */ }
let folderSummaries = [];                                 // one line per folder: how many files, how big, when scanned
let lastScanAt = 0;
let lastScannedFolders = '';
let scanInProgress = null;

// A folder is accepted only if it is a plain absolute path: no "..", and not a system folder such as /proc.
const isAllowedAuditFolder = (folder) => typeof folder === 'string' && folder.startsWith('/') && folder.length <= 190
  && !folder.split('/').includes('..') && !/^\/+($|proc|sys|dev)(\/|$)/.test(folder);

// Lists every file under a folder, never following shortcuts (links). Each entry: [size, last edited, last changed].
async function listFilesInFolder(rootFolder) {
  const fileDetails = {};
  const foldersToVisit = [rootFolder];
  let fileCount = 0;

  while (foldersToVisit.length && fileCount < maxFilesPerFolder) {
    const currentFolder = foldersToVisit.pop();
    let entries;
    try {
      entries = await fs.promises.readdir(currentFolder, { withFileTypes: true });
    } catch (error) {
      if (currentFolder === rootFolder) throw error;   // the folder we were asked about cannot be read: report it
      continue;                                        // a sub-folder we cannot read is simply skipped
    }
    for (const entry of entries) {
      const fullPath = path.posix.join(currentFolder, entry.name);
      if (entry.isDirectory() && !foldersNeverScanned.has(entry.name)) foldersToVisit.push(fullPath);
      if (!entry.isFile() || fileCount >= maxFilesPerFolder) continue;
      try {
        const fileStats = await fs.promises.lstat(fullPath);
        fileDetails[fullPath] = [fileStats.size, Math.floor(fileStats.mtimeMs), Math.floor(fileStats.ctimeMs)];
        fileCount += 1;
      } catch { /* the file was removed while we were scanning */ }
    }
  }
  return fileDetails;
}

// A fingerprint of a file's contents, so a changed file can be recognised. Very large files are skipped.
async function fingerprintFile(filePath, sizeBytes) {
  if (sizeBytes > largestFileToFingerprintBytes) return '';
  try {
    return crypto.createHash('sha256').update(await fs.promises.readFile(filePath)).digest('hex');
  } catch {
    return '';
  }
}

// Compares the files in one folder with the last scan and returns what was added, edited or deleted.
async function findFileChanges(previousFiles, currentFiles, scannedAtSeconds) {
  const changeList = [];
  for (const [filePath, details] of Object.entries(currentFiles)) {
    const before = previousFiles[filePath];
    if (!before) changeList.push([filePath, 'new', details[0]]);
    else if (before.join() !== details.join()) changeList.push([filePath, 'edited', details[0]]);
  }
  for (const filePath of Object.keys(previousFiles)) {
    if (!currentFiles[filePath]) changeList.push([filePath, 'deleted', 0]);
  }

  const maxChangesPerScan = 500;
  const changes = [];
  for (const [filePath, changeType, sizeBytes] of changeList.slice(0, maxChangesPerScan)) {
    changes.push({
      path: filePath, change: changeType, detected_at: scannedAtSeconds,
      hash: changeType === 'deleted' ? '' : await fingerprintFile(filePath, sizeBytes),
    });
  }
  return changes;
}

// Scans each folder, records what changed since last time, and saves the result for next time.
async function scanFolders(folderList) {
  const summaries = [];
  const scannedAtSeconds = Math.floor(Date.now() / 1000);

  for (const folder of folderList) {
    try {
      const currentFiles = await listFilesInFolder(folder);
      const previousFiles = lastScan.folders[folder];
      // The very first scan of a folder is only a starting point, so nothing is reported as "new" yet.
      if (previousFiles) lastScan.changes.push(...await findFileChanges(previousFiles, currentFiles, scannedAtSeconds));

      lastScan.folders[folder] = currentFiles;
      summaries.push({
        folder, scanned_at: scannedAtSeconds, file_count: Object.keys(currentFiles).length,
        total_bytes: Object.values(currentFiles).reduce((sum, [sizeBytes]) => sum + sizeBytes, 0),
      });
    } catch (error) {
      console.error(`Could not scan ${folder}:`, error.message);
      summaries.push({ folder, scanned_at: scannedAtSeconds, error: 'Folder not found or not readable' });
    }
  }

  const maxChangesKept = 500;
  lastScan.changes = lastScan.changes.slice(-maxChangesKept);
  fs.writeFileSync(lastScanFilePath, JSON.stringify(lastScan), { mode: 0o600 });
  folderSummaries = summaries;
  lastScanAt = Date.now();
}

// Returns the latest audit. Scans again when the folder list changed or the last scan is old.
async function collectAudit() {
  if (!foldersToAudit.length) return null;
  const hasNewFolders = foldersToAudit.join() !== lastScannedFolders;

  if (!scanInProgress && (hasNewFolders || Date.now() - lastScanAt > rescanEveryMs)) {
    lastScannedFolders = foldersToAudit.join();
    scanInProgress = scanFolders(foldersToAudit)
      .catch((error) => console.error('File audit failed:', error.message))
      .finally(() => { scanInProgress = null; });
  }

  // For new folders, wait a little so the first answer already has figures.
  const waitForFirstScanMs = 10000;
  if (scanInProgress && (hasNewFolders || !lastScanAt)) {
    let giveUpTimer;
    await Promise.race([scanInProgress, new Promise((resolve) => { giveUpTimer = setTimeout(resolve, waitForFirstScanMs); })]);
    clearTimeout(giveUpTimer);
  }
  const maxChangesReported = 200;
  return { folders: folderSummaries, changes: lastScan.changes.slice(-maxChangesReported) };
}

/* ============================================================================================
   6. THE REPORT, AND ANSWERING REQUESTS
   ============================================================================================ */

// Puts together everything this run mode is asked to report.
async function collectReport() {
  if (runMode === 'db') return { databases: await collectDatabases() };

  const [metrics, disks, logins, ports, checks] = await Promise.all(
    [collectMetrics(), collectDisks(), collectSignIns(), collectBlockedConnections(), collectChecks()]);
  return {
    metrics, disks, logins, ports, checks,
    port_watch: await collectWatchedPorts(),
    databases: runMode === 'server' ? [] : await collectDatabases(),
    audit: await collectAudit(),
  };
}

// True only when the caller sent the right secret key. Compared in a way that does not leak how close a wrong guess was.
const isViewKeyCorrect = (givenKey) => Boolean(givenKey) && crypto.timingSafeEqual(sha256(givenKey), sha256(viewKey));

// Reads the body of a request as JSON, refusing anything larger than 64 KB.
async function readJsonBody(request) {
  const maxBodyCharacters = 64 * 1024;
  let bodyText = '';
  for await (const chunk of request) {
    bodyText += chunk;
    if (bodyText.length > maxBodyCharacters) throw new Error('Request too large');
  }
  return JSON.parse(bodyText || '{}');
}

// Keeps only valid port numbers (1 to 65535) from the list the app sent.
const acceptPortsToWatch = (portList) => (Array.isArray(portList) ? portList : []).map(Number)
  .filter((port) => Number.isInteger(port) && port > 0 && port <= 65535).slice(0, maxPortsToWatch);

// A POST request carries the app's settings: which ports to watch, which folders to audit, which databases to count.
// A plain GET request just asks for the report with the settings it already has.
async function applySettingsFromApp(request) {
  const settings = await readJsonBody(request);
  portsToWatch = acceptPortsToWatch(settings.watchPorts);
  foldersToAudit = (Array.isArray(settings.auditPaths) ? settings.auditPaths : []).filter(isAllowedAuditFolder).slice(0, maxFoldersToAudit);
  if (runMode !== 'server') {
    acceptDatabasesFromApp(settings.databases);
    if (settings.refresh) lastCountedSettings = '';   // the "Check status" button: count the databases again right now
  }
}

http.createServer(async (request, response) => {
  const sendJson = (httpStatus, data) => {
    response.writeHead(httpStatus, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(data, null, 2));
  };

  const givenKey = request.headers['x-view-key'] || new URL(request.url, 'http://localhost').searchParams.get('key');
  if (!isViewKeyCorrect(givenKey)) return sendJson(401, { status: 'unauthorized' });

  try {
    if (request.method === 'POST') await applySettingsFromApp(request);
    return sendJson(200, await collectReport());
  } catch (error) {
    console.error('Could not collect:', error.message);
    return sendJson(500, { status: 'error' });
  }
}).listen(listenPort, '127.0.0.1', () => console.log(`Guardian running on 127.0.0.1:${listenPort}\nYour key: cat ${viewKeyPath}`));
