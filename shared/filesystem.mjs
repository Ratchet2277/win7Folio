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