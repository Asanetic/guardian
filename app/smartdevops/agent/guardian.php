<?php
/*
 * Guardian, read-only. Upload this one file and open:
 *   https://your-server/guardian.php?key=YOUR_KEY
 * It only reads server status. Nothing from the request is ever run or written.
 */
$guardianKey = '';   // set a long random key here ON THE SERVER (24+ characters)
$healthUrl   = '';   // optional: an address of your app to check

header('Content-Type: application/json');
header('Cache-Control: no-store');

$givenKey = isset($_SERVER['HTTP_X_VIEW_KEY']) ? $_SERVER['HTTP_X_VIEW_KEY'] : (isset($_GET['key']) ? $_GET['key'] : '');
if (strlen($guardianKey) < 24 || !is_string($givenKey) || !hash_equals($guardianKey, $givenKey)) {
    http_response_code(401);
    exit(json_encode(['status' => 'unauthorized']));
}

// Only fixed commands written in this file are ever passed in here.
function readCommand($command)
{
    return function_exists('shell_exec') ? (string) shell_exec($command . ' 2>/dev/null') : '';
}

// Some logs need root: use sudo only if it is already allowed without a password.
function readPrivileged($command)
{
    $output = readCommand('sudo -n ' . $command);
    return $output !== '' ? $output : readCommand($command);
}

function readCpuTimes()
{
    if (!is_readable('/proc/stat')) return [0, 0];
    $parts = preg_split('/\s+/', trim(file('/proc/stat')[0]));
    $times = array_slice(array_map('floatval', array_slice($parts, 1)), 0, 8);
    return [array_sum($times), $times[3] + $times[4]];
}

function collectMetrics()
{
    list($totalBefore, $idleBefore) = readCpuTimes();
    usleep(500000);
    list($totalAfter, $idleAfter) = readCpuTimes();
    $totalDelta = $totalAfter - $totalBefore;
    $memory = is_readable('/proc/meminfo') ? file_get_contents('/proc/meminfo') : '';
    preg_match('/MemTotal:\s+(\d+)/', $memory, $totalMatch);
    preg_match('/MemAvailable:\s+(\d+)/', $memory, $availableMatch);
    $load = function_exists('sys_getloadavg') ? sys_getloadavg() : [0];
    return [
        'cpu_percent' => $totalDelta > 0 ? round(100 * (1 - ($idleAfter - $idleBefore) / $totalDelta), 2) : 0,
        'ram_percent' => $totalMatch ? round(100 * (1 - $availableMatch[1] / $totalMatch[1]), 2) : 0,
        'load_1m' => round($load[0], 2),
        'uptime_seconds' => is_readable('/proc/uptime') ? (int) file_get_contents('/proc/uptime') : 0,
    ];
}

function collectDisks()
{
    $disks = [];
    $lines = explode("\n", readCommand('df -P -B1 -x tmpfs -x devtmpfs -x overlay -x squashfs'));
    foreach (array_slice($lines, 1) as $line) {
        $columns = preg_split('/\s+/', trim($line));
        if (count($columns) >= 6) {
            $disks[] = ['mount_point' => $columns[5], 'total_bytes' => (float) $columns[1], 'free_bytes' => (float) $columns[3]];
        }
    }
    return $disks;
}

function collectLogins()
{
    $output = readPrivileged('journalctl -t sshd -t sshd-session --since "-10 min" -o short-unix --no-pager');
    $pattern = '/^(\d+)\S* .*?(Accepted|Failed) (\S+) for (?:invalid user )?(\S+) from (\S+) port (\d+)/m';
    preg_match_all($pattern, $output, $matches, PREG_SET_ORDER);
    return array_map(function ($match) {
        return [
            'happened_at' => (int) $match[1], 'result' => $match[2] === 'Accepted' ? 'success' : 'failed',
            'method' => $match[3], 'username' => $match[4], 'ip_address' => $match[5], 'source_port' => $match[6],
        ];
    }, array_slice($matches, -200));
}

function makeCheck($checkKey, $isGood, $value, $detail = '')
{
    return ['check_key' => $checkKey, 'status' => $isGood ? 'ok' : 'bad', 'value' => $value, 'detail' => $detail];
}

function collectChecks($healthUrl)
{
    $checks = [];
    $processList = [];
    $lines = array_filter(explode("\n", readCommand('ps -eo pcpu,pmem,user:32,comm --sort=-pcpu --no-headers')));
    foreach (array_slice($lines, 0, 5) as $line) {
        list($cpuShare, $memoryShare, $userName, $commandName) = preg_split('/\s+/', trim($line), 4);
        $processList[] = "$commandName|$userName|$cpuShare|$memoryShare";
    }
    if ($processList) {
        $loadText = implode(', ', array_map(function ($load) { return number_format($load, 2); }, sys_getloadavg()));
        $checks[] = makeCheck('processes', true, "Load $loadText", implode("\n", $processList));
    }

    // Left out entirely when the web user may not read the firewall, so nothing false is reported.
    $ufwOutput = readCommand('sudo -n ufw status verbose');
    if ($ufwOutput !== '') {
        $isActive = strpos($ufwOutput, 'Status: active') !== false;
        $isBlocked = (bool) preg_match('/(deny|reject) \(incoming\)/', $ufwOutput);
        $checks[] = makeCheck('ufw_status', $isActive, $isActive ? 'Active' : 'Off');
        $checks[] = makeCheck('ufw_incoming', $isBlocked, $isBlocked ? 'Blocked' : 'Open');
        preg_match_all('/^(?!.*\(v6\))(.+?)\s+(?:ALLOW|LIMIT)(?: IN)?\s+(.+)$/m', $ufwOutput, $rules, PREG_SET_ORDER);
        $ruleList = array_map(function ($rule) { return trim($rule[1]) . '|' . trim($rule[2]); }, $rules);
        $checks[] = makeCheck('ufw_rules', true, (string) count($ruleList), implode("\n", $ruleList));
    }

    $fail2banState = trim(readCommand('systemctl is-active fail2ban'));
    if ($fail2banState !== '') {
        $checks[] = makeCheck('fail2ban', $fail2banState === 'active', $fail2banState === 'active' ? 'Running' : 'Stopped');
    }

    if ($healthUrl !== '') {
        $startedAt = microtime(true);
        $context = stream_context_create(['http' => ['timeout' => 10]]);
        $isReachable = @file_get_contents($healthUrl, false, $context) !== false;
        $checks[] = makeCheck('health', $isReachable, $isReachable ? 'Reachable · ' . round((microtime(true) - $startedAt) * 1000) . ' ms' : 'Not reachable');
    }
    return $checks;
}

echo json_encode([
    'metrics' => collectMetrics(),
    'disks' => collectDisks(),
    'logins' => collectLogins(),
    'ports' => [],
    'checks' => collectChecks($healthUrl),
], JSON_PARTIAL_OUTPUT_ON_ERROR);
