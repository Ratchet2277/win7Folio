import { createApp } from 'vue';
import VueComponentStyle from 'vue-component-style';
import App from '@/App.vue';
import * as $fs from '@/services/fs';
import { log } from '@/utils/log';
import { initializeFileIndex, loadDocumentIndex } from '../shared/filesystem.mjs';
import files from './.files';

window.$fs = $fs;

const start = async () => {
  const result = await initializeFileIndex({
    staticFiles: files,
    loadIndex: loadDocumentIndex,
    initialize: (indexedFiles) => {
      const roots = ['C:', 'D:']
        .filter((root) => !indexedFiles.some((file) => file.path === root))
        .map((root) => ({ type: 'directory', path: root }));

      [...indexedFiles, ...roots].forEach((file) => {
        const fileObject = $fs.fileObject(file.path, file.type, file.data);
        return $fs.createNewFile(fileObject, { system: true });
      });

      log('Files', indexedFiles);
    },
    enablePersistence: $fs.enablePersistence,
  });
  if (!result.available) log('Document index unavailable; browser persistence is disabled', result.error);

  window.$app = createApp(App)
    .use(VueComponentStyle)
    .mount('#app');

  setTimeout(() => {
    document.body.classList.remove('loading');
  });
};

start();
