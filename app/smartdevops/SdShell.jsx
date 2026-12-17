export default function SdShell({ crumb, title, statusText, statusTone = 'red', hasSampleData = true, children }) {
  return (
    <div className="sd-wrap">
      <div className="sd-top">
        <div className="sd-crumb">{crumb}</div>
        {hasSampleData && <div className="sd-muted">Sample data</div>}
      </div>
      <h1 className="sd-h1">{title}</h1>
      <div className={`sd-status sd-${statusTone}`}>{statusText}</div>
      {children}
    </div>
  );
}
