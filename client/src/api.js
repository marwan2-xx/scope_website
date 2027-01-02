const mediaOrigin = import.meta.env.VITE_MEDIA_URL?.replace(/\/+$/, '');
export const API = (
  (!import.meta.env.DEV && mediaOrigin) ||
  import.meta.env.VITE_API_URL ||
  'http://localhost:5000'
).replace(/\/+$/, '');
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

function uploadMultipart(formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API}/api/clips`);
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch {}
      xhr.status >= 200 && xhr.status < 300
        ? resolve(data)
        : reject(new ApiError(toMessage(data, 'Upload failed'), xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("Cannot reach the server", 0));
    xhr.send(formData);
  });
}

function putToStorage(uploadUrl, file, contentType, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError('Upload failed', xhr.status));
    };
    xhr.onerror = () => reject(new ApiError("Cannot reach media storage", 0));
    xhr.send(file);
  });
}

export async function uploadClip(formData, onProgress) {
  const file = formData.get('video');
  if (!(file instanceof File)) return uploadMultipart(formData, onProgress);

  const init = await api.post('/clips/upload-url', {
    contentType: file.type,
    size: file.size,
  });
  if (!init.uploadUrl) return uploadMultipart(formData, onProgress);

  await putToStorage(init.uploadUrl, file, file.type, onProgress);

  const payload = { objectKey: init.objectKey };
  for (const field of ['title', 'description', 'game']) {
    const value = formData.get(field);
    if (value !== null) payload[field] = String(value);
  }
  return api.post('/clips/direct', payload);
}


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
