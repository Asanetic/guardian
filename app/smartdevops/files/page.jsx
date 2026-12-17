'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';

const filesEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/files`;
const fileKind = (fileName) => (fileName.includes('.') ? fileName.split('.').pop().slice(0, 4).toUpperCase() : 'FILE');
const formatSize = (bytes) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export default function FilesPage() {
  const [fileRows, setFileRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [confirmingId, setConfirmingId] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadText, setUploadText] = useState('');
  const [stagedFiles, setStagedFiles] = useState([]); // files chosen, waiting for name and description
  const [editingFile, setEditingFile] = useState(null);
  const [errorText, setErrorText] = useState('');
  const fileInput = useRef(null);

  const loadFiles = useCallback(async () => {
    const result = await mosyGetData({ endpoint: filesEndpoint() });
    if (result?.status === 'success') setFileRows(result.data);
    else setErrorText(result?.message || 'Could not load files.');
    setIsLoading(false);
  }, []);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const stageFiles = (chosenFiles) => {
    setErrorText('');
    setEditingFile(null);
    setStagedFiles(chosenFiles.map((file) => ({ file, name: file.name, description: '' })));
    if (fileInput.current) fileInput.current.value = '';
  };

  const changeStaged = (index, fieldName, value) =>
    setStagedFiles(stagedFiles.map((staged, i) => (i === index ? { ...staged, [fieldName]: value } : staged)));

  const saveEdit = async (e) => {
    e.preventDefault();
    const result = await mosyPostData({ url: filesEndpoint(), method: 'PUT', data: { recordId: editingFile.recordId, name: editingFile.name, description: editingFile.description } });
    if (result?.status === 'success') { setEditingFile(null); loadFiles(); } else setErrorText(result?.message || 'Could not save.');
  };

  const uploadFiles = async (e) => {
    e.preventDefault();
    const chosenFiles = stagedFiles;
    setStagedFiles([]);
    setErrorText('');
    const failures = [];
    for (let i = 0; i < chosenFiles.length; i++) {
      setUploadText(`Uploading ${i + 1} of ${chosenFiles.length}: ${chosenFiles[i].name}`);
      const result = await mosyPostData({ url: filesEndpoint(), isMultipart: true,
        data: { file: chosenFiles[i].file, name: chosenFiles[i].name, description: chosenFiles[i].description } });
      if (result?.status !== 'success') failures.push(`${chosenFiles[i].name}: ${result?.message || 'failed'}`);
    }
    setUploadText('');
    if (failures.length) setErrorText(failures.join(' · '));
    loadFiles();
  };

  const downloadFile = async (fileRow) => {
    const response = await mosyGetData({ endpoint: filesEndpoint(), params: { download: fileRow.record_id }, rawResponse: true });
    if (!response?.ok) return setErrorText('Could not download the file.');
    const blobUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileRow.file_name;
    link.click();
    URL.revokeObjectURL(blobUrl);
  };

  const deleteFile = async (recordId) => {
    const result = await mosyPostData({ url: filesEndpoint(), method: 'DELETE', data: { recordId } });
    if (result?.status !== 'success') setErrorText(result?.message || 'Could not delete.');
    setConfirmingId('');
    loadFiles();
  };

  const needle = searchText.trim().toLowerCase();
  const visibleRows = fileRows.filter((row) => `${row.file_name} ${row.description || ''}`.toLowerCase().includes(needle));

  return (
    <SdShell crumb="Workspace / Files" title="Files" hasSampleData={false}
      statusText={errorText || uploadText || (isLoading ? 'Loading…' : `${fileRows.length} file${fileRows.length === 1 ? '' : 's'}`)}
      statusTone={errorText ? 'red' : 'white'}>
      <div className={`sd-dropzone${isDragging ? ' is-dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }} onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => { e.preventDefault(); setIsDragging(false); stageFiles([...e.dataTransfer.files]); }}>
        <input ref={fileInput} type="file" multiple hidden onChange={(e) => stageFiles([...e.target.files])} />
        <button type="button" className="sd-primary-btn" disabled={!!uploadText} onClick={() => fileInput.current.click()}>+ Upload files</button>
        <span className="sd-muted">or drop them here · up to 25 MB each · documents, images, spreadsheets, zip, sql, txt</span>
      </div>

      {stagedFiles.length > 0 && (
        <form className="sd-card" onSubmit={uploadFiles} style={{ marginTop: 14 }}>
          <h2>Name your {stagedFiles.length === 1 ? 'file' : 'files'}</h2>
          {stagedFiles.map((staged, index) => (
            <div key={index} className="sd-form-grid" style={{ gridTemplateColumns: '1fr 2fr' }}>
              <label className="sd-field">File name<input value={staged.name} onChange={(e) => changeStaged(index, 'name', e.target.value)} maxLength={240} required /></label>
              <label className="sd-field">Description<input value={staged.description} onChange={(e) => changeStaged(index, 'description', e.target.value)} placeholder="What is this file?" maxLength={2000} /></label>
            </div>
          ))}
          <button type="submit" className="sd-primary-btn" style={{ marginTop: 12 }}>Upload</button>
          <button type="button" className="sd-secondary-btn" onClick={() => setStagedFiles([])}>Cancel</button>
        </form>
      )}

      {editingFile && (
        <form className="sd-card" onSubmit={saveEdit} style={{ marginTop: 14 }}>
          <h2>Edit file</h2>
          <div className="sd-form-grid" style={{ gridTemplateColumns: '1fr 2fr' }}>
            <label className="sd-field">File name<input value={editingFile.name} onChange={(e) => setEditingFile({ ...editingFile, name: e.target.value })} maxLength={240} required /></label>
            <label className="sd-field">Description<input value={editingFile.description} onChange={(e) => setEditingFile({ ...editingFile, description: e.target.value })} maxLength={2000} /></label>
          </div>
          <button type="submit" className="sd-primary-btn" style={{ marginTop: 12 }}>Save</button>
          <button type="button" className="sd-secondary-btn" onClick={() => setEditingFile(null)}>Cancel</button>
        </form>
      )}

      <label className="sd-field" style={{ maxWidth: 320, margin: '14px 0' }}>Search
        <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Name or description" />
      </label>

      <div className="sd-cards">
        {visibleRows.map((row) => (
          <article key={row.record_id} className="sd-card sd-file-card">
            <div className="sd-file-icon">{fileKind(row.file_name)}</div>
            <h2 title={row.file_name}>{row.file_name}</h2>
            {row.description && <p className="sd-sub-text">{row.description}</p>}
            <span className="sd-muted">{formatSize(row.size_bytes)} · {String(row.created_at).slice(0, 10)}{row.uploaded_by ? ` · ${row.uploaded_by}` : ''}</span>
            <div className="sd-sub-actions">
              <button type="button" className="sd-secondary-btn" onClick={() => downloadFile(row)}>Download</button>
              <button type="button" className="sd-secondary-btn" onClick={() => { setStagedFiles([]); setEditingFile({ recordId: row.record_id, name: row.file_name, description: row.description || '' }); }}>Edit</button>
              {confirmingId === row.record_id ? (
                <>
                  <button type="button" className="sd-primary-btn sd-danger-btn" onClick={() => deleteFile(row.record_id)}>Confirm delete</button>
                  <button type="button" className="sd-secondary-btn" onClick={() => setConfirmingId('')}>Keep</button>
                </>
              ) : <button type="button" className="sd-secondary-btn sd-red" onClick={() => setConfirmingId(row.record_id)}>Delete</button>}
            </div>
          </article>
        ))}
      </div>
      {!isLoading && visibleRows.length === 0 && <div className="sd-card">{fileRows.length ? 'Nothing matches your search.' : 'No files yet. Upload the first one.'}</div>}
    </SdShell>
  );
}
