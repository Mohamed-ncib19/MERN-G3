# Auth + Server Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Connect the React client to the existing Express/JWT API end to end: real login, persistent session, authenticated requests, protected publishing, and a guarded delete action.

**Architecture:** Redux Toolkit owns `{ user, token }`, hydrated from `localStorage`. An axios request interceptor attaches the bearer token; `ProtectedRoute` reads the same store to gate `/nouveau`; the navbar and article detail reflect the session.

**Tech Stack:** React 18, Vite 5, React Router 6, Redux Toolkit, react-redux, axios.

**Spec:** `docs/superpowers/specs/2026-11-30-auth-server-integration-design.md`

## Global Constraints

- No new dependencies: use the packages already in `package.json`.
- Keep the existing French copy, inline styles, and file layout.
- The API runs at `http://localhost:5000/api`; CORS already allows `http://localhost:5173`.
- This directory is not a git repository, so there are no commit steps; each task ends with a build or behavior check instead.

## Review Focus

- Corrupt or missing `localStorage.user` must not crash app startup.
- A missing or expired token must surface the API error instead of crashing the page.
- Reloading while signed in must keep the session and the protected page accessible.
- Logging out, then revisiting `/nouveau`, must redirect to `/login`.
- Login reached from a protected page must return the user to that page, not always `/articles`.

---

### Task 1: Auth state, store, and JWT interceptor

**Files:**
- Create: `src/redux/authSlice.js`
- Create: `src/redux/store.js`
- Modify: `src/main.jsx`
- Modify: `src/services/api.js`

**Interfaces:**
- Produces: `loginSuccess(payload: { user: object, token: string })`, `logout()`, default `authReducer`
- Produces: `store` with shape `{ auth: { user: object | null, token: string | null } }`

- [x] **Step 1: Create `src/redux/authSlice.js` with a safe session hydration helper**

Read `localStorage.getItem('user')` inside a `try/catch`; return `null` on malformed JSON. Read `localStorage.getItem('token')`. Use those as `initialState`.

Reducers:
- `loginSuccess(state, action)` sets `state.user`/`state.token` from `action.payload` and writes `token` and `JSON.stringify(user)` to `localStorage`.
- `logout(state)` clears both state fields and both `localStorage` keys.

Export `{ loginSuccess, logout }` and the default reducer.

- [x] **Step 2: Create `src/redux/store.js`**

`configureStore({ reducer: { auth: authReducer } })`, export `store` as a named export.

- [x] **Step 3: Wrap the app in `Provider` in `src/main.jsx`**

Import `{ Provider }` from `react-redux` and `{ store }` from `./redux/store`; wrap `<BrowserRouter>` (or `<App />`) so every component can use the store.

- [x] **Step 4: Attach the JWT in `src/services/api.js`**

Import `{ store }`; add:

```js
api.interceptors.request.use((config) => {
  const token = store.getState().auth.token || localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
```

Remove the two `TODO Etape 2` comments.

- [x] **Step 5: Verify the build**

Run: `npm run build`
Expected: build completes with no errors.

- [x] **Step 6: Verify reducer behavior without a browser**

Run a one-off Node check that stubs `localStorage`, imports `authSlice.js`, dispatches `loginSuccess`, then `logout`, and asserts the state and stored keys. Expected: both transitions match.

---

### Task 2: Real login against the API

**Files:**
- Modify: `src/pages/Login.jsx`

**Interfaces:**
- Consumes: `loginSuccess` from `../redux/authSlice`, `useDispatch` from `react-redux`
- Consumes: `GET /api/auth/login` response `{ token, user }`

- [x] **Step 1: Replace the TODO block in `handleSubmit`**

```js
const res = await api.post('/auth/login', { email, password });
dispatch(loginSuccess({ token: res.data.token, user: res.data.user }));
const from = location.state?.from?.pathname || '/articles';
navigate(from, { replace: true });
```

Import `useLocation` from `react-router-dom`, `useDispatch` from `react-redux`, and `loginSuccess` from `../redux/authSlice`. Keep the existing error message behavior.

- [x] **Step 2: Verify login with the running API**

Run the dev server and submit the prefilled account (`etudiant@polytecsousse.tn` / `mern2026`). Expected: redirect to `/articles`, Redux DevTools (or the navbar after Task 3) shows the user, and `localStorage.token` exists.

---

### Task 3: Protected route and authenticated navbar

**Files:**
- Create: `src/components/ProtectedRoute.jsx`
- Modify: `src/App.jsx`
- Modify: `src/components/Navbar.jsx`

**Interfaces:**
- Consumes: `state.auth.user` from the store
- Produces: `<ProtectedRoute>{children}</ProtectedRoute>`; redirects to `/login` with `state.from = location`

- [x] **Step 1: Create `src/components/ProtectedRoute.jsx`**

Use `useSelector((state) => state.auth.user)` and `useLocation()`. If no user, return `<Navigate to="/login" replace state={{ from: location }} />`; otherwise return `children`.

- [x] **Step 2: Wrap `/nouveau` in `src/App.jsx`**

Import `ProtectedRoute` and change the route element to `<ProtectedRoute><ArticleCreate /></ProtectedRoute>`. Remove the `TODO Etape 4` comment.

- [x] **Step 3: Update `src/components/Navbar.jsx`**

Read `user` via `useSelector`. When signed in:
- Show `Connecté : {user.name}`.
- Show a `Se déconnecter` button that dispatches `logout()` and navigates to `/login`.
- Hide the `Connexion` link.

When signed out, keep the `Connexion` link and hide the user/logout block.

- [x] **Step 4: Verify guard and session persistence**

While signed out, open `/nouveau`; expected redirect to `/login`. Sign in; expected return to `/nouveau`. Reload the page; expected still signed in. Log out; expected navbar returns to `Connexion`.

Run: `npm run build`
Expected: build completes with no errors.

---

### Task 4: Delete guard on article detail

**Files:**
- Modify: `src/pages/ArticleDetail.jsx`

**Interfaces:**
- Consumes: `state.auth.user` from the store
- Consumes: `DELETE /api/articles/:id` requiring a bearer token

- [x] **Step 1: Read the user and expose errors**

Add `useSelector((state) => state.auth.user)` and a local `error` state. Wrap `handleDelete` in `try/catch`; set the API message (fallback `Suppression impossible.`) on failure. Render only `Supprimer (JWT)` when `user` is truthy, and render the error in the existing error style when present.

- [x] **Step 2: Verify the full flow**

With the API on port 5000 and Vite on 5173:
1. Log in.
2. Publish an article; expected it appears at the top of `/articles`.
3. Open it; expected `Supprimer (JWT)` is visible.
4. Delete it; expected return to `/articles` without the article.
5. Log out, open one article; expected the delete button is absent.
6. Try `POST /api/articles` without a token with curl; expected 401.

Run: `npm run build`
Expected: production build passes.
