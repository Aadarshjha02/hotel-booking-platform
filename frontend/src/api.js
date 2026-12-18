// All calls to the back end go through here, so errors and token refresh are handled once.
let token = null;
let refreshing = null;

async function raw(path, { method = 'GET', body } = {}) {
  const res = await fetch('/api' + path, {
    method,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong'), { status: res.status });
  return data;
}

export function refresh() {
  refreshing ??= raw('/auth/refresh', { method: 'POST' })
    .then((d) => { token = d.accessToken; return d.user; })
    .catch(() => { token = null; return null; })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function api(path, opts) {
  try { return await raw(path, opts); }
  catch (e) {
    if (e.status === 401 && !path.startsWith('/auth') && (await refresh())) return raw(path, opts);
    throw e;
  }
}

export async function startSession(kind, body) {
  const d = await raw(`/auth/${kind}`, { method: 'POST', body });
  token = d.accessToken;
  return d.user;
}
export async function endSession() { await raw('/auth/logout', { method: 'POST' }).catch(() => {}); token = null; }
export const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 });
