// Turns the overview API data into server rows, database rows and the things that need attention.
import { getServerStatus } from './useServers';
import { serverHref, databaseHref } from './serverLinks';

const highUsagePercent = 90;
const lowDiskPercent = 15;

export function summariseOverview(data) {
  const attentionList = [];
  const addAttention = (tone, title, detail, href) => attentionList.push({ tone, title, detail, href });
  const serverNameById = Object.fromEntries(data.servers.map((server) => [server.record_id, server.name]));

  const serverRows = data.servers.map((server) => {
    const href = serverHref(server.record_id);
    const status = getServerStatus(server);
    const isOnline = status.tone === 'green';
    const metric = data.metrics.find((row) => row.server_id === server.record_id);
    const freeShares = data.disks.filter((disk) => disk.server_id === server.record_id && Number(disk.total_bytes) > 0)
      .map((disk) => ({ mountPoint: disk.mount_point, percent: Math.round((disk.free_bytes / disk.total_bytes) * 100) }));
    const fullestDisk = freeShares.sort((first, second) => first.percent - second.percent)[0];

    // Only a failed call raises an alert. Not having checked for a while just shows as "last checked" on the server.
    if (status.tone === 'red') addAttention('red', `${server.name}: not responding`, `The last check failed (${status.text.split('· ')[1]}). See the logs on the server page.`, href);
    else if (status.tone === 'orange') addAttention('orange', `${server.name}: answered with an error`, 'Check the Guardian URL and view key.', href);
    // Old figures from a server that has not been checked lately are not reported as current problems.
    if (isOnline) {
      if (metric && Number(metric.cpu_percent) >= highUsagePercent) addAttention('orange', `${server.name}: processor is very busy`, `${Math.round(metric.cpu_percent)}% used.`, href);
      if (metric && Number(metric.ram_percent) >= highUsagePercent) addAttention('orange', `${server.name}: memory is nearly full`, `${Math.round(metric.ram_percent)}% used.`, href);
      if (fullestDisk && fullestDisk.percent < lowDiskPercent) addAttention('red', `${server.name}: disk space is low`, `${fullestDisk.percent}% free on ${fullestDisk.mountPoint}.`, href);
      data.checks.filter((check) => check.server_id === server.record_id).forEach((check) =>
        addAttention('orange', `${server.name}: firewall is ${String(check.value).toLowerCase()}`, 'Check the security section.', href));
    }
    return { ...server, href, statusView: status, metric, fullestDisk };
  });

  // Without an allowed list every address is "unlisted", so nothing is flagged.
  if (data.hasWhitelist) {
    data.logins.filter((login) => !login.is_whitelisted).forEach((login) =>
      addAttention('red', `${serverNameById[login.server_id] || 'A server'}: sign-in from an unlisted address`,
        `${login.username} from ${login.ip_address} at ${login.happened_at.slice(0, 16)}.`, serverHref(login.server_id)));
  }

  // Web apps that Guardian opens on a schedule. A paused app is left out. "Check the address" is a settings matter, not an outage.
  const appRows = (data.apps || []).map((app) => ({ ...app, isPaused: !Number(app.is_enabled) }));
  const appsPageHref = '/smartdevops/app-checks';
  appRows.filter((app) => !app.isPaused).forEach((app) => {
    if (app.state === 'down') addAttention('red', `${app.name}: not working`, app.last_detail || 'The app did not answer.', appsPageHref);
    else if (app.state === 'warn') addAttention('orange', `${app.name}: check the address`, app.last_detail || 'The address may be wrong.', appsPageHref);
  });

  const databaseRows = data.databases.map((database) => {
    const hasCounts = database.total_rows !== null && database.replica_total_rows !== null;
    const difference = hasCounts ? Number(database.total_rows) - Number(database.replica_total_rows) : null;
    const href = databaseHref(database.record_id);
    const label = database.alias || database.db_name;
    if (database.checked_at && !database.is_reachable) addAttention('red', `${label}: could not connect`, 'The last count failed.', href);
    if (database.replica_server_id && difference) addAttention('orange', `${label}: replica differs by ${Math.abs(difference).toLocaleString('en-US')} rows`, 'Compare the tables.', href);
    return { ...database, href, difference, primaryName: serverNameById[database.server_id] };
  });

  attentionList.sort((first, second) => (first.tone === 'red' ? 0 : 1) - (second.tone === 'red' ? 0 : 1));
  return { serverRows, appRows, databaseRows, attentionList, serverNameById };
}
