// Registration, login and logout forms
import { api } from './api.js';
import { showStatus, showError, formValues } from './ui.js';

/** @param {(user: object|null) => void} onChange called whenever the logged-in user changes */
export function initAuth(onChange) {
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const data = await api.post('/auth/login', formValues(loginForm), { loading: 'Logging in…' });
      loginForm.reset();
      showStatus(data.message, 'success');
      onChange(data.user);
    } catch (error) {
      showError(error);
    }
  });

  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const data = await api.post('/auth/register', formValues(registerForm), { loading: 'Creating your account…' });
      registerForm.reset();
      showStatus(data.message, 'success');
      onChange(data.user);
    } catch (error) {
      showError(error);
    }
  });

  document.getElementById('logout').addEventListener('click', async () => {
    try {
      const data = await api.post('/auth/logout', {}, { loading: 'Logging out…' });
      showStatus(data.message, 'success');
      onChange(null);
    } catch (error) {
      showError(error);
    }
  });
}

/** Asks the server who is logged in (also fetches the CSRF token) */
export async function currentUser() {
  const data = await api.get('/auth/me', null, { loading: false });
  return data.user;
}
