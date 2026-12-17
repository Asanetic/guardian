import RealDatabaseView from '../RealDatabaseView';
import { decodeSid } from '../serverLinks';

export default async function DatabaseByIdPage({ searchParams }) {
  const { dbid } = await searchParams;
  const databaseId = decodeSid(dbid);
  return <RealDatabaseView key={databaseId} databaseId={databaseId} />;
}
