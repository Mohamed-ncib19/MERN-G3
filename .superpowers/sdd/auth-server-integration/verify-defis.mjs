import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';

const PROJECT = 'D:\\Study\\5eme\\MERN\\mon-blog-auth-starter';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9335;
const BASE = 'http://localhost:5173';
const API = 'http://localhost:5000/api';
const stamp = Date.now();
const USER = {
  name: `Etudiant Defi ${stamp}`,
  email: `etudiant.${stamp}@polytecsousse.tn`,
  password: 'mern2026'
};
const ARTICLE = `Article Defi 3 ${stamp}`;

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) process.exitCode = 1;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(fn, label, timeout = 15000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      if (await fn()) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(200);
  }
  throw new Error(`Timeout waiting for ${label}${lastError ? `: ${lastError.message}` : ''}`);
}

const apiProcess = spawn(process.execPath, ['server/server.js'], {
  cwd: PROJECT,
  stdio: 'ignore'
});

let vite;
let chrome;
let ws;
let userDataDir;

try {
  await waitFor(async () => (await fetch(`${API}/articles`)).ok, 'Express API');
  check('Express API started for Défi verification', true);

  vite = await createServer({
    root: PROJECT,
    logLevel: 'error',
    server: { port: 5173, strictPort: true, open: false }
  });
  await vite.listen();
  await waitFor(async () => (await fetch(BASE)).ok, 'Vite dev server');
  check('Vite dev server started on 5173', true);

  userDataDir = await mkdtemp(path.join(tmpdir(), 'opencode-chrome-'));
  chrome = spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--user-data-dir=${userDataDir}`,
    `--remote-debugging-port=${PORT}`,
    'about:blank'
  ], { stdio: 'ignore' });

  await waitFor(async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok, 'Chrome CDP');
  const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('No Chrome page target');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let nextId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    }
  };

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  async function evaluate(expression) {
    const response = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || 'Evaluation failed');
    }
    return response.result.value;
  }

  async function navigate(url) {
    await send('Page.navigate', { url });
    await waitFor(
      () => evaluate("document.readyState === 'complete' && document.querySelector('#root')?.children.length > 0"),
      `load ${url}`
    );
    await sleep(250);
  }

  const currentPath = () => evaluate('location.pathname');
  const bodyHas = (text) => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);
  const fillInput = (selector, value) => evaluate(`(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    const proto = element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    descriptor.set.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  const submit = () => evaluate("document.querySelector('button[type=submit]').click()");

  await send('Page.enable');
  await send('Runtime.enable');

  // Défi 3 — register a second account
  await navigate(`${BASE}/register`);
  await fillInput('input[type=text]', USER.name);
  await fillInput('input[type=email]', USER.email);
  await fillInput('input[type=password]', USER.password);
  await submit();
  await waitFor(async () => (await currentPath()) === '/login', 'register redirect to /login');
  check('Registration redirects to /login', true);

  await fillInput('input[type=email]', USER.email);
  await fillInput('input[type=password]', USER.password);
  await submit();
  await waitFor(async () => (await currentPath()) === '/articles', 'second-account login');
  const session = await evaluate(`({
    token: localStorage.getItem('token'),
    user: JSON.parse(localStorage.getItem('user') || 'null'),
    nav: document.querySelector('header')?.innerText || ''
  })`);
  check('Second account can log in', (await currentPath()) === '/articles');
  check('Redux session stores the second account', session.user?.email === USER.email);
  check('Navbar shows the second account', session.nav.includes(USER.name));

  // Défi 3 — publish and check the author comes from the JWT
  await navigate(`${BASE}/nouveau`);
  await fillInput('input[type=text]', ARTICLE);
  await fillInput('select', 'Architecture');
  await fillInput('textarea', 'Verification du Defi 3 avec un second compte.');
  await submit();
  await waitFor(async () => (await currentPath()) === '/articles', 'publish with second account');
  await waitFor(() => bodyHas(ARTICLE), 'new article in catalogue');
  check('Second account can publish with its JWT', await bodyHas(ARTICLE));

  await evaluate(`(() => {
    const card = [...document.querySelectorAll('.card')].find((item) => item.innerText.includes(${JSON.stringify(ARTICLE)}));
    card.querySelector('a').click();
    return true;
  })()`);
  await waitFor(async () => /^\/articles\/\d+$/.test(await currentPath()), 'article detail');
  await waitFor(() => bodyHas(USER.name), 'author rendered in detail');
  check('Article author is req.user.name from the JWT', await bodyHas(USER.name));

  await evaluate(`[...document.querySelectorAll('button')].find((button) => button.innerText.includes('Supprimer')).click()`);
  await waitFor(async () => (await currentPath()) === '/articles', 'cleanup delete');
  await sleep(300);
  check('Second account can delete its article', !(await bodyHas(ARTICLE)));

  // Défi 2 — invalid token triggers the 401 response interceptor
  await navigate(`${BASE}/articles`);
  await evaluate(`localStorage.setItem('token', 'invalid-token')`);
  await navigate(`${BASE}/nouveau`);
  await waitFor(async () => (await currentPath()) === '/nouveau', 'protected page with invalid token');
  await fillInput('input[type=text]', `Article 401 ${stamp}`);
  await fillInput('textarea', 'Ce POST doit echouer avec 401.');
  await submit();
  await waitFor(async () => (await currentPath()) === '/login', '401 auto-logout redirect', 20000);
  const after401 = await evaluate(`({ token: localStorage.getItem('token'), user: localStorage.getItem('user') })`);
  check('401 response redirects to /login', (await currentPath()) === '/login');
  check('401 response clears the stored session', after401.token === null && after401.user === null);

  await navigate(`${BASE}/nouveau`);
  await waitFor(async () => (await currentPath()) === '/login', 'guard after 401 logout');
  check('Guard is re-armed after the automatic logout', (await currentPath()) === '/login');
} catch (error) {
  check('Défi E2E run completed', false, error.message);
} finally {
  try { ws?.close(); } catch {}
  if (chrome?.pid) spawnSync('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
  if (vite) await vite.close().catch(() => {});
  if (apiProcess.pid) spawnSync('taskkill', ['/PID', String(apiProcess.pid), '/T', '/F'], { stdio: 'ignore' });
  if (userDataDir) await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
}

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exitCode = 1;
