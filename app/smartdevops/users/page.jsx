'use client';
// Users page: lists the people who can sign in, and lets you add a user or change one in a pop-up, right here.
import { useCallback, useEffect, useState } from 'react';
import { mosyGetData, mosyPostData } from '../../MosyUtils/hiveUtils';
import { getApiRoutes } from '../../devops/AppRoutes/apiRoutesHandler';
import SdShell from '../SdShell';

const usersEndpoint = () => `${getApiRoutes().servers.base.split('/api/')[0]}/api/smartdevops/users`;
const emptyForm = { recordId: '', name: '', email: '', tel: '', userRole: '', password: '' };

export default function UsersPage() {
  const [userRows, setUserRows] = useState([]);
  const [roleRows, setRoleRows] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState(null);   // null = pop-up closed
  const [formNotice, setFormNotice] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    const result = await mosyGetData({ endpoint: usersEndpoint() });
    if (result?.status === 'success') {
      setUserRows(result.data);
      setRoleRows(result.roles);
      setLoadError('');
    } else {
      setLoadError(result?.message || 'Could not load users.');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const roleNameById = Object.fromEntries(roleRows.map((role) => [role.record_id, role.role_name]));
  const needle = searchText.trim().toLowerCase();
  const visibleRows = userRows.filter((userRow) =>
    [userRow.name, userRow.email, userRow.tel, roleNameById[userRow.user_role]].join(' ').toLowerCase().includes(needle));

  const openAddForm = () => { setFormNotice(''); setForm({ ...emptyForm, userRole: roleRows[0]?.record_id || '' }); };
  const openEditForm = (userRow) => {
    setFormNotice('');
    setForm({ recordId: userRow.record_id, name: userRow.name, email: userRow.email, tel: userRow.tel, userRole: userRow.user_role, password: '' });
  };
  const changeField = (fieldName, value) => setForm({ ...form, [fieldName]: value });

  const saveUser = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setFormNotice('');
    const result = await mosyPostData({ url: usersEndpoint(), data: form });
    if (result?.status === 'success') {
      setForm(null);
      await loadUsers();
    } else {
      setFormNotice(result?.message || 'Could not save. Please try again.');
    }
    setIsSaving(false);
  };

  const isEditing = Boolean(form?.recordId);

  return (
    <SdShell crumb="Settings / Users" title="Users" hasSampleData={false}
      statusText={loadError || (isLoading ? 'Loading…' : `${userRows.length} user${userRows.length === 1 ? '' : 's'}`)}
      statusTone={loadError ? 'red' : 'white'}>
      <div className="sd-card">
        <div className="sd-head">
          <label className="sd-field">Search
            <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Name, username, phone or role" />
          </label>
          <button type="button" className="sd-primary-btn" onClick={openAddForm}>+ Add user</button>
        </div>
        <table className="sd-table">
          <thead><tr><th>Name</th><th>Username / email</th><th>Phone</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {visibleRows.map((userRow) => (
              <tr key={userRow.record_id}>
                <td className="is-strong">{userRow.name}</td>
                <td>{userRow.email}</td>
                <td>{userRow.tel}</td>
                <td>{roleNameById[userRow.user_role] || userRow.user_role}</td>
                <td>{userRow.account_status}</td>
                <td><button type="button" className="sd-inline-link" onClick={() => openEditForm(userRow)}>Edit</button></td>
              </tr>
            ))}
            {!isLoading && visibleRows.length === 0 && <tr><td colSpan={6}>No users found.</td></tr>}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="sd-modal-backdrop" onClick={() => setForm(null)}>
          <form className="sd-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveUser}>
            <h2>{isEditing ? 'Edit user' : 'Add user'}</h2>
            <label className="sd-field">Name
              <input value={form.name} onChange={(e) => changeField('name', e.target.value)} required />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Username or email (used to sign in)
              <input value={form.email} onChange={(e) => changeField('email', e.target.value)} required autoComplete="off" />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Phone
              <input value={form.tel} onChange={(e) => changeField('tel', e.target.value)} />
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>Role
              <select value={form.userRole} onChange={(e) => changeField('userRole', e.target.value)} required>
                {!roleRows.some((role) => role.record_id === form.userRole) && <option value="">Choose a role…</option>}
                {roleRows.map((role) => <option key={role.record_id} value={role.record_id}>{role.role_name}</option>)}
              </select>
            </label>
            <label className="sd-field" style={{ marginTop: 10 }}>{isEditing ? 'New password (leave empty to keep the current one)' : 'Password'}
              <input type="password" value={form.password} onChange={(e) => changeField('password', e.target.value)}
                required={!isEditing} autoComplete="new-password" />
            </label>
            {formNotice && <div className="sd-red" style={{ marginTop: 10, fontWeight: 600 }}>{formNotice}</div>}
            <div className="sd-modal-actions">
              <button type="submit" className="sd-primary-btn" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save'}</button>
              <button type="button" className="sd-secondary-btn" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </SdShell>
  );
}
