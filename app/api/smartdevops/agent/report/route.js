// Device endpoint: called by guardian.js on each monitored server. No user login;
// every request must carry the server id and that server's secret agent key.
import { createHash, timingSafeEqual } from 'crypto';
import { connectDB } from '../../../apiUtils/dataControl/conn';
import { saveAgentReport } from '../saveReport';

const maxBodyBytes = 256 * 1024;

const sha256 = (text) => createHash('sha256').update(String(text)).digest('hex');
const reject = (status, message) => Response.json({ status: 'error', message }, { status });

export async function POST(request) {
  const serverId = request.headers.get('x-server-id') || '';
  const agentKey = request.headers.get('x-agent-key') || '';
  if (!serverId || !agentKey) return reject(401, 'Unauthorized');

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody) > maxBodyBytes) return reject(413, 'Report too large');

  let report;
  try {
    report = JSON.parse(rawBody);
  } catch {
    return reject(400, 'Invalid JSON');
  }

  let conn;
  try {
    conn = await connectDB();
    const [serverRows] = await conn.execute(
      'SELECT agent_key_hash, hive_site_id, hive_site_name, NOW() AS received_at FROM servers WHERE record_id = ? LIMIT 1', [serverId]);
    const serverRow = serverRows[0];
    const storedHash = Buffer.from(serverRow?.agent_key_hash || '', 'utf8');
    const givenHash = Buffer.from(sha256(agentKey), 'utf8');
    if (storedHash.length !== givenHash.length || !timingSafeEqual(storedHash, givenHash)) return reject(401, 'Unauthorized');

    await saveAgentReport(conn, serverId, serverRow, report);
    return Response.json({ status: 'success' });
  } catch (err) {
    console.error('Agent report failed:', err.message);
    return reject(500, 'Could not save the report');
  } finally {
    if (conn) await conn.end();
  }
}
