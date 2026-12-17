// Server pages use ?sid=<base64 record_id>. This hides the raw id; access is still enforced by login and tenant.
export const serverHref = (recordId) => `/smartdevops/servers?sid=${encodeURIComponent(btoa(recordId))}`;

export function decodeSid(sid) {
  try {
    return atob(sid || '');
  } catch {
    return '';
  }
}

export const databaseHref = (recordId) => `/smartdevops/databases?dbid=${encodeURIComponent(btoa(recordId))}`;
