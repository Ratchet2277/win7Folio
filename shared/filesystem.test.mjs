import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOverlay,
  diffOverlay,
  initializeFileIndex,
  isPathWritable,
  loadDocumentIndex,
  mergeFileIndex,
} from './filesystem.mjs';

test('only user folders and the D drive are writable', () => {
  assert.equal(isPathWritable('C:/User/Notes.txt'), true);
  assert.equal(isPathWritable('C:/User/Desktop/Notes.txt'), true);
  assert.equal(isPathWritable('D:/Notes.txt'), true);
  assert.equal(isPathWritable('C:/User/Desktop'), false);
  assert.equal(isPathWritable('C:/User/Start Menu'), false);
  assert.equal(isPathWritable('C:/Windows/system/notes.txt'), false);
  assert.equal(isPathWritable('C:/User/../Windows/notes.txt'), false);
  assert.equal(isPathWritable('/C:/User/Notes.txt'), false);
  assert.equal(isPathWritable('C:\\User\\Notes.txt'), false);
  assert.equal(isPathWritable('D:/'), false);
});

test('reserved user folders can be customized', () => {
  assert.equal(isPathWritable('C:/User/Desktop', []), true);
  assert.equal(isPathWritable('C:/User/Work', ['Work']), false);
});

test('overlay preserves additions, edits, renames, and deletions', () => {
  const base = [
    { path: 'C:/User/Notes.txt', type: 'text', data: 'old' },
    { path: 'C:/User/Remove.txt', type: 'text', data: 'remove' },
  ];
  const current = [
    { path: 'C:/User/Notes.txt', type: 'text', data: 'updated' },
    { path: 'D:/Moved.txt', type: 'text', data: 'remove' },
    { path: 'D:/New.txt', type: 'text', data: 'new' },
  ];
  const overlay = diffOverlay(base, current);

  assert.deepEqual(overlay.deleted, ['C:/User/Remove.txt']);
  assert.deepEqual(applyOverlay(base, overlay), current);
});

test('new base files are retained while stored edits take precedence', () => {
  const originalBase = [{ path: 'C:/User/Notes.txt', type: 'text', data: 'original' }];
  const overlay = diffOverlay(originalBase, [
    { path: 'C:/User/Notes.txt', type: 'text', data: 'local edit' },
  ]);
  const updatedBase = [
    ...originalBase,
    { path: 'C:/User/New from build.txt', type: 'text', data: 'new base file' },
  ];

  assert.deepEqual(applyOverlay(updatedBase, overlay), [
    { path: 'C:/User/Notes.txt', type: 'text', data: 'local edit' },
    { path: 'C:/User/New from build.txt', type: 'text', data: 'new base file' },
  ]);
});

test('runtime index entries override duplicate static paths', () => {
  const staticFiles = [
    { type: 'directory', path: 'C:/User/Documents' },
    { type: 'file', path: 'C:/User/Documents/CV.docx', data: 'old source' },
  ];
  const index = [
    { type: 'directory', path: 'C:/User/Documents' },
    { type: 'file', path: 'C:/User/Documents/CV.docx', data: 'nas source' },
    { type: 'file', path: 'C:/User/Documents/New.docx', data: 'new source' },
  ];

  assert.deepEqual(mergeFileIndex(staticFiles, index), [
    { type: 'directory', path: 'C:/User/Documents' },
    { type: 'file', path: 'C:/User/Documents/CV.docx', data: 'nas source' },
    { type: 'file', path: 'C:/User/Documents/New.docx', data: 'new source' },
  ]);
});

test('an unavailable document index initializes static files without enabling persistence', async () => {
  const staticFiles = [{ type: 'directory', path: 'C:/Windows' }];
  const initialized = [];
  let persistenceEnabled = false;
  const result = await initializeFileIndex({
    staticFiles,
    loadIndex: async () => { throw new Error('service unavailable'); },
    initialize: (files) => initialized.push(...files),
    enablePersistence: async () => { persistenceEnabled = true; },
  });

  assert.equal(result.available, false);
  assert.match(result.error.message, /service unavailable/);
  assert.deepEqual(initialized, staticFiles);
  assert.equal(persistenceEnabled, false);
});

test('document index loader rejects unavailable or malformed responses', async () => {
  await assert.rejects(loadDocumentIndex(async () => ({ ok: false, status: 503 })), /503/);
  await assert.rejects(loadDocumentIndex(async () => ({
    ok: true,
    json: async () => ({ files: [{ type: 'file' }] }),
  })), /Invalid document index/);
});