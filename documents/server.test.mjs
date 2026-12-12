import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdtemp, writeFile, mkdir, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const testSecret = 'test-only-jwt-secret';
const listen = async (server) => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
};

const readConfig = (html) => JSON.parse(html.match(/const config = (.*); new DocsAPI/)[1]);

test('OnlyOffice opens files through signed read-only sessions', async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), 'win7folio-onlyoffice-'));
  const root = path.join(directory, 'documents');
  const userRoot = path.join(directory, 'user-documents');
  await mkdir(root);
  await mkdir(userRoot);
  await mkdir(path.join(root, 'Sous-dossier été'));
  await writeFile(path.join(userRoot, 'CV été.docx'), 'user document');
  await writeFile(path.join(root, 'CV été.docx'), 'test document');
  await writeFile(path.join(root, 'other.docx'), 'other document');
  await writeFile(path.join(root, 'report.xlsx'), 'spreadsheet');
  await writeFile(path.join(root, 'Sous-dossier été', 'présentation.pptx'), 'nested document');
  await writeFile(path.join(root, 'ignore.txt'), 'unsupported document');
  await writeFile(path.join(directory, 'private.docx'), 'private document');
  await symlink(path.join(directory, 'private.docx'), path.join(root, 'outside.docx'));

  const reservation = http.createServer();
  const port = await listen(reservation);
  await new Promise((resolve) => reservation.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const child = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    env: {
      ...process.env,
      DOCUMENTS_ROOT: root,
      USER_DOCUMENTS_ROOT: userRoot,
      DOCUMENTS_INTERNAL_URL: base,
      DOCUMENTS_DOWNLOAD_URL: `${base}/api/documents/files`,
      ONLYOFFICE_PUBLIC_URL: 'https://onlyoffice.example.test',
      ONLYOFFICE_JWT_SECRET: testSecret,
      NODE_ENV: 'test',
      PORT: String(port),
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let diagnostics = '';
  child.stderr.on('data', (chunk) => { diagnostics += chunk; });
  t.after(async () => {
    if (child.exitCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    await rm(directory, { recursive: true, force: true });
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { ready = (await fetch(`${base}/healthz`)).ok; } catch { /* starting */ }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  assert.ok(ready, diagnostics);
  const open = (source) => fetch(`${base}/api/office/open?path=${encodeURIComponent(source)}`);
  const indexResponse = await fetch(`${base}/api/documents/index`);
  assert.equal(indexResponse.status, 200);
  const documentIndex = await indexResponse.json();
  await t.test('indexes supported documents recursively without escaping symlinks', () => {
    const indexedByPath = new Map(documentIndex.files.map((file) => [file.path, file]));
    assert.ok(indexedByPath.has('C:/User/Documents'));
    assert.ok(indexedByPath.has('C:/User/Documents/Sous-dossier été'));
    assert.equal(
      indexedByPath.get('C:/User/Documents/Sous-dossier été/présentation.pptx').data,
      JSON.stringify('/documents/Sous-dossier%20%C3%A9t%C3%A9/pr%C3%A9sentation.pptx'),
    );
    assert.equal(indexedByPath.has('C:/User/Documents/ignore.txt'), false);
    assert.equal(indexedByPath.has('C:/User/Documents/outside.docx'), false);
  });
  const response = await open('/documents/CV%20%C3%A9t%C3%A9.docx');
  assert.equal(response.status, 200);
  const html = await response.text();
  const config = readConfig(html);
  const documentUrl = new URL(config.document.url);
  const token = documentUrl.searchParams.get('access_token');

  await t.test('loads the configured remote OnlyOffice API with read-only configuration', () => {
    assert.match(html, /src="https:\/\/onlyoffice\.example\.test\/web-apps\/apps\/api\/documents\/api\.js"/);
    assert.equal(config.documentType, 'word');
    assert.equal(config.document.fileType, 'docx');
    assert.equal(config.document.title, 'CV été.docx');
    assert.equal(config.editorConfig.mode, 'view');
    assert.equal(config.editorConfig.lang, 'fr');
    assert.deepEqual(config.document.permissions, { edit: false, comment: false, review: false });
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    assert.match(response.headers.get('content-security-policy'), /script-src[^;]*https:\/\/onlyoffice\.example\.test/);
    assert.match(response.headers.get('content-security-policy'), /connect-src[^;]*https:\/\/onlyoffice\.example\.test/);
    assert.match(response.headers.get('content-security-policy'), /frame-src[^;]*https:\/\/onlyoffice\.example\.test/);
  });
  await t.test('configuration JWT is signed with the configured secret', () => {
    const [header, payload, signature] = config.token.split('.');
    const value = `${header}.${payload}`;
    const expected = createHmac('sha256', testSecret).update(value).digest('base64url');
    assert.equal(signature, expected);
    assert.deepEqual(JSON.parse(Buffer.from(payload, 'base64url')), {
      document: config.document,
      documentType: config.documentType,
      editorConfig: config.editorConfig,
    });
  });
  await t.test('document server can fetch the exact file bytes', async () => {
    assert.equal(documentUrl.origin, base);
    assert.match(documentUrl.pathname, /^\/api\/documents\/files\//);
    const result = await fetch(documentUrl);
    assert.equal(result.status, 200);
    assert.equal(await result.text(), 'test document');
    assert.match(result.headers.get('content-type'), /wordprocessingml/);
  });
  await t.test('spreadsheet extensions map to OnlyOffice cell documents', async () => {
    const spreadsheetResponse = await open('/documents/report.xlsx');
    assert.equal(readConfig(await spreadsheetResponse.text()).documentType, 'cell');
  });
  await t.test('write requests are rejected', async () => {
    assert.equal((await fetch(documentUrl, { method: 'POST', body: 'overwrite' })).status, 405);
  });
  await t.test('missing and forged tokens are rejected', async () => {
    assert.equal((await fetch(`${base}${documentUrl.pathname}`)).status, 401);
    documentUrl.searchParams.set('access_token', `${token}tampered`);
    assert.equal((await fetch(documentUrl)).status, 401);
  });
  await t.test('a token cannot be reused for another file', async () => {
    const otherConfig = readConfig(await (await open('/documents/other.docx')).text());
    const otherUrl = new URL(otherConfig.document.url);
    otherUrl.searchParams.set('access_token', token);
    assert.equal((await fetch(otherUrl)).status, 401);
  });
  await t.test('user documents remain isolated and readable', async () => {
    const userConfig = readConfig(await (await open('/user-documents/CV%20%C3%A9t%C3%A9.docx')).text());
    const contents = await fetch(userConfig.document.url);
    assert.equal(contents.status, 200);
    assert.equal(await contents.text(), 'user document');
    assert.equal((await open('/user-documents/../documents/CV%20%C3%A9t%C3%A9.docx')).status, 403);
  });
  await t.test('missing files, unsupported formats and external URLs are rejected', async () => {
    assert.equal((await open('/documents/missing.docx')).status, 404);
    assert.equal((await open('/documents/script.js')).status, 400);
    assert.equal((await open('https://other.example/document.docx')).status, 400);
  });
  await t.test('directory traversal and escaping symlinks are rejected', async () => {
    assert.equal((await open('/documents/../private.docx')).status, 403);
    assert.equal((await open('/documents/%2e%2e/private.docx')).status, 403);
    assert.equal((await open('/documents/outside.docx')).status, 403);
  });
});

test('production requires a shared secret and HTTPS OnlyOffice download origins', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'win7folio-config-'));
  const serverPath = fileURLToPath(new URL('./server.mjs', import.meta.url));
  const runWith = (overrides) => spawnSync(process.execPath, [serverPath], {
    env: {
      ...process.env,
      DOCUMENTS_ROOT: directory,
      NODE_ENV: 'production',
      ONLYOFFICE_JWT_SECRET: testSecret,
      ONLYOFFICE_PUBLIC_URL: 'https://onlyoffice.example.test',
      DOCUMENTS_DOWNLOAD_URL: 'https://www.example.test/api/documents/files',
      ...overrides,
    },
    encoding: 'utf8',
    timeout: 5000,
  });
  try {
    const missingSecret = runWith({ ONLYOFFICE_JWT_SECRET: '' });
    assert.notEqual(missingSecret.status, 0);
    assert.match(missingSecret.stderr, /ONLYOFFICE_JWT_SECRET is required/);

    const insecureDownload = runWith({ DOCUMENTS_DOWNLOAD_URL: 'http://www.example.test/api/documents/files' });
    assert.notEqual(insecureDownload.status, 0);
    assert.match(insecureDownload.stderr, /DOCUMENTS_DOWNLOAD_URL must use HTTPS/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
