// The one central API client: every fetch() in the app goes through request().
// It sends JSON, adds the CSRF token, and turns error responses into Errors
// carrying the server's message.

import { showStatus, hideStatus } from './ui.js';

const BASE = 'api/index.php';
let csrfToken = '';

/** The server returns a fresh token after login/logout; remember it */
export function setCsrfToken(token) {
  csrfToken = token;
}

/**
 * @param {string} method GET, POST, PUT or DELETE
 * @param {string} path e.g. "/tracks/3"
 * @param {object|null} body sent as JSON
 * @param {{params?:object, loading?:string|false}} options query string, loading message
 */
export async function request(method, path, body = null, { params = null, loading = 'Loading…' } = {}) {
  const url = `${BASE}${path}${params ? `?${new URLSearchParams(params)}` : ''}`;
  const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (method !== 'GET') {
    options.headers['X-CSRF-Token'] = csrfToken;
  }
  if (body !== null) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  if (loading) showStatus(loading, 'loading');
  let response;
  let data;
  try {
    response = await fetch(url, options);
    data = await response.json();
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  } finally {
    if (loading) hideStatus();
  }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  if (data.csrf) setCsrfToken(data.csrf);
  return data;
}

export const api = {
  get: (path, params, options = {}) => request('GET', path, null, { ...options, params }),
  post: (path, body, options) => request('POST', path, body, options),
  put: (path, body, options) => request('PUT', path, body, options),
  delete: (path, options) => request('DELETE', path, null, options),
};
