import RealServerView from '../RealServerView';
import { decodeSid } from '../serverLinks';

export default async function ServerBySidPage({ searchParams }) {
  const { sid } = await searchParams;
  const serverId = decodeSid(sid);
  return <RealServerView key={serverId} serverId={serverId} />;
}
