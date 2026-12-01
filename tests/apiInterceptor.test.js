import test from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage {
  #data = new Map();

  getItem(key) {
    return this.#data.has(key) ? this.#data.get(key) : null;
  }

  setItem(key, value) {
    this.#data.set(key, String(value));
  }

  removeItem(key) {
    this.#data.delete(key);
  }

  clear() {
    this.#data.clear();
  }
}

globalThis.localStorage = new MemoryStorage();
localStorage.setItem('token', 'test-token');

const { store } = await import('../src/redux/store.js');
const { loginSuccess } = await import('../src/redux/authSlice.js');
const { default: api } = await import('../src/services/api.js');

test('attaches the bearer token to outgoing requests', async () => {
  let captured;

  api.defaults.adapter = async (config) => {
    captured = config;
    return {
      data: {},
      status: 200,
      statusText: 'OK',
      headers: {},
      config
    };
  };

  await api.get('/probe');

  const authorization = captured.headers.get
    ? captured.headers.get('Authorization')
    : captured.headers.Authorization;

  assert.equal(authorization, 'Bearer test-token');
});

test('a 401 response logs the user out and clears the stored session', async () => {
  store.dispatch(loginSuccess({ user: { id: 2, name: 'Expired' }, token: 'expired-token' }));
  assert.equal(localStorage.getItem('token'), 'expired-token');

  const originalWindow = globalThis.window;
  let redirectedTo = null;
  globalThis.window = {
    location: {
      pathname: '/articles',
      replace: (path) => {
        redirectedTo = path;
      }
    }
  };

  api.defaults.adapter = async (config) => {
    const error = new Error('Unauthorized');
    error.config = config;
    error.response = { status: 401 };
    throw error;
  };

  try {
    await assert.rejects(api.get('/protected'));

    assert.equal(store.getState().auth.token, null);
    assert.equal(store.getState().auth.user, null);
    assert.equal(localStorage.getItem('token'), null);
    assert.equal(localStorage.getItem('user'), null);
    assert.equal(redirectedTo, '/login');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('a 401 from the login endpoint does not clear an existing session', async () => {
  store.dispatch(loginSuccess({ user: { id: 3, name: 'Existing' }, token: 'valid-token' }));

  api.defaults.adapter = async (config) => {
    const error = new Error('Bad credentials');
    error.config = config;
    error.response = { status: 401, data: { message: 'Email ou mot de passe incorrect.' } };
    throw error;
  };

  await assert.rejects(api.post('/auth/login', { email: 'x', password: 'y' }));

  assert.equal(store.getState().auth.token, 'valid-token');
  assert.equal(localStorage.getItem('token'), 'valid-token');
});

test('a 401 from an older token does not clear a newer session', async () => {
  store.dispatch(loginSuccess({ user: { id: 4, name: 'New' }, token: 'new-token' }));

  api.defaults.adapter = async (config) => {
    config.headers.Authorization = 'Bearer old-token';

    const error = new Error('Unauthorized');
    error.config = config;
    error.response = { status: 401 };
    throw error;
  };

  await assert.rejects(api.get('/protected'));

  assert.equal(store.getState().auth.token, 'new-token');
  assert.equal(localStorage.getItem('token'), 'new-token');
});
