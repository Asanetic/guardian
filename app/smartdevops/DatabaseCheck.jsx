'use client';
import { useState } from 'react';
import { mosyPostData } from '../MosyUtils/hiveUtils';
import { databasesChangedEvent, databasesEndpoint } from './useDatabases';

export default function DatabaseCheck({ databaseId }) {
  const [isChecking, setIsChecking] = useState(false);
  const [resultList, setResultList] = useState([]);
  const [errorText, setErrorText] = useState('');

  const checkStatus = async () => {
    setIsChecking(true);
    setErrorText('');
    const result = await mosyPostData({ url: `${databasesEndpoint()}/check`, data: { recordId: databaseId } });
    setIsChecking(false);
    if (result?.status !== 'success') return setErrorText(result?.message || 'Could not check the database.');
    setResultList(result.results);
    window.dispatchEvent(new Event(databasesChangedEvent));
  };

  return (
    <section className="sd-card">
      <div className="sd-head">
        <div>
          <h2>Database status</h2>
          <p className="sd-sub sd-muted">Connects and counts the rows now.</p>
        </div>
        <button type="button" className="sd-primary-btn" onClick={checkStatus} disabled={isChecking}>
          {isChecking ? 'Checking…' : 'Check status'}
        </button>
      </div>
      {errorText && <p className="sd-status sd-red" style={{ margin: 0 }}>{errorText}</p>}
      {resultList.map((result) => (
        <div className="sd-rowline" key={result.role}>
          <span>{result.role} · {result.serverName}</span>
          <b className={result.isOk ? 'sd-green' : 'sd-red'}>{result.text}</b>
        </div>
      ))}
    </section>
  );
}
