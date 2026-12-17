// Turns the live API response into the same shape the sample pages use.
const bytesPerGb = 1024 ** 3;
const usageStartLabels = { '1h': '1 hour ago', '24h': '24 hours ago', '7d': '7 days ago' };
const availabilityRanges = { '24h': ['24 hours ago', 1, 'h'], '7d': ['7 days ago', 6, 'h'], '30d': ['30 days ago', 1, 'd'] };

const shortTime = (dateText) => String(dateText || '').slice(0, 16);
const doubleIfSingle = (list) => (list.length === 1 ? [list[0], list[0]] : list);
const splitLines = (detail) => String(detail || '').split('\n').filter(Boolean).map((line) => line.split('|'));

function judgeFirewallRule(port, openTo) {
  if (!openTo.startsWith('Anywhere')) return { verdict: 'Good', verdictTone: 'green' };
  if (/^(22|3306|OpenSSH)\b/.test(port)) return { verdict: 'Limit who can connect', verdictTone: 'red' };
  if (/^(80|443)\b/.test(port)) return { verdict: 'Limit to Cloudflare', verdictTone: 'orange' };
  return { verdict: 'Open to anyone', verdictTone: 'orange' };
}

export function buildAvailabilityFromLive(availability) {
  if (!availability['30d'].length) return null;
  return Object.fromEntries(Object.entries(availabilityRanges).map(([rangeKey, [startLabel, unitsPerSlot, unit]]) => {
    const cellList = availability[rangeKey].map((slot) => ({
      state: slot.state,
      label: slot.stepsBack === 0 ? 'Now' : `${slot.stepsBack * unitsPerSlot} ${unit} ago`,
    }));
    return [rangeKey, { startLabel, cellList: doubleIfSingle(cellList) }];
  }));
}

export function buildSectionsFromLive(liveData) {
  const checkByKey = Object.fromEntries(liveData.checks.map((check) => [check.check_key, check]));
  const unlistedCount = liveData.logins.filter((login) => login.result === 'success' && !login.is_whitelisted).length;

  const usageSeries = Object.fromEntries(Object.entries(usageStartLabels).map(([rangeKey, startLabel]) => {
    const rows = doubleIfSingle(liveData.usage[rangeKey]);
    return [rangeKey, { startLabel, cpu: rows.map((row) => Number(row.cpu)), ram: rows.map((row) => Number(row.ram)) }];
  }));

  const firewallStatus = [['ufw_status', 'Firewall'], ['ufw_incoming', 'Incoming by default']]
    .filter(([checkKey]) => checkByKey[checkKey])
    .map(([checkKey, label]) => ({ label, value: checkByKey[checkKey].value, tone: checkByKey[checkKey].status === 'ok' ? 'green' : 'red' }));

  return {
    loginSummary: !liveData.logins.length
      ? { text: 'No logins recorded yet.', tone: 'white' }
      : unlistedCount
        ? { text: `${unlistedCount} recent login(s) came from an address that is not on your allowed list.`, tone: 'red' }
        : { text: 'All recent logins came from allowed addresses.', tone: 'green' },
    loginRows: liveData.logins.map((login) => ({
      id: login.record_id,
      when: shortTime(login.happened_at),
      user: login.username,
      ip: login.ip_address,
      how: login.result === 'success' ? login.method : `${login.method} (failed)`,
      allowed: login.is_whitelisted ? 'Yes' : 'NO',
      allowedTone: login.is_whitelisted ? 'green' : 'red',
    })),
    usageSeries,
    diskRows: liveData.disks.map((disk) => ({
      label: disk.mount_point,
      freeGb: Math.round(disk.free_bytes / bytesPerGb),
      totalGb: Math.round(disk.total_bytes / bytesPerGb) || 1,
    })),
    portRows: liveData.ports.map((portEvent) => ({
      id: portEvent.record_id,
      lastSeen: shortTime(portEvent.last_seen_at),
      port: `${portEvent.port} ${portEvent.protocol || ''}`,
      fromIp: portEvent.source_ip,
      tries: Number(portEvent.hits).toLocaleString('en-US'),
      result: portEvent.action === 'blocked' ? 'Blocked' : portEvent.action,
      resultTone: portEvent.action === 'blocked' ? 'green' : 'orange',
    })),
    firewall: {
      status: firewallStatus,
      rows: splitLines(checkByKey.ufw_rules?.detail).map(([port, openTo = '']) => ({ port, openTo, ...judgeFirewallRule(port, openTo) })),
    },
    memoryText: checkByKey.free?.detail || '',
    diskText: checkByKey.df?.detail || '',
    reach: {
      topText: checkByKey.top?.detail || '',
      rows: checkByKey.health
        ? [{ label: 'Direct health check', value: checkByKey.health.value, tone: checkByKey.health.status === 'ok' ? 'green' : 'red' }]
        : [],
      loadText: checkByKey.processes?.value || 'No process data yet.',
      processRows: splitLines(checkByKey.processes?.detail).map(([name, user, cpu, memory]) => ({ name, user, cpu: `${cpu}%`, memory: `${memory}%` })),
    },
  };
}
