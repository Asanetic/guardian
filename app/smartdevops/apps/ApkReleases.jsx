'use client';
// Mobile app releases: upload a new APK, see every version that was uploaded, turn a version on or off,
// download it, or delete it. The version and the "signature" (the time the app was built) are read from the APK
// when it is chosen. Phones compare the signature, not the version, to know when to update.
import { useRef, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { appTypes } from '../../api/smartdevops/apk/appVersions';
import { inspectApk } from '../../api/smartdevops/apk/apkInspector';

const appTypeLabel = Object.fromEntries(appTypes.map((type) => [type.value, type.label]));
const emptyUpload = { file: null, appType: 'technician', version: '', buildTime: '', status: 'active', releaseNotes: '' };

// The browser's own way of unpacking the compressed parts of an APK.
async function inflateInBrowser(packedBytes) {
  const unpackedStream = new Blob([packedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(unpackedStream).arrayBuffer());
}

// "2026-06-17 14:24:00" (what is stored) <-> "2026-06-17T14:24:00" (what the date box needs).
const toDateBoxValue = (buildTime) => (buildTime ? buildTime.replace(' ', 'T') : '');
const fromDateBoxValue = (boxValue) => (boxValue ? boxValue.replace('T', ' ').padEnd(19, ':00').slice(0, 19) : '');

const formatSize = (bytes) => `${(Number(bytes) / (1024 * 1024)).toFixed(1)} MB`;

export default function ApkReleases({ releaseRows, releasesEndpoint, onChanged, onError }) {
  const [upload, setUpload] = useState(null);   // null = upload pop-up closed
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const fileInput = useRef(null);

  const changeUpload = (fieldName, value) => setUpload((current) => ({ ...current, [fieldName]: value }));

  // As soon as a file is chosen, read its version and build time and fill the form. Both can still be corrected by hand.
  const chooseFile = async (file) => {
    setUploadNotice('');
    setUpload((current) => ({ ...current, file, version: '', buildTime: '' }));
    if (!file) return;
    try {
      const details = await inspectApk({
        readBytes: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()),
        fileSize: file.size, inflateRaw: inflateInBrowser, fileName: file.name,
      });
      setUpload((current) => ({ ...current, version: details.versionName || '', buildTime: details.builtAt || '' }));
    } catch {
      setUploadNotice('Could not read the version from this file. Please type the version and build time.');
    }
  };

  const uploadRelease = async (e) => {
    e.preventDefault();
    if (!upload.file) return setUploadNotice('Choose the APK file.');
    setIsUploading(true);
    setUploadNotice('');
    const result = await mosyPostData({ url: releasesEndpoint, isMultipart: true, data: { ...upload, buildTime: fromDateBoxValue(upload.buildTime) } });
    if (result?.status === 'success') {
      setUpload(null);
      onChanged();
    } else {
      setUploadNotice(result?.message || 'Upload failed. Please try again.');
    }
    setIsUploading(false);
  };

  const toggleStatus = async (release) => {
    const result = await mosyPostData({ url: releasesEndpoint, method: 'PUT',
      data: { recordId: release.record_id, status: release.status === 'active' ? 'inactive' : 'active', releaseNotes: release.release_notes } });
    if (result?.status !== 'success') onError(result?.message || 'Could not change the status.');
    onChanged();
  };

  const deleteRelease = async (recordId) => {
    const result = await mosyPostData({ url: releasesEndpoint, method: 'DELETE', data: { recordId } });
    if (result?.status !== 'success') onError(result?.message || 'Could not delete.');
    setConfirmingId('');
    onChanged();
  };

  const downloadRelease = async (release) => {
    const response = await mosyGetData({ endpoint: releasesEndpoint, params: { download: release.record_id }, rawResponse: true });
    if (!response?.ok) return onError('Could not download the file.');
    const blobUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = release.file_name;
    link.click();
    URL.revokeObjectURL(blobUrl);
  };

  return (
    <section className="sd-card">
      <div className="sd-head">
        <div>
          <h2>App releases</h2>
          <p className="sd-sub sd-muted" style={{ margin: 0 }}>Phones always get the newest <b>active</b> version of their app. Switch a version to inactive to stop offering it.</p>
        </div>
        <button type="button" className="sd-primary-btn" onClick={() => { setUploadNotice(''); setUpload({ ...emptyUpload }); }}>+ Upload APK</button>
      </div>

      <div className="sd-wide-table">
        <table className="sd-table">
          <thead><tr><th>App</th><th>Version</th><th>Status</th><th>Signature (built on)</th><th>Release notes</th><th>Uploaded</th><th></th></tr></thead>
          <tbody>
            {releaseRows.map((release) => (
              <tr key={release.record_id}>
                <td className="is-strong">{appTypeLabel[release.app_type] || release.app_type}</td>
                <td>{release.version}<div className="sd-muted" style={{ fontSize: 11 }}>{formatSize(release.size_bytes)}</div></td>
                <td><span className={`sd-badge-state ${release.status === 'active' ? 'is-green' : 'is-grey'}`}>{release.status === 'active' ? 'Active' : 'Inactive'}</span></td>
                <td>{release.built_at || '—'}<div className="sd-signature" title={`File checksum (SHA-256): ${release.signature_sha256}`}>checksum {release.signature_sha256.slice(0, 10)}…</div></td>
                <td style={{ maxWidth: 260, whiteSpace: 'pre-wrap' }}>{release.release_notes || '—'}</td>
                <td>{release.created_at?.slice(0, 16)}<div className="sd-muted" style={{ fontSize: 11 }}>{release.uploaded_by}</div></td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {confirmingId === release.record_id ? (
                    <>
                      <span className="sd-red" style={{ marginRight: 6 }}>Delete this version?</span>
                      <button type="button" className="sd-secondary-btn" onClick={() => deleteRelease(release.record_id)}>Yes, delete</button>
                      <button type="button" className="sd-secondary-btn" onClick={() => setConfirmingId('')}>Keep</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="sd-inline-link" onClick={() => downloadRelease(release)}>Download</button>
                      <button type="button" className="sd-inline-link" onClick={() => toggleStatus(release)}>{release.status === 'active' ? 'Make inactive' : 'Make active'}</button>
                      <button type="button" className="sd-inline-link" onClick={() => setConfirmingId(release.record_id)}>Delete</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!releaseRows.length && <tr><td colSpan={7} className="sd-muted">No app has been uploaded yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {upload && (
        <div className="sd-modal-backdrop" onClick={() => !isUploading && setUpload(null)}>
          <form className="sd-modal" onClick={(e) => e.stopPropagation()} onSubmit={uploadRelease}>
            <h2>Upload an app version</h2>
            <label className="sd-field">APK file
              <input type="file" accept=".apk" ref={fileInput} onChange={(e) => chooseFile(e.target.files[0] || null)} required />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Which app is this?
              <select value={upload.appType} onChange={(e) => changeUpload('appType', e.target.value)}>
                {appTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
              </select>
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Version (read from the APK)
              <input value={upload.version} onChange={(e) => changeUpload('version', e.target.value)} placeholder="Filled in when you choose the file" required />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Signature: when the app was built
              <input type="datetime-local" step="1" value={toDateBoxValue(upload.buildTime)} onChange={(e) => changeUpload('buildTime', fromDateBoxValue(e.target.value))} required />
              <span style={{ fontSize: 11 }}>Phones update when this changes, even if the version stays the same. It must match the time the app carries.</span>
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Status
              <select value={upload.status} onChange={(e) => changeUpload('status', e.target.value)}>
                <option value="active">Active (phones are offered this version)</option>
                <option value="inactive">Inactive (kept, but not offered)</option>
              </select>
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Release notes
              <textarea value={upload.releaseNotes} onChange={(e) => changeUpload('releaseNotes', e.target.value)} placeholder="What changed in this version?" />
            </label>
            {uploadNotice && <div className="sd-red" style={{ marginTop: 10, fontWeight: 600 }}>{uploadNotice}</div>}
            <div className="sd-modal-actions">
              <button type="submit" className="sd-primary-btn" disabled={isUploading}>{isUploading ? 'Uploading…' : 'Upload'}</button>
              <button type="button" className="sd-secondary-btn" disabled={isUploading} onClick={() => setUpload(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
