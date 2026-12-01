import axios from 'axios';
import { store } from '../redux/store.js';
import { logout } from '../redux/authSlice.js';

const api = axios.create({
  baseURL: 'http://localhost:5000/api'
});

api.interceptors.request.use((config) => {
  const token = store.getState().auth.token || localStorage.getItem('token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

function getAuthorizationToken(config) {
  const headers = config?.headers;
  const authorization = headers?.get ? headers.get('Authorization') : headers?.Authorization;

  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return null;
  }

  return authorization.slice(7);
}

function isLoginRequest(config) {
  const url = config?.url || '';
  return url.split('?')[0].replace(/\/+$/, '').endsWith('/auth/login');
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestToken = getAuthorizationToken(error.config);
    const currentToken = store.getState().auth.token;
    const isExpiredSession =
      error.response?.status === 401 &&
      !isLoginRequest(error.config) &&
      requestToken !== null &&
      requestToken === currentToken;

    if (isExpiredSession) {
      store.dispatch(logout());

      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }

    return Promise.reject(error);
  }
);

export default api;
