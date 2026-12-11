import { markRaw, reactive, toRaw, watch } from 'vue';
import { applyOverlay, diffOverlay, isPathWritable } from '../../../../../shared/filesystem.mjs';

export { isPathWritable };

export const fileObject = (path, type, data) => ({
  path,
  type,
  data: typeof data === 'object' ? markRaw(data) : data,
});

export const files = reactive({
  list: [],
});

export const parsePath = (path) => (path || '').split('/');

export const getPathName = (path) => {
  const parsedPath = parsePath(path);
  return parsedPath[parsedPath.length - 1];
};
export const getPathDir = (path) => {
  const parsedPath = parsePath(path);
  if (parsedPath.length) {
    parsedPath.splice(parsedPath.length - 1, 1);
  }
  return parsedPath.join('/');
};

export const getDirectoryFiles = (path, recursive = false) => files.list.filter(
  (fileItem) => {
    if (recursive) {
      return path ? fileItem.path.startsWith(`${path}/`) : true;
    }
    return getPathDir(fileItem.path) === path;
  },
);

export const isPathExists = (path) => {
  for (let i = files.list.length - 1; i >= 0; i -= 1) {
    if (files.list[i].path === path) {
      return true;
    }
  }
  return false;
};

export const assertWritable = (path) => {
  if (!isPathWritable(path)) {
    throw new Error(`Access denied: ${path} is read-only.`);
  }
};

export const createNewFile = (theFile, { system = false } = {}) => {
  if (!system) assertWritable(theFile.path);
  if (files.list.find((fileItem) => fileItem.path === theFile.path)) {
    throw new Error(`${theFile.path} already exists!`);
  } else {
    files.list.push(theFile);
  }
};

export const createNewFolder = (basePath) => {
  if (!basePath) {
    throw new Error('Cannot Create Folder in Root Dir!');
  }
  const newName = (i) => `New Folder${i > 1 ? ` (${i})` : ''}`;
  let i = 1;
  let newFolderPath;
  do {
    newFolderPath = `${basePath}/${newName(i)}`;
    i += 1;
  } while (isPathExists(newFolderPath));

  assertWritable(newFolderPath);
  const theFile = fileObject(newFolderPath, 'directory');
  return createNewFile(theFile);
};

export const resolveFileByPath = (path) => files.list.find((fileItem) => fileItem.path === path);

export const resolveFileSource = (theFile) => {
  if (!theFile) {
    throw new Error(`Cannot resolve ${theFile}`);
  }
  if (theFile.path.endsWith('.link')) {
    const src = theFile.data.trim();
    const srcFile = resolveFileByPath(src);
    const resolvedSrcFile = resolveFileSource(srcFile);
    return resolvedSrcFile;
  }
  return theFile;
};

export const resolveFileRunner = (_thefile) => {
  const askRunner = (app, file) => {
    const { canHandle } = (app || {}).data || {};
    return (canHandle || (() => false))(file);
  };
  const theFile = resolveFileSource(_thefile);
  if (theFile.type === 'app' && askRunner(theFile)) {
    return theFile;
  }
  const apps = files.list.filter((file) => file.path.endsWith('.vue'));
  const runner = apps.find((app) => askRunner(app, theFile));
  if (!runner) {
    return undefined;
  }
  return runner;
};

export const isPathsRelated = (pathBase, pathCheck) => pathBase === pathCheck
  || String(pathCheck).startsWith(`${String(pathBase).replace(/\/+$/, '')}/`);

export const deleteFileByPath = (path) => {
  assertWritable(path);
  if (getPathDir(path) === '') {
    throw new Error('Cannot delete root directory files!');
  }
  for (let i = files.list.length - 1; i >= 0; i -= 1) {
    if (isPathsRelated(path, files.list[i].path)) {
      files.list.splice(i, 1);
    }
  }
};

export const moveFileByPath = (pathFrom, pathTo) => {
  assertWritable(pathFrom);
  assertWritable(pathTo);
  if (pathFrom === pathTo) return true;
  if (isPathsRelated(pathFrom, pathTo)) {
    throw new Error('Cannot move a directory into itself.');
  }
  if (isPathExists(pathTo)) deleteFileByPath(pathTo);
  for (let i = files.list.length - 1; i >= 0; i -= 1) {
    if (isPathsRelated(pathFrom, files.list[i].path)) {
      files.list[i].path = files.list[i].path.replace(pathFrom, pathTo);
    }
  }
  return true;
};

export const copyFileByPath = (pathFrom, pathTo) => {
  assertWritable(pathTo);
  if (isPathExists(pathTo)) deleteFileByPath(pathTo);
  const theFile = resolveFileByPath(pathFrom);
  if (!theFile) throw new Error(`Cannot copy missing file: ${pathFrom}`);
  const clonedFile = {
    ...theFile,
    path: pathTo,
    data: theFile.data,
  };
  createNewFile(clonedFile);
  return true;
};

export const updateFileData = (path, data) => {
  assertWritable(path);
  const theFile = resolveFileByPath(path);
  if (!theFile) throw new Error(`Cannot update missing file: ${path}`);
  theFile.data = typeof data === 'object' && data !== null ? markRaw(data) : data;
  return theFile;
};

const cloneSerializable = (value) => JSON.parse(JSON.stringify(toRaw(value)));

export const enablePersistence = async () => {
  if (!globalThis.indexedDB) return;

  let database;
  try {
    database = await new Promise((resolve, reject) => {
      const request = indexedDB.open('win7folio-filesystem', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('state');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const storedOverlay = await new Promise((resolve, reject) => {
      const request = database.transaction('state', 'readonly').objectStore('state').get('overlay');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const base = cloneSerializable(files.list);
    if (storedOverlay) files.list.splice(0, files.list.length, ...applyOverlay(files.list, storedOverlay));

    let timer;
    watch(files, () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          const overlay = diffOverlay(base, cloneSerializable(files.list));
          const transaction = database.transaction('state', 'readwrite');
          transaction.objectStore('state').put(overlay, 'overlay');
        } catch (_error) {
          // Persistence is optional; unsupported data stays in memory.
        }
      }, 250);
    }, { deep: true });
  } catch (_error) {
    if (database) database.close();
  }
};

export const searchFiles = (basePath, matcher, recursive = true) => getDirectoryFiles(
  basePath,
  recursive,
).filter(matcher);

const defaultFileMetaData = () => ({
  width: 400,
  height: 400,
  hidden: false,
  title: 'Window',
  maximizable: true,
  closable: true,
  minimizable: true,
  movable: true,
  resizable: true,
  maximized: false,
  minimized: false,
  icon: resolveFileByPath('C:/Windows/system/icons/unknown.png'),
});

export const getFileMetaData = (_theFile) => {
  let ret = defaultFileMetaData();
  try {
    const file = resolveFileSource(_theFile);
    let propertiesFrom;
    if (file.type === 'app') {
      propertiesFrom = file;
    } else {
      propertiesFrom = resolveFileRunner(file);
    }
    const { metaData } = (propertiesFrom || {}).data || {};
    if (typeof metaData === 'function') {
      ret = {
        ...ret,
        ...metaData(file.type !== 'app' ? file : undefined),
      };
    }
  } catch (_e) {
    //
  }
  return ret;
};
