import { createSlice } from '@reduxjs/toolkit';

function readSession() {
  if (typeof localStorage === 'undefined') {
    return { user: null, token: null };
  }

  const token = localStorage.getItem('token');

  try {
    const rawUser = localStorage.getItem('user');
    return { user: rawUser ? JSON.parse(rawUser) : null, token };
  } catch {
    return { user: null, token };
  }
}

const initialState = readSession();

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginSuccess(state, action) {
      const { user, token } = action.payload;
      state.user = user;
      state.token = token;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
    },
    logout(state) {
      state.user = null;
      state.token = null;
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  }
});

export const { loginSuccess, logout } = authSlice.actions;
export default authSlice.reducer;
