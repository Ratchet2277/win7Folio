import { createApp } from 'vue';
import VueComponentStyle from 'vue-component-style';
import App from '@/App.vue';
import * as $fs from '@/services/fs';
import { log } from '@/utils/log';
import files from './.files';

window.$fs = $fs;

const start = async () => {
  const roots = ['C:', 'D:']
    .filter((root) => !files.some((file) => file.path === root))
    .map((root) => ({ type: 'directory', path: root }));

  [...files, ...roots].forEach((file) => {
    const fileObject = $fs.fileObject(file.path, file.type, file.data);
    return $fs.createNewFile(fileObject, { system: true });
  });

  log('Files', files);
  await $fs.enablePersistence();

  window.$app = createApp(App)
    .use(VueComponentStyle)
    .mount('#app');

  setTimeout(() => {
    document.body.classList.remove('loading');
  });
};

start();
