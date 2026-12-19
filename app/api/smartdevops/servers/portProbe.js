// Opens a TCP connection to one of the tenant's own servers, from the Guardian app.
// The address always comes from the server record, never from the request.
import { lookup } from 'dns/promises';
import { BlockList, createConnection, isIPv6 } from 'net';

const timeoutMs = 5000;

// In production, internal addresses are refused so this cannot be used to probe the app's own network.
const internalAddresses = new BlockList();
[['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]
  .forEach(([network, prefix]) => internalAddresses.addSubnet(network, prefix, 'ipv4'));
[['::1', 128], ['fc00::', 7], ['fe80::', 10]].forEach(([network, prefix]) => internalAddresses.addSubnet(network, prefix, 'ipv6'));

// True for addresses inside the app's own network, which must never be probed from outside requests.
export const isInternalAddress = (address) => internalAddresses.check(address, isIPv6(address) ? 'ipv6' : 'ipv4');

function tryConnect(address, port) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const socket = createConnection({ host: address, port });
    const finish = (isOpen, text) => {
      socket.destroy();
      resolve({ isOpen, text, responseMs: Date.now() - startedAt });
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true, `Open · answered in ${Date.now() - startedAt} ms`));
    socket.once('timeout', () => finish(false, 'No answer. A firewall is probably blocking it.'));
    socket.once('error', (err) => finish(false, err.code === 'ECONNREFUSED' ? 'Closed. Nothing is listening, or it is refused.' : 'Could not connect.'));
  });
}

// Returns { error } when the host cannot be tested, otherwise { isOpen, text, responseMs }.
export async function probePort(host, port) {
  const { address } = await lookup(host).catch(() => ({ address: '' }));
  if (!address) return { error: `Could not find ${host}.` };
  if (process.env.NODE_ENV === 'production' && internalAddresses.check(address, isIPv6(address) ? 'ipv6' : 'ipv4')) {
    return { error: 'Internal network addresses cannot be tested.' };
  }
  return tryConnect(address, port);
}

// The address Guardian tests: the IP, or else the domain of the server record.
export function pickProbeHost(serverRow) {
  const domain = String(serverRow.app_url || '').replace(/^[a-z]+:\/\//i, '').split(/[/:]/)[0];
  return serverRow.ip_address || domain;
}
