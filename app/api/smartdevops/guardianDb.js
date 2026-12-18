// Database connection used by every Guardian screen and check.
//
// Why it exists: the production database keeps its clock 3 hours behind Nairobi, while the app and the
// people reading it use Nairobi time. So "last checked" looked hours old. Here every Guardian connection
// is told to use Nairobi time for as long as Guardian uses it, then put back, so other modules that share
// the same connections are not affected.
import { connectDB } from '../apiUtils/dataControl/conn';

const nairobiTimeZone = '+03:00';

export async function connectGuardianDb() {
  const conn = await connectDB();
  try {
    await conn.query('SET time_zone = ?', [nairobiTimeZone]);
  } catch (err) {
    await conn.end();
    throw err;
  }

  const releaseToPool = conn.end;
  let isReleased = false;
  conn.end = async () => {
    if (isReleased) return;
    isReleased = true;
    try {
      await conn.query('SET time_zone = @@global.time_zone');   // back to the database's own setting
    } catch {
      // the connection is released either way
    }
    await releaseToPool();
  };
  return conn;
}
