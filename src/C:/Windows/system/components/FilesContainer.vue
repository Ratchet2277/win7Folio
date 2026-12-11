<template>
  <div
    :class="$style.filesContainer"
    @contextmenu="openContextMenu"
  >
    <File
      v-for="file in dirFiles"
      :ref="addFileToRefs"
      :key="file.path"
      :file="file"
      v-bind="fileProps"
    />
    <div
      v-if="selecting"
      ref="selection"
      :class="$style.selection"
    />
  </div>
</template>

<script>
import {
  getDirectoryFiles,
  deleteFileByPath,
  createNewFolder,
  createNewFile,
  fileObject,
  getPathName,
  isPathExists,
  isPathWritable,
  copyFileByPath,
  moveFileByPath,
} from '@/services/fs';
import {
  markedFiles,
  openContextMenu,
  markFileForCut,
  markFileForCopy,
  unmarkFiles,
  openDialog,
} from '@/services/wm';
import { rgba, px } from '@/styles/utils';
import { props, provideAs } from '@/utils/vue';
import { offsetTo, asyncEach } from '@/utils/utils';
import swipe from '@/utils/swipe';
import { drag, drop } from '@/utils/dragndrop';
import File from '@/components/File.vue';

const fixSelectionPosition = (selection) => {
  if (!selection) {
    return null;
  }
  const ret = {};
  if (selection.width < 0) {
    ret.left = selection.left + selection.width;
    ret.width = Math.abs(selection.width);
  } else {
    ret.left = selection.left;
    ret.width = selection.width;
  }
  if (selection.height < 0) {
    ret.top = selection.top + selection.height;
    ret.height = Math.abs(selection.height);
  } else {
    ret.top = selection.top;
    ret.height = selection.height;
  }
  return ret;
};

export default {
  components: {
    File,
  },
  ...props({
    files: props.arr([]),
    path: props.str(null),
    fileProps: props.obj(),
    direction: props.oneOf(['row', 'column'], 'row'),
    contextMenuExtras: props.obj(
      {},
      (obj) => typeof obj === 'object' && !Object.keys(obj).find((it) => typeof obj[it] !== 'function'),
    ),
  }),
  ...provideAs('$filesContainer'),
  data() {
    return {
      selecting: false,
      fileRefs: [],
      selectionRectangle: null,
    };
  },
  computed: {
    staticPath() {
      return this.path !== null;
    },
    dirFiles() {
      let files;
      if (this.staticPath) {
        files = getDirectoryFiles(this.path);
        if (this.path === '') {
          files.splice(files.findIndex((file) => file.path === 'main.js'), 1);
        }
      } else {
        files = this.files;
      }
      return files.sort((a, b) => {
        if (a.type === 'directory' && b.type !== 'directory') {
          return -1;
        }
        return 1;
      });
    },
  },
  mounted() {
    this.mover = swipe(
      this.$el,
      this.selectStart,
      this.whileSelect,
      this.selectEnd,
    );
    this.droper = drop(this.$el, this.onDrop);
    this.dragger = drag(this.$el, this.onDrag);
  },
  beforeUnmount() {
    if (this.mover) {
      this.mover.stop();
    }
    if (this.droper) {
      this.droper.stop();
    }
    if (this.dragger) {
      this.dragger.stop();
    }
  },
  beforeUpdate() {
    this.fileRefs = [];
  },
  methods: {
    onDrag(e) {
      const isOnFile = this.isEventOnFile(e);
      if (isOnFile) {
        if (this.mover) {
          this.mover.cancelMove();
        }
        this.$nextTick(() => {
          this.selecting = false;
          this.$el.style.overflow = null;
        });
        return this.getSelectedFiles()
          .map((file) => file.file.path);
      }
      return false;
    },
    onDrop(data) {
      this.copyOrMoveFilesHere('move', data);
    },
    getSelectedFiles() {
      return this.fileRefs.filter((file) => file.selected);
    },
    isEventOnFile(e) {
      const selectedFiles = this.getSelectedFiles();
      return selectedFiles.some((file) => file.$el.contains(e.target));
    },
    openContextMenu(e) {
      const selectedFiles = this.getSelectedFiles();
      const isOnFile = this.isEventOnFile(e);
      const canWriteHere = this.staticPath && isPathWritable(`${this.path}/New Item`);
      const canWriteSelection = selectedFiles.length > 0
        && selectedFiles.every((file) => isPathWritable(file.file.path));
      let contextMenuItems = [];
      if (!isOnFile) {
        this.unselectAll();
        contextMenuItems = [
          ...contextMenuItems,
          'Refresh',
          ...(canWriteHere ? ['Create New Folder', 'Create New Text File'] : []),
          ...(canWriteHere && (markedFiles.copyList.length || markedFiles.cutList.length) ? ['Paste'] : []),
          ...Object.keys(this.contextMenuExtras),
        ];
      } else {
        contextMenuItems = [
          ...contextMenuItems,
          'Open',
          'Copy',
          ...(canWriteSelection ? ['Delete', 'Cut'] : []),
        ];
        if (selectedFiles.length === 1 && canWriteSelection) {
          contextMenuItems = [
            ...contextMenuItems,
            'Rename',
          ];
        }
      }

      openContextMenu(e, contextMenuItems, (item) => {
        if (item === 'Open') {
          selectedFiles.forEach((file) => file.click(null));
        } else if (item === 'Delete') {
          try {
            selectedFiles.forEach((file) => deleteFileByPath(file.file.path));
          } catch (_error) {
            this.showAccessDenied();
          }
        } else if (item === 'Refresh') {
          this.$el.classList.add('refreshing');
          this.$nextTick(() => {
            setTimeout(() => {
              this.$el.classList.remove('refreshing');
            }, 100);
          });
        } else if (item === 'Create New Folder') {
          try {
            createNewFolder(this.path);
          } catch (_error) {
            this.showAccessDenied();
          }
        } else if (item === 'Create New Text File') {
          try {
            const dst = `${this.path}/Text File ${Date.now()}.txt`;
            createNewFile(fileObject(dst, 'text'));
          } catch (_error) {
            this.showAccessDenied();
          }
        } else if (item === 'Rename') {
          selectedFiles.forEach((file) => file.startRename());
        } else if (item === 'Cut') {
          selectedFiles.forEach((file) => markFileForCut(file.file));
        } else if (item === 'Copy') {
          selectedFiles.forEach((file) => markFileForCopy(file.file));
        } else if (item === 'Paste') {
          Promise.all([
            this.copyOrMoveFilesHere('copy', markedFiles.copyList),
            this.copyOrMoveFilesHere('move', markedFiles.cutList),
          ])
            .then(() => {
              unmarkFiles();
            })
            .catch(() => {
              this.showAccessDenied();
            });
        } else if (this.contextMenuExtras[item]) {
          if (typeof this.contextMenuExtras[item] === 'function') {
            this.contextMenuExtras[item]();
          } else {
            throw new Error('bad value for extra menu item');
          }
        }
      });
    },
    selectStart(pos) {
      const elRect = offsetTo(this.$el, document.body);
      this.selectionRectangle = {
        left: pos.left - elRect.left,
        top: pos.top - elRect.top,
        width: 0,
        height: 0,
      };
      this.selecting = true;
    },
    whileSelect(pos) {
      this.$el.style.overflow = 'hidden';
      const selection = fixSelectionPosition({
        ...this.selectionRectangle,
        width: pos.left,
        height: pos.top,
      });
      Object.keys(selection || {})
        .forEach((key) => {
          this.$refs.selection.style[key] = px(selection[key]);
        });
    },
    selectEnd(pos) {
      this.$el.style.overflow = null;
      const selectionPos = fixSelectionPosition({
        ...this.selectionRectangle,
        width: pos.left,
        height: pos.top,
      });

      const inRange = (fp, sp) => (
        (
          (fp.left > sp.left && fp.left + fp.width < sp.left + sp.width)
          || (fp.left + fp.width > sp.left && fp.left < sp.left + sp.width)
        )
        && (
          (fp.top > sp.top && fp.top + fp.height < sp.top + sp.height)
          || (fp.top + fp.height > sp.top && fp.top < sp.top + sp.height)
        )
      );
      this.fileRefs.forEach((file) => {
        const el = file.$el;
        const filePos = {
          width: el.offsetWidth,
          height: el.offsetHeight,
          left: el.offsetLeft,
          top: el.offsetTop,
        };
        // eslint-disable-next-line no-param-reassign
        file.selected = inRange(filePos, selectionPos);
      });
      this.selecting = false;
    },
    unselectAll() {
      this.fileRefs.forEach((file) => {
        // eslint-disable-next-line no-param-reassign
        file.selected = false;
      });
    },
    showAccessDenied() {
      openDialog({
        type: 'error',
        title: 'Accès refusé',
        content: 'Cet emplacement est en lecture seule.',
        buttons: ['OK'],
      });
    },
    async copyOrMoveFilesHere(action, listOfFiles) {
      if (!listOfFiles.length) return;
      const doActionOnSingleFile = async (filePath) => {
        const newPath = `${this.path}/${getPathName(filePath)}`;
        if (filePath === newPath) {
          return;
        }
        if (isPathExists(newPath)) {
          const userAnswer = await openDialog({
            type: 'warning',
            title: 'File Already Exists',
            content: `The '${newPath}' is already exists. Do you want to override?`,
            buttons: ['Cancel All', 'No', 'Yes'],
            autoClose: true,
          });
          if (userAnswer === 'Cancel All') {
            throw new Error('canceled');
          }
          if (userAnswer === 'No') {
            return;
          }
        }
        const actions = {
          copy: copyFileByPath,
          move: moveFileByPath,
        };
        actions[action](filePath, newPath, true);
      };
      try {
        await asyncEach(listOfFiles, doActionOnSingleFile);
      } catch (error) {
        if (error.message !== 'canceled') this.showAccessDenied();
      }
    },
    addFileToRefs(el) {
      if (el) {
        this.fileRefs.push(el);
      }
    },
  },
  style({ className }) {
    return [
      className('filesContainer', {
        position: 'relative',
        flexGrow: 1,
        display: 'flex',
        flexDirection: this.direction,
        flexWrap: 'wrap',
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
        alignContent: 'flex-start',
        width: '100%',
        height: '100%',
        overflow: 'auto',
        '&.refreshing': {
          '& > *': {
            display: 'none',
          },
        },
      }),
      className('selection', {
        // zIndex: 999999,
        background: rgba([26, 86, 148], 0.4),
        border: `solid 1px ${rgba([26, 86, 148], 0.6)}`,
        position: 'absolute',
      }),
    ];
  },
};
</script>
