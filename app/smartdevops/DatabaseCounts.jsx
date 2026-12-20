'use client';
import { useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { databasesEndpoint } from './useDatabases';

const formatCount = (value) => (value === null || value === undefined ? '—' : Number(value).toLocaleString('en-US'));
// 1536 -> "1.5 KB", 5368709120 -> "5.0 GB".
function formatSize(sizeBytes) {
  if (sizeBytes === null || sizeBytes === undefined) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let amount = Number(sizeBytes);
  let unitIndex = 0;
  while (amount >= 1024 && unitIndex < units.length - 1) { amount /= 1024; unitIndex++; }
  return `${unitIndex === 0 ? amount : amount.toFixed(1)} ${units[unitIndex]}`;
}
const isMissing = (value) => value === null || value === undefined;

function getDifference(primaryCount, replicaCount) {
  if (isMissing(primaryCount) || isMissing(replicaCount)) return { text: '—', tone: 'white' };
  const difference = Number(primaryCount) - Number(replicaCount);
  return difference === 0 ? { text: 'In sync', tone: 'green' } : { text: formatCount(difference), tone: 'orange' };
}

export default function DatabaseCounts({ databaseRow }) {
  const [tableRows, setTableRows] = useState([]);
  const hasReplica = Boolean(databaseRow.replica_server_id);

  useEffect(() => {
    let isActive = true;
    const loadTableRows = async () => {
      const result = await mosyGetData({ endpoint: databasesEndpoint(), params: { recordId: databaseRow.record_id } });
      if (isActive && result?.status === 'success') setTableRows(result.tables || []);
    };
    loadTableRows();
    return () => { isActive = false; };
  }, [databaseRow.record_id, databaseRow.checked_at, databaseRow.replica_checked_at]);

  const hasSizes = tableRows.some((tableRow) => tableRow.size_bytes !== null);
  const totalSizeBytes = tableRows.reduce((sum, tableRow) => sum + Number(tableRow.size_bytes || 0), 0);
  const totalDifference = getDifference(databaseRow.total_rows, databaseRow.replica_total_rows);
  const summaryList = [
    ['Primary rows', formatCount(databaseRow.total_rows), 'white'],
    ['Size on disk', hasSizes ? formatSize(totalSizeBytes) : '—', 'white'],
    ...(hasReplica ? [['Replica rows', formatCount(databaseRow.replica_total_rows), 'white'], ['Difference', totalDifference.text, totalDifference.tone]] : []),
  ];

  return (
    <>
      <div className="sd-grid3">
        {summaryList.map(([label, value, tone]) => (
          <div className="sd-card" key={label}>
            <div className="sd-muted">{label}</div>
            <div className={`sd-big sd-${tone}`} style={{ marginBottom: 0 }}>{value}</div>
          </div>
        ))}
      </div>
      <section className="sd-card">
        <h2>Table by table</h2>
        {tableRows.length ? (
          <table className="sd-table">
            <thead><tr><th>Table</th><th>Rows on primary</th><th>Size</th>{hasReplica && <><th>Rows on replica</th><th>Difference</th></>}</tr></thead>
            <tbody>
              {tableRows.map((tableRow) => {
                const difference = getDifference(tableRow.row_count, tableRow.replica_row_count);
                return (
                  <tr key={tableRow.table_name}>
                    <td className="is-strong">{tableRow.table_name}</td>
                    <td>{formatCount(tableRow.row_count)}</td>
                    <td>{formatSize(tableRow.size_bytes)}</td>
                    {hasReplica && <><td>{formatCount(tableRow.replica_row_count)}</td><td className={`is-strong sd-${difference.tone}`}>{difference.text}</td></>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="sd-sub sd-muted">No counts yet. Add the user and password under Edit database, then check the server&apos;s status.</p>
        )}
      </section>
    </>
  );
}
