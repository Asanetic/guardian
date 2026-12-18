'use client';
// Overview bar + pop-up where the user switches automatic checks on or off, chooses how often servers are checked,
// and (optionally) gives a single server its own time or leaves it out. Saved settings take effect within a minute.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../MosyUtils/hiveUtils';
import { getApiRoutes } from '../devops/AppRoutes/apiRoutesHandler';
import { serversChangedEvent } from './useServers';

const scheduleEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/schedule`;
const followDefault = 'default';
const neverCheck = '0';

const describeMinutes = (minutes) => (minutes === 60 ? 'hour' : minutes === 1 ? 'minute' : `${minutes} minutes`);
const describeEvery = (minutes) => (minutes === 1 || minutes === 60 ? `every ${describeMinutes(minutes)}` : `every ${minutes} minutes`);

export default function AutomaticChecks() {
  const [settings, setSettings] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isEnabled, setIsEnabled] = useState(false);
  const [intervalMinutes, setIntervalMinutes] = useState(5);
  const [serverChoices, setServerChoices] = useState({});   // serverId -> 'default' | '0' | minutes
  const [notice, setNotice] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadSettings = useCallback(async () => {
    const result = await mosyGetData({ endpoint: scheduleEndpoint() });
    if (result?.status !== 'success') return;
    setSettings(result);
    setIsEnabled(result.isEnabled);
    setIntervalMinutes(result.intervalMinutes);
    const choices = {};
    result.servers.forEach((server) => {
      choices[server.serverId] = server.checkIntervalMinutes === null ? followDefault : String(server.checkIntervalMinutes);
    });
    setServerChoices(choices);
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  const saveSettings = async () => {
    setIsSaving(true);
    setNotice(null);
    const serverIntervals = {};
    Object.entries(serverChoices).forEach(([serverId, choice]) => {
      serverIntervals[serverId] = choice === followDefault ? null : Number(choice);
    });
    const result = await mosyPostData({ url: scheduleEndpoint(), data: { isEnabled, intervalMinutes, serverIntervals } });
    if (result?.status === 'success') {
      await loadSettings();
      window.dispatchEvent(new Event(serversChangedEvent));
      setIsOpen(false);
    } else {
      setNotice({ tone: 'red', text: result?.message || 'Could not save. Please try again.' });
    }
    setIsSaving(false);
  };

  if (!settings) return null;
  const summary = settings.isEnabled ? `On, ${describeEvery(settings.intervalMinutes)}` : 'Off. Servers are only checked when you click Check status.';

  return (
    <>
      <div className="sd-auto-bar">
        <span><b>Automatic checks:</b> <span className={settings.isEnabled ? 'sd-green' : 'sd-muted'}>{summary}</span></span>
        <button type="button" className="sd-secondary-btn" onClick={() => { setNotice(null); setIsOpen(true); }}>Change</button>
      </div>

      {isOpen && (
        <div className="sd-modal-backdrop" onClick={() => setIsOpen(false)}>
          <div className="sd-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Automatic checks</h2>
            <p className="sd-muted">The app visits each server on its own, so you never have to click Check status or set up a schedule on a server.</p>

            <label className="sd-switch-row">
              <input type="checkbox" checked={isEnabled} onChange={(e) => setIsEnabled(e.target.checked)} />
              <span>Check my servers automatically</span>
            </label>

            <label className="sd-field">Check every
              <select value={intervalMinutes} onChange={(e) => setIntervalMinutes(Number(e.target.value))} disabled={!isEnabled}>
                {settings.allowedIntervalMinutes.map((minutes) => <option key={minutes} value={minutes}>{describeMinutes(minutes)}</option>)}
              </select>
            </label>

            <h3 className="sd-section">Servers</h3>
            <p className="sd-muted" style={{ fontSize: 12 }}>Leave a server on "Same as above", give it its own time, or leave it out.</p>
            <table className="sd-table">
              <tbody>
                {settings.servers.map((server) => (
                  <tr key={server.serverId}>
                    <td>{server.name}{!server.hasAddress && <div className="sd-muted" style={{ fontSize: 11 }}>No Guardian address yet, so it can't be checked.</div>}</td>
                    <td>
                      <select value={serverChoices[server.serverId]} disabled={!isEnabled}
                        onChange={(e) => setServerChoices({ ...serverChoices, [server.serverId]: e.target.value })}>
                        <option value={followDefault}>Same as above</option>
                        {settings.allowedIntervalMinutes.map((minutes) => <option key={minutes} value={String(minutes)}>Every {describeMinutes(minutes)}</option>)}
                        <option value={neverCheck}>Do not check automatically</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {!settings.servers.length && <tr><td className="sd-muted">No servers yet.</td></tr>}
              </tbody>
            </table>

            {notice && <div className={`sd-${notice.tone}`} style={{ marginTop: 10, fontWeight: 600 }}>{notice.text}</div>}
            <div className="sd-modal-actions">
              <button type="button" className="sd-primary-btn" onClick={saveSettings} disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
              <button type="button" className="sd-secondary-btn" onClick={() => setIsOpen(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
