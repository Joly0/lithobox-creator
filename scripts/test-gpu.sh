#!/bin/sh
# Runs the full browser suite on this machine's graphics card, inside Playwright's container,
# so the host needs only Docker. NVIDIA cards need Docker's NVIDIA runtime.
#
# Run from the repository root:  sh scripts/test-gpu.sh [playwright options]
set -e
version=$(node -p "require('./package-lock.json').packages['node_modules/@playwright/test'].version")
if command -v nvidia-smi >/dev/null; then
  gpu="--gpus all -e NVIDIA_DRIVER_CAPABILITIES=all"
else
  gpu="--device /dev/dri"
fi
# A copy inside the container keeps this checkout's dist and node_modules as they are.
# shellcheck disable=SC2086 -- $gpu holds several options
exec docker run --rm --shm-size=1g $gpu -v "$PWD":/src:ro "mcr.microsoft.com/playwright:v$version-noble" sh -c '
  set -e
  mkdir /app && cd /src
  tar c --exclude=./node_modules --exclude=./dist --exclude=./.git --exclude=./test-results . | tar x -C /app
  cd /app
  npm ci --no-audit --no-fund
  npm run build
  npm run test:e2e:gpu -- "$@"
' sh "$@"
