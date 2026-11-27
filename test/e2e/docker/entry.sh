#!/bin/sh
# Runs inside the image: takes the checkout mounted read-only at /src (with dist/ built on the host) and runs the specs
# on a virtual display. Arguments go to `wdio run`.
set -e
cd /work
cp -r /src/package.json /src/manifest.json /src/wdio.conf.mjs /src/scripts /src/hoard-test-vault /src/dist .
mkdir -p test && cp -r /src/test/e2e test/
exec xvfb-run -a -s "-screen 0 1600x1200x24" pnpm exec wdio run ./wdio.conf.mjs "$@"
