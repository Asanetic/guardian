import UsageChart from './UsageChart';

// The six server sections, shared by the sample pages and the live server page.
export default function ServerSections({ serverSample }) {
  const { loginSummary, loginRows, usageSeries, diskRows, portRows, firewall, reach, memoryText, diskText } = serverSample;
  return (
    <>
      <section className="sd-card">
        <h2>1. Who logged in</h2>
        <p className={`sd-sub sd-${loginSummary.tone}`}>{loginSummary.text}</p>
        <table className="sd-table">
          <thead><tr><th>When</th><th>User</th><th>IP address</th><th>How</th><th>On allowed list?</th></tr></thead>
          <tbody>
            {loginRows.map((loginRow) => (
              <tr key={loginRow.id || loginRow.when + loginRow.ip}>
                <td>{loginRow.when}</td><td>{loginRow.user}</td><td>{loginRow.ip}</td><td>{loginRow.how}</td>
                <td className={`is-strong sd-${loginRow.allowedTone}`}>{loginRow.allowed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <UsageChart seriesByRange={usageSeries} />

      <section className="sd-card">
        <h2>3. Memory, swap and free space right now</h2>
        <div style={{ height: 8 }} />
        {memoryText && (
          <>
            <div className="sd-muted">free -h (RAM and swap)</div>
            <pre className="sd-code">{memoryText}</pre>
          </>
        )}
        {diskText && (
          <>
            <div className="sd-muted">df -h (disks)</div>
            <pre className="sd-code">{diskText}</pre>
          </>
        )}
        {diskRows.map((diskRow) => (
          <div className="sd-bar-row" key={diskRow.label}>
            <div className="sd-bar-label">
              <span>{diskRow.label}</span>
              <b>{diskRow.freeGb} GB free of {diskRow.totalGb} GB</b>
            </div>
            <div className="sd-bar"><i style={{ width: `${(diskRow.freeGb / diskRow.totalGb) * 100}%` }} /></div>
          </div>
        ))}
      </section>

      <section className="sd-card">
        <h2>4. Port access history</h2>
        <table className="sd-table">
          <thead><tr><th>Last seen</th><th>Port</th><th>From IP</th><th>Tries</th><th>Result</th></tr></thead>
          <tbody>
            {portRows.map((portRow) => (
              <tr key={portRow.id || portRow.lastSeen + portRow.port + portRow.fromIp}>
                <td>{portRow.lastSeen}</td><td>{portRow.port}</td><td>{portRow.fromIp}</td><td>{portRow.tries}</td>
                <td className={`is-strong sd-${portRow.resultTone}`}>{portRow.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="sd-card">
        <h2>5. Security and firewall (UFW)</h2>
        <div className="sd-fw">
          {firewall.status.map((statusItem) => (
            <span key={statusItem.label}>{statusItem.label}: <b className={`sd-${statusItem.tone}`}>{statusItem.value}</b></span>
          ))}
        </div>
        <table className="sd-table">
          <thead><tr><th>Port</th><th>Open to</th><th>Verdict</th></tr></thead>
          <tbody>
            {firewall.rows.map((firewallRow, i) => (
              <tr key={i}>
                <td>{firewallRow.port}</td><td>{firewallRow.openTo}</td>
                <td className={`is-strong sd-${firewallRow.verdictTone}`}>{firewallRow.verdict}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="sd-card">
        <h2>6. What is running (top)</h2>
        <div style={{ height: 6 }} />
        {reach.rows.map((reachRow) => (
          <div className="sd-rowline" key={reachRow.label}>
            <span>{reachRow.label}</span><b className={`sd-${reachRow.tone}`}>{reachRow.value}</b>
          </div>
        ))}
        <p className="sd-muted" style={{ margin: '8px 0 0' }}>{reach.loadText}</p>
        {reach.topText ? <pre className="sd-code">{reach.topText}</pre> : (
        <table className="sd-table">
          <thead><tr><th>Process</th><th>User</th><th>CPU</th><th>Memory</th></tr></thead>
          <tbody>
            {reach.processRows.map((processRow, i) => (
              <tr key={i}>
                <td className={processRow.isSuspicious ? 'sd-red' : ''}>{processRow.name}</td>
                <td>{processRow.user}</td><td>{processRow.cpu}</td><td>{processRow.memory}</td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
      </section>
    </>
  );
}
