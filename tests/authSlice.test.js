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

const { default: authReducer, loginSuccess, logout } = await import('../src/redux/authSlice.js');

test('loginSuccess stores the session in state and localStorage', () => {
  const state = authReducer(
    undefined,
    loginSuccess({ user: { id: 1, name: 'Etudiant' }, token: 'jwt-1' })
  );

  assert.deepEqual(state, { user: { id: 1, name: 'Etudiant' }, token: 'jwt-1' });
  assert.equal(localStorage.getItem('token'), 'jwt-1');
  assert.deepEqual(JSON.parse(localStorage.getItem('user')), { id: 1, name: 'Etudiant' });
});

test('logout clears the session from state and localStorage', () => {
  localStorage.setItem('token', 'jwt-1');
  localStorage.setItem('user', JSON.stringify({ id: 1 }));

  const state = authReducer({ user: { id: 1 }, token: 'jwt-1' }, logout());

  assert.deepEqual(state, { user: null, token: null });
  assert.equal(localStorage.getItem('token'), null);
  assert.equal(localStorage.getItem('user'), null);
});

test('hydrates a saved token and tolerates corrupt user JSON', async () => {
  localStorage.setItem('token', 'saved-token');
  localStorage.setItem('user', '{not-json');

  const { default: freshReducer } = await import('../src/redux/authSlice.js?corrupt-session');

  assert.deepEqual(freshReducer(undefined, { type: '@@INIT' }), {
    user: null,
    token: 'saved-token'
  });
});
