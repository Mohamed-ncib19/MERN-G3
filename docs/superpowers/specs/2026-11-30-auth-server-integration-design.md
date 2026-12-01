# Auth + Server Integration — Design

Date: 2026-11-30
Project: `mon-blog-auth-starter` (MERN S8)

## Intent

Finish the starter so the React client talks to the Express + JWT API end to end:
sign in, keep the session across reloads, publish protected articles, and delete them.

## Goals

- Log in through `POST /api/auth/login` and store `{ user, token }` in Redux.
- Persist the session in `localStorage` and restore it on startup.
- Attach `Authorization: Bearer <token>` to every API request.
- Protect `/nouveau` behind authentication and redirect visitors to `/login`.
- Reflect auth state in the navbar (user name, logout, connexion link).
- Only show the delete button when authenticated.
- Keep the existing French UI and inline styles.

## Non-goals

- Server-side database persistence (API stays in-memory).
- Refresh tokens, token expiry UX, or role-based authorization beyond the current `author` role.
- Auto-login after registration (registration keeps redirecting to `/login`).
- Visual redesign or new dependencies.

## Approaches

1. **Full auth wiring (chosen)** — complete the starter's TODO stages: Redux auth slice/store,
   axios interceptor, real login, protected route, navbar state. Matches the course intent and
   makes every existing screen work against the server.
2. **Minimal connection only** — leave the TODOs and only verify URL/CORS/endpoints. Rejected:
   public reads work, but login and protected writes stay broken (401).

## Design

- `src/redux/authSlice.js` — state `{ user, token }`, hydrated from `localStorage`; reducers
  `loginSuccess`, `logout`.
- `src/redux/store.js` — `configureStore` with the `auth` reducer.
- `src/main.jsx` — wrap `<App />` in `<Provider store={store}>`.
- `src/services/api.js` — request interceptor reads `store.getState().auth.token` (fallback
  `localStorage`) and sets the `Authorization` header.
- `src/pages/Login.jsx` — POST credentials, dispatch `loginSuccess`, persist session, navigate
  to `/articles` (or back to the page that requested login).
- `src/components/ProtectedRoute.jsx` — redirects unauthenticated users to `/login`.
- `src/App.jsx` — wrap `/nouveau` with `ProtectedRoute`.
- `src/components/Navbar.jsx` — show the connected user and a logout button; hide `Connexion`
  when signed in.
- `src/pages/ArticleDetail.jsx` — render `Supprimer` only when a user is signed in; handle 401.

## Verification

- `npm run build` passes.
- API smoke tests: login returns a JWT; the token authorizes `POST /api/articles`.
- Manual flow: login → publish → see article → delete → logout → `/nouveau` redirects to `/login`.
