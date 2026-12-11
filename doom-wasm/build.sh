#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REVISION=65e0d3ae2ffa604155eebd96ed40da6567bd08f4
EMSCRIPTEN_IMAGE=emscripten/emsdk:3.1.55
BUILD_DIR=$(mktemp -d)
SOURCE_DIR=$BUILD_DIR/source

cleanup() {
  if [ -d "$BUILD_DIR" ]; then
    docker run --rm -v "$BUILD_DIR:/build" --entrypoint chown "$EMSCRIPTEN_IMAGE" \
      -R "$(id -u):$(id -g)" /build >/dev/null 2>&1 || true
    rm -rf "$BUILD_DIR"
  fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

git init --quiet "$SOURCE_DIR"
git -C "$SOURCE_DIR" remote add origin https://github.com/cloudflare/doom-wasm.git
git -C "$SOURCE_DIR" fetch --quiet --depth 1 origin "$REVISION"
git -C "$SOURCE_DIR" checkout --quiet --detach FETCH_HEAD
python3 "$SCRIPT_DIR/patches/0001-skip-opl-detection-on-emscripten.py" "$SOURCE_DIR/opl/opl.c"

docker run --rm \
  --volume "$SOURCE_DIR:/src" \
  --workdir /src \
  --env HOST_UID="$(id -u)" \
  --env HOST_GID="$(id -g)" \
  "$EMSCRIPTEN_IMAGE" \
  bash -lc '
    set -euo pipefail
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      autoconf automake libtool pkg-config
    emconfigure autoreconf -fiv
    ac_cv_exeext=".html" emconfigure ./configure --host=none-none-none
    emmake make -j"$(nproc)"
    chown -R "$HOST_UID:$HOST_GID" /src
  '

cp "$SOURCE_DIR/src/websockets-doom.js" "$SCRIPT_DIR/public/"
cp "$SOURCE_DIR/src/websockets-doom.wasm" "$SCRIPT_DIR/public/"