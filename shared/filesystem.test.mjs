import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOverlay, diffOverlay, isPathWritable } from './filesystem.mjs';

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