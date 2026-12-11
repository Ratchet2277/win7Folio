import http from 'node:http';
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { isOfficeDocument, officeDocumentType, officeExtension, officeTypes } from '../shared/office.mjs';

const root = await realpath(process.env.DOCUMENTS_ROOT || 'public/documents');
const userRoot = process.env.USER_DOCUMENTS_ROOT ? await realpath(process.env.USER_DOCUMENTS_ROOT) : null;
const secret = randomBytes(32);
const jwtSecret = process.env.ONLYOFFICE_JWT_SECRET || 'win7folio-development-secret';
const documentsUrl = process.env.DOCUMENTS_INTERNAL_URL || 'http://documents:3000';
const lifetime = 60 * 60 * 1000;

const fail = (status, message) => Object.assign(new Error(message), { status });
const signature = (value) => createHmac('sha256', secret).update(value).digest('base64url');
const issueToken = (id, expiry) => `${expiry}.${signature(`${id}:${expiry}`)}`;
const jwt = (payload) => {
  const encodedHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const value = `${encodedHeader}.${encodedPayload}`;
  return `${value}.${createHmac('sha256', jwtSecret).update(value).digest('base64url')}`;
};

const validToken = (id, token) => {
  const [expiry, supplied, extra] = String(token || '').split('.');
  if (extra || !/^\d+$/.test(expiry) || Number(expiry) <= Date.now() || !supplied) return false;
  const expected = Buffer.from(signature(`${id}:${expiry}`));
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const resolveDocument = async (relative, documentRoot = root) => {
  if (!relative || relative.includes('\0') || relative.includes('\\')
    || path.isAbsolute(relative) || !isOfficeDocument(relative)) {
    throw fail(400, 'Document non pris en charge.');
  }
  const filename = await realpath(path.resolve(documentRoot, relative));
  if (!filename.startsWith(`${documentRoot}${path.sep}`)) throw fail(403, 'Accès refusé.');
  const info = await stat(filename);
  if (!info.isFile()) throw fail(404, 'Document introuvable.');
  return { filename, info };
};

const resolveSource = async (source) => {
  const prefix = source.startsWith('/user-documents/') && userRoot
    ? '/user-documents/' : '/documents/';
  if (!source.startsWith(prefix)) throw fail(400, 'Document non pris en charge.');
  let relative;
  try { relative = decodeURIComponent(source.slice(prefix.length)); }
  catch { throw fail(400, 'Chemin de document invalide.'); }
  return { ...await resolveDocument(relative, prefix === '/documents/' ? root : userRoot), relative };
};

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://documents');
    response.setHeader('Cache-Control', 'no-store');
    if (request.method !== 'GET') throw fail(405, 'Lecture seule.');

    if (url.pathname === '/healthz') {
      response.end('ok');
      return;
    }

    if (url.pathname === '/api/office/open') {
      const source = url.searchParams.get('path') || '';
      const { filename, info, relative } = await resolveSource(source);
      const id = Buffer.from(source).toString('base64url');
      const expiry = Date.now() + lifetime;
      const extension = officeExtension(relative);
      const accessToken = issueToken(id, expiry);
      const documentUrl = new URL(`/files/${id}`, documentsUrl);
      documentUrl.searchParams.set('access_token', accessToken);
      const config = {
        document: {
          fileType: extension,
          key: createHash('sha256').update(`${source}:${info.size}:${info.mtimeMs}`).digest('hex'),
          title: path.basename(filename),
          url: documentUrl.toString(),
          permissions: { edit: false, comment: false, review: false },
        },
        documentType: officeDocumentType(extension),
        editorConfig: {
          mode: 'view',
          lang: 'fr',
          user: { id: 'visitor', name: 'Visiteur' },
        },
      };
      const signedConfig = { ...config, token: jwt(config) };
      const nonce = randomBytes(18).toString('base64');
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.setHeader('Content-Security-Policy', `default-src 'none'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; frame-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'self'`);
      const json = JSON.stringify(signedConfig).replace(/</g, '\\u003c');
      response.end(`<!doctype html><html lang="fr" style="height:100%"><head><meta charset="utf-8"><title>Lecture du document</title></head>
        <body style="margin:0;height:100%;overflow:hidden"><div id="office-editor"></div>
        <script nonce="${nonce}" src="/onlyoffice/web-apps/apps/api/documents/api.js"></script>
        <script nonce="${nonce}">const config = ${json}; new DocsAPI.DocEditor('office-editor', { ...config, width: '100%', height: '100%' });</script></body></html>`);
      return;
    }

    const match = url.pathname.match(/^\/files\/([A-Za-z0-9_-]+)$/);
    if (!match) throw fail(404, 'Page introuvable.');
    const [, id] = match;
    if (!validToken(id, url.searchParams.get('access_token'))) throw fail(401, 'Session expirée ou invalide.');
    const source = Buffer.from(id, 'base64url').toString('utf8');
    const { filename, info, relative } = await resolveSource(source);
    response.setHeader('Content-Type', officeTypes[officeExtension(relative)]);
    response.setHeader('Content-Length', info.size);
    response.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(path.basename(filename))}`);
    await pipeline(createReadStream(filename), response);
    return;
  } catch (error) {
    if (response.headersSent) { response.destroy(); return; }
    response.statusCode = error.status || (error.code === 'ENOENT' ? 404 : 503);
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.end(error.status ? error.message : response.statusCode === 404
      ? 'Document introuvable.' : 'Le service de documents est indisponible. Réessayez dans quelques instants.');
  }
});

server.listen(Number(process.env.PORT || 3000), '0.0.0.0');
