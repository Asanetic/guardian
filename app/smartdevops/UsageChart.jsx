'use client';
import { useState } from 'react';

const rangeOptions = [
  { key: '1h', label: '1 hour' },
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
];

const chartWidth = 800;
const chartHeight = 150;

function buildPath(valueList) {
  const stepX = chartWidth / (valueList.length - 1);
  return valueList
    .map((value, i) => `${i === 0 ? 'M' : 'L'}${(i * stepX).toFixed(1)},${(chartHeight - (value / 100) * chartHeight).toFixed(1)}`)
    .join(' ');
}

export default function UsageChart({ seriesByRange }) {
  const [activeRange, setActiveRange] = useState('24h');
  const activeSeries = seriesByRange[activeRange];
  const hasData = activeSeries.cpu.length > 1;
  const latestCpu = activeSeries.cpu[activeSeries.cpu.length - 1];
  const latestRam = activeSeries.ram[activeSeries.ram.length - 1];

  return (
    <div className="sd-card">
      <div className="sd-head">
        <h2>2. Processor and memory over time</h2>
        <div className="sd-seg">
          {rangeOptions.map((rangeOption) => (
            <button key={rangeOption.key} type="button"
              className={activeRange === rangeOption.key ? 'is-active' : ''}
              onClick={() => setActiveRange(rangeOption.key)}>
              {rangeOption.label}
            </button>
          ))}
        </div>
      </div>
      {!hasData ? <p className="sd-muted">No data for this period yet.</p> : (
      <>
      <div className="sd-legend">
        <span style={{ color: 'var(--sd-primary)' }}>— Processor (CPU) {latestCpu}%</span>
        <span style={{ color: '#2563eb' }}>- - Memory (RAM) {latestRam}%</span>
      </div>
      <svg className="sd-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none">
        {[0, 50, 100].map((percent) => (
          <line key={percent} x1="0" x2={chartWidth} stroke="#e6e2d8" strokeWidth="1"
            y1={chartHeight - (percent / 100) * chartHeight} y2={chartHeight - (percent / 100) * chartHeight} />
        ))}
        <path d={buildPath(activeSeries.ram)} fill="none" stroke="#2563eb" strokeWidth="1.6" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <path d={buildPath(activeSeries.cpu)} fill="none" style={{ stroke: "var(--sd-primary)" }} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="sd-axis"><span>{activeSeries.startLabel}</span><span>Now</span></div>
      </>
      )}
    </div>
  );
}
