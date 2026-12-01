# SDD ledger — plan: docs/superpowers/plans/2026-11-30-auth-server-integration.md

Setup: workspace is not a git repository, so there is no worktree, no commits, and no merge base.
Work is done in place. Verification relies on Node tests, `npm run build`, and live API checks.

Pre-flight:
- Task 1 produces auth state and interceptor; Tasks 2–4 consume `state.auth.user` and the `loginSuccess` action. No conflicts found.
- Plan approval covers build/API/manual verification; no test framework is in the project and the design forbids new dependencies.
- TDD ruling: use Node's built-in test runner for the new pure auth logic and axios interceptor (no new dependency). UI tasks are verified by build plus live API/browser flow, as the approved plan states.

Task 1: complete — authSlice, store, Provider, JWT interceptor.
- Tests: `node --test tests/authSlice.test.js tests/apiInterceptor.test.js` → 4/4 pass.
- Build: `npm run build` → pass.
- Ruling: added explicit `.js` extensions in `store.js` and `api.js` so Node's test runner can load the same modules Vite uses. No behavior change.

Task 2: complete — Login calls the API, dispatches loginSuccess, and redirects to the requested page.
- Live E2E (headless Chrome + CDP): login from `/nouveau` returns to `/nouveau`; token/user stored; navbar shows the user.

Task 3: complete — ProtectedRoute, guarded `/nouveau`, navbar logout.
- Live E2E: signed-out `/nouveau` → `/login`; signed-in `/nouveau` stays; session survives a full page navigation; logout clears storage and re-arms the guard.

Task 4: complete — delete action only for signed-in users, with API error handling.
- Live E2E: delete visible and working while signed in; hidden while signed out; article removed from the list.

Full live E2E (Étapes 1–4 + Défi 1): 15/15 checks passed.
Cleanup: test articles removed; the API is back to its 3 seeded articles.

PDF follow-up — remaining Défis:
- Défi 2: complete — 401 response interceptor dispatches `logout()` and redirects to `/login`.
  - RED: new test failed with token still `expired-token`.
  - GREEN: `node --test tests/authSlice.test.js tests/apiInterceptor.test.js` → 5/5 pass.
  - Build: `npm run build` → pass.
- Défi 3: complete — registered a second account through `/register`, logged in, published, verified the author is `req.user.name`, deleted the test article.
- Défi E2E script: `.superpowers/sdd/auth-server-integration/verify-defis.mjs` → 12/12 checks.
  - Includes simulated invalid token: POST `/api/articles` → 401, session cleared, redirect `/login`, guard re-armed.
- Servers are not left running by the verification script; it starts and stops its own API/Vite processes.

PDF structure alignment:
- Created `server/middleware/authMiddleware.js` exporting `JWT_SECRET` and `protect`.
- Created `server/routes/authRoutes.js` with `/register` and `/login`, holding the in-memory users.
- `server/server.js` now imports and mounts `authRoutes`, imports `protect`, and keeps only the article routes/data.
- Aligned `JWT_SECRET` with the PDF value `polytech_mern_2026_secret_key`.
- Exported the named `authSlice` as shown in the PDF.
- Verification after refactor: 5/5 unit tests, `npm run build` pass, 15/15 UI E2E, 12/12 Défi E2E.

Final review findings:
- Important: 401 handler logged out on failed login / late stale-token 401.
  - Fixed: skip `/auth/login`, and only log out when the failed request's bearer token matches the current store token.
  - RED: new login-401 and stale-token tests failed (token null).
  - GREEN: `node --test tests/authSlice.test.js tests/apiInterceptor.test.js` → 7/7 pass; build passes; Défi E2E 12/12.
- Important: delete is authentication-only, not owner-only.
  - Ruling: keep as-is — the PDF's Défi 1 specifies auth-only delete, the starter has no author id, and the course UI/server both follow that rule. Cost if wrong: any registered account can delete any article in this demo. Ownership should be a separate change if required outside the course.
- Minor (deferred): 401 redirect uses a full reload, losing the return path and unsaved form state.
- Minor (deferred): corrupt `user` + valid `token` hydration remains inconsistent; the token is kept, UI shows signed out.
- Minor (deferred): ArticleDetail swallows GET errors and can show "Chargement..." indefinitely.
- Minor (deferred): test coverage for trailing-slash `/login`, late 401 after navigation, and a real browser bad-login case.

Final review: complete (independent subagent).
