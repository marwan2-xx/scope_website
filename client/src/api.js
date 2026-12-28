export const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const TOKEN_KEY = 'scope_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

// Turns the backend's { message, errors[] } into one readable string
const toMessage = (data, fallback) =>
  data?.errors?.length ? data.errors.join('. ') : data?.message || fallback;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const multipart = body instanceof FormData;
  if (body && !multipart) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${API}/api${path}`, { method, headers, body: multipart ? body : body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Cannot reach the server", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(toMessage(data, 'Something went wrong'), res.status);
  return data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  patch: (p, b) => request('PATCH', p, b),
  del: (p) => request('DELETE', p),
};

// fetch() can't report upload progress, so uploads use XHR
export function uploadClip(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/api/clips`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      xhr.status >= 200 && xhr.status < 300
        ? resolve(data)
        : reject(new ApiError(toMessage(data, 'Upload failed'), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("Cannot reach the server", 0));
    xhr.send(formData);
  });
}

const mediaOrigin = import.meta.env.VITE_MEDIA_URL?.replace(/\/+$/, '');

export const fileUrl = (p) => {
  if (!p) return '';
  const origin = mediaOrigin && /^\/uploads\/(?:media|avatars)\//.test(p) ? mediaOrigin : API;
  return `${origin}${p}`;
};
export const timeAgo = (iso) => {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [name, sec] of units) {
    const n = Math.floor(s / sec);
    if (n >= 1) return `${n} ${name}${n > 1 ? 's' : ''} ago`;
  }
  return 'just now';
};
