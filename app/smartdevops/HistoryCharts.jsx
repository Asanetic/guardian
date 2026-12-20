'use client';
import { useEffect, useState } from 'react';
import { mosyGetData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { rangeOptions } from './chartRanges';

const stateColor = { up: 'var(--sd-primary)', warn: '#f59e0b', down: '#dc2626', unknown: '#9aa3ad' };
const stateText = { up: 'Up', warn: 'Some checks failed or the server answered with an error', down: 'Down (5xx, timeout or no connection)', unknown: 'No checks made' };
const lineScore = { up: 100, warn: 50, down: 0, unknown: null };   // line chart height per state; null leaves a gap
const chartWidth = 800;
const chartHeight = 150;

function RangeBar({ activeRange, onPick }) {
  return (
    <div className="sd-seg">
      {rangeOptions.map((rangeOption) => (
        <button key={rangeOption.key} type="button" className={activeRange === rangeOption.key ? 'is-active' : ''}
          onClick={() => onPick(rangeOption.key)}>{rangeOption.label}</button>
      ))}
    </div>
  );
}

// Only time slots where the server was actually checked count; grey slots (no check made) are left out.
function summariseAvailability(cellList) {
  const checkedList = cellList.filter((cell) => cell.state !== 'unknown');
  if (!checkedList.length) return { tone: 'white', text: 'No checks made in this range', note: '' };
  const downCount = checkedList.filter((cell) => cell.state === 'down').length;
  const warnCount = checkedList.filter((cell) => cell.state === 'warn').length;
  const availablePercent = Number((((checkedList.length - downCount) / checkedList.length) * 100).toFixed(1));
  const tone = downCount ? 'red' : warnCount ? 'orange' : 'green';
  const unknownCount = cellList.length - checkedList.length;
  const text = `${availablePercent}% available${warnCount ? ` · ${warnCount} with errors` : ''}${downCount ? ` · ${downCount} down` : ''}`;
  const note = unknownCount ? `${unknownCount} grey time slot${unknownCount === 1 ? '' : 's'} on the chart had no check, so they are not counted either way.` : '';
  return { tone, text, note };
}

function AvailabilityLegend() {
  return (
    <div className="sd-legend">
      {Object.keys(stateColor).map((stateKey) => (
        <span key={stateKey}><i className="sd-swatch" style={{ background: stateColor[stateKey] }} />{stateText[stateKey]}</span>
      ))}
    </div>
  );
}

// Line chart. Optional markerList [{ color, title }] draws a coloured dot on each point.
export function LineChart({ title, lineList, markerList, verticalMarkList, startLabel, startAtZero = false, fixedMax, valueSuffix = '' }) {
  const allValues = lineList.flatMap((lineItem) => lineItem.values).filter((value) => value !== null);
  const maxValue = fixedMax ?? Math.max(...allValues, 0);
  const minValue = startAtZero ? 0 : Math.min(...allValues, 0);
  const valueSpan = maxValue - minValue || 1;
  const toY = (value) => chartHeight - ((value - minValue) / valueSpan) * (chartHeight - 8) - 4;
  // a null value leaves a gap: the line restarts after it
  const buildPath = (valueList) => valueList
    .map((value, i) => (value === null ? '' : `${i === 0 || valueList[i - 1] === null ? 'M' : 'L'}${((i / (valueList.length - 1)) * chartWidth).toFixed(1)},${toY(value).toFixed(1)}`))
    .filter(Boolean).join(' ');
  const formatValue = (value) => `${value.toLocaleString('en-US')}${valueSuffix}`;
  return (
    <div className="sd-trend">
      {title && <div className="sd-bar-label"><b>{title}</b></div>}
      <div className="sd-chart-box">
        <span className="sd-chart-max">{formatValue(maxValue)}</span>
        <span className="sd-chart-min">{formatValue(minValue)}</span>
        <svg className="sd-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none">
          {[0, 0.5, 1].map((fraction) => (
            <line key={fraction} x1="0" x2={chartWidth} y1={fraction * chartHeight} y2={fraction * chartHeight} stroke="#e6e2d8" strokeWidth="1" />
          ))}
          {verticalMarkList && verticalMarkList.map((markIndex) => (
            <line key={markIndex} x1={(markIndex / (lineList[0].values.length - 1)) * chartWidth} x2={(markIndex / (lineList[0].values.length - 1)) * chartWidth}
              y1="0" y2={chartHeight} stroke="#9aa3ad" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          ))}
          {lineList.map((lineItem) => (
            <path key={lineItem.label} d={buildPath(lineItem.values)} fill="none" strokeWidth="1.8"
              strokeDasharray={lineItem.isDashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" style={{ stroke: lineItem.color }} />
          ))}
        </svg>
        {markerList && markerList.map((marker, i) => lineList[0].values[i] === null ? null : (
          <i key={i} className="sd-dot-marker" title={marker.title}
            style={{ left: `${(i / (markerList.length - 1)) * 100}%`, bottom: `${((lineList[0].values[i] - minValue) / valueSpan) * (100 - 5) + 2}%`, background: marker.color }} />
        ))}
      </div>
      <div className="sd-axis"><span>{startLabel}</span><span>Now</span></div>
    </div>
  );
}

const logsEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/servers/availability-logs`;

// The reports behind the chart: a time slot with no report counts as down.
function AvailabilityLogs({ serverId, activeRange }) {
  const [logResult, setLogResult] = useState(null);
  const [errorText, setErrorText] = useState('');
  const [isProblemsOnly, setIsProblemsOnly] = useState(false);

  useEffect(() => {
    setLogResult(null);
    setErrorText('');
    mosyGetData({ endpoint: logsEndpoint(), params: { serverId, range: activeRange, ...(isProblemsOnly && { problems: 1 }) } }).then((result) => {
      if (result?.status === 'success') setLogResult(result);
      else setErrorText(result?.message || 'Could not load the logs.');
    });
  }, [serverId, activeRange, isProblemsOnly]);

  if (errorText) return <p className="sd-status sd-red">{errorText}</p>;
  if (!logResult) return <p className="sd-muted">Loading logs…</p>;
  return (
    <>
      <p className="sd-muted">Each problem has its own row. Successful checks are grouped into one row per hour (how many, and the average and slowest answer). Success is up; a 5xx, a timeout or no connection is down;
        {' '}a time with no row means no check was made, so it is never counted as down. {logResult.problems} of {logResult.total} checks in this range had a problem.</p>
      <label className="sd-muted"><input type="checkbox" checked={isProblemsOnly} onChange={(e) => setIsProblemsOnly(e.target.checked)} /> Problems only</label>
      <div style={{ maxHeight: 320, overflow: 'auto' }}>
        <table className="sd-table">
          <thead><tr><th>Time</th><th>Result</th><th>HTTP</th><th>Response time</th><th>Detail</th></tr></thead>
          <tbody>
            {logResult.data.map((hit, i) => (
              <tr key={i}>
                <td>{String(hit.attempted_at).replace('T', ' ').slice(0, 19)}</td>
                <td className={`sd-${hit.outcome === 'up' ? 'green' : hit.outcome === 'down' ? 'red' : 'orange'}`}>{{ up: 'Success', down: 'Down', warn: 'Error' }[hit.outcome]}</td>
                <td>{hit.http_status ?? '—'}</td>
                <td>{hit.duration_ms == null ? '—' : `${hit.duration_ms} ms`}</td>
                <td>{hit.check_count > 1 ? `${hit.check_count} checks this hour, slowest ${hit.slowest_ms} ms` : (hit.detail || '—')}</td>
              </tr>
            ))}
            {logResult.data.length === 0 && <tr><td colSpan={5}>No checks in this range.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function ServerAvailabilityPanel({ availability, serverId }) {
  const [activeRange, setActiveRange] = useState('24h');
  const [isShowingLogs, setIsShowingLogs] = useState(false);
  const { startLabel, cellList } = availability[activeRange];
  const summary = summariseAvailability(cellList);
  return (
    <section className="sd-card">
      <div className="sd-head">
        <div>
          <h2>Availability over time</h2>
          <p className={`sd-sub sd-${summary.tone}`} style={{ fontWeight: 600, marginBottom: summary.note ? 0 : undefined }}>{summary.text}</p>
          {summary.note && <p className="sd-sub sd-muted">{summary.note}</p>}
        </div>
        <RangeBar activeRange={activeRange} onPick={setActiveRange} />
      </div>
      <LineChart startLabel={startLabel} startAtZero fixedMax={100} valueSuffix="%"
        lineList={[{ label: 'Availability', color: 'var(--sd-primary)', values: cellList.map((cell) => lineScore[cell.state]) }]}
        markerList={cellList.map((cell) => ({ color: stateColor[cell.state], title: `${cell.label}: ${stateText[cell.state]}` }))} />
      <AvailabilityLegend />
      <button type="button" className="sd-secondary-btn" style={{ marginLeft: 0 }} onClick={() => setIsShowingLogs(!isShowingLogs)}>
        {isShowingLogs ? 'Hide logs' : 'View logs'}
      </button>
      {isShowingLogs && <AvailabilityLogs serverId={serverId} activeRange={activeRange} />}
    </section>
  );
}
