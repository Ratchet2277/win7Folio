const defaultReservedDirectories = ['Desktop', 'Document', 'Documents', 'Musics', 'Pictures', 'Start Menu'];

const normalizePath = (value) => {
  const normalized = String(value || '').replace(/\/+$/, '');
  if (!normalized || normalized.startsWith('/') || normalized.includes('\\')) return '';
  if (normalized.split('/').some((part) => !part || part === '.' || part === '..')) return '';
  return normalized;
};

export const isPathWritable = (path, reserved = defaultReservedDirectories) => {
  const normalized = normalizePath(path);
  const parts = normalized.split('/');
  const drive = parts[0]?.toLowerCase();

  if (drive === 'd:') return parts.length > 1;
  if (drive !== 'c:' || parts[1]?.toLowerCase() !== 'user' || parts.length < 3) return false;

  const reservedNames = new Set(reserved.map((name) => String(name).toLowerCase()));
  return !(parts.length === 3 && reservedNames.has(parts[2].toLowerCase()));
};

const serialize = (file) => JSON.stringify(file);

export const diffOverlay = (base, current) => {
  const baseByPath = new Map(base.map((file) => [file.path, file]));
  const currentByPath = new Map(current.map((file) => [file.path, file]));
  const files = current.filter((file) => (
    !baseByPath.has(file.path) || serialize(baseByPath.get(file.path)) !== serialize(file)
  ));
  const deleted = [...baseByPath.keys()].filter((path) => !currentByPath.has(path));

  return { files, deleted };
};

export const applyOverlay = (base, overlay = {}) => {
  const deleted = new Set(overlay.deleted || []);
  const currentByPath = new Map(base
    .filter((file) => !deleted.has(file.path))
    .map((file) => [file.path, file]));

  (overlay.files || []).forEach((file) => currentByPath.set(file.path, file));
  return [...currentByPath.values()];
};

export const mergeFileIndex = (files, index) => {
  const filesByPath = new Map();
  [...files, ...index].forEach((file) => {
    if (!file || typeof file.path !== 'string') throw new TypeError('Invalid file index entry.');
    filesByPath.set(file.path, file);
  });
  return [...filesByPath.values()];
};

export const loadDocumentIndex = async (fetcher = fetch) => {
  const response = await fetcher('/api/documents/index', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Document index request failed: ${response.status}`);

  const index = await response.json();
  if (!Array.isArray(index.files) || index.files.some((file) => (
    !file || !['directory', 'file'].includes(file.type) || typeof file.path !== 'string'
  ))) {
    throw new TypeError('Invalid document index.');
  }
  return index.files;
};

export const initializeFileIndex = async ({
  staticFiles,
  loadIndex,
  initialize,
  enablePersistence,
}) => {
  let index;
  try {
    index = await loadIndex();
  } catch (error) {
    initialize(staticFiles);
    return { available: false, error };
  }

  initialize(mergeFileIndex(staticFiles, index));
  await enablePersistence();
  return { available: true };
};