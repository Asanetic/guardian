'use client';
import { useState } from 'react';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';

const commonPorts = [['SSH', 22], ['HTTP', 80], ['HTTPS', 443], ['MySQL', 3306], ['PostgreSQL', 5432]];

export default function PortTester({ serverId }) {
  const [port, setPort] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [resultList, setResultList] = useState([]);
  const [errorText, setErrorText] = useState('');

  const testPort = async (portNumber) => {
    setIsTesting(true);
    setErrorText('');
    const basePath = getApiRoutes().servers.base.split('/api/')[0];
    const result = await mosyPostData({ url: `${basePath}/api/smartdevops/servers/test-port`, data: { serverId, port: portNumber } });
    setIsTesting(false);
    if (result?.status !== 'success') return setErrorText(result?.message || 'Could not test the port.');
    // Newest first, one line per port.
    setResultList((previousList) => [result, ...previousList.filter((item) => item.port !== result.port)]);
  };

  return (
    <section className="sd-card">
      <h2>Test a port</h2>
      <p className="sd-sub sd-muted">Checks from Guardian whether the server answers on a port.</p>
      <form className="sd-port-form" onSubmit={(e) => { e.preventDefault(); testPort(port); }}>
        <label className="sd-field">
          <span>Port</span>
          <input type="number" min={1} max={65535} required value={port} onChange={(e) => setPort(e.target.value)} />
        </label>
        <button type="submit" className="sd-primary-btn" disabled={isTesting}>{isTesting ? 'Testing…' : 'Test port'}</button>
        <div className="sd-seg">
          {commonPorts.map(([label, portNumber]) => (
            <button key={portNumber} type="button" disabled={isTesting} onClick={() => testPort(portNumber)}>{label} {portNumber}</button>
          ))}
        </div>
      </form>
      {errorText && <p className="sd-status sd-red" style={{ margin: '10px 0 0' }}>{errorText}</p>}
      {resultList.map((item) => (
        <div className="sd-rowline" key={item.port}>
          <span>{item.host} : {item.port}</span>
          <b className={item.isOpen ? 'sd-green' : 'sd-red'}>{item.message}</b>
        </div>
      ))}
    </section>
  );
}
