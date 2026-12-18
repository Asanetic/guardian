// Cron endpoint: pulls every server that has a guardian URL. No user login;
// the caller must send the x-cron-secret header matching GUARDIAN_CRON_SECRET.
import { createHash, timingSafeEqual } from 'crypto';
import { connectGuardianDb } from '../../guardianDb';
import { pullColumns, pullServer } from '../pullServer';
import { pruneOldRows } from '../pruneOldRows';

const batchSize = 4;   // each pull uses its own DB connection

const sha256 = (text) => createHash('sha256').update(String(text)).digest();

async function pullWithOwnConnection(serverRow) {
  const conn = await connectGuardianDb();
  try {
    const failureReason = await pullServer(conn, serverRow);
    return { serverId: serverRow.record_id, isSaved: !failureReason, reason: failureReason };
  } finally {
    await conn.end();
  }
}

export async function POST(request) {
  const cronSecret = process.env.GUARDIAN_CRON_SECRET;
  if (!cronSecret) return Response.json({ status: 'error', message: 'GUARDIAN_CRON_SECRET is not set' }, { status: 500 });
  if (!timingSafeEqual(sha256(request.headers.get('x-cron-secret') || ''), sha256(cronSecret))) {
    return Response.json({ status: 'error', message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const conn = await connectGuardianDb();
    let serverRows;
    try {
      [serverRows] = await conn.execute(`SELECT ${pullColumns} FROM servers WHERE pull_url <> '' AND pull_key <> ''`);
      await pruneOldRows(conn);
    } finally {
      await conn.end();
    }

    const resultList = [];
    for (let i = 0; i < serverRows.length; i += batchSize) {
      resultList.push(...await Promise.all(serverRows.slice(i, i + batchSize).map(pullWithOwnConnection)));
    }
    return Response.json({ status: 'success', pulled: resultList.filter((result) => result.isSaved).length, results: resultList });
  } catch (err) {
    console.error('Pull run failed:', err.message);
    return Response.json({ status: 'error', message: 'Pull run failed' }, { status: 500 });
  }
}
