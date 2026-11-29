#!/bin/sh
# Runs inside the image: takes the checkout mounted read-only at /src (with dist/ built on the host) and runs the specs
# on a virtual display. Arguments go to `wdio run`.
set -e
cd /work
cp -r /src/package.json /src/manifest.json /src/wdio.conf.mjs /src/scripts /src/hoard-test-vault /src/dist .
mkdir -p test && cp -r /src/test/e2e test/
run() { xvfb-run -a -s "-screen 0 1600x1200x24" pnpm exec wdio run ./wdio.conf.mjs "$@"; }
# named specs (`--spec …`) run as asked
if [ "$#" -gt 0 ]; then
    run "$@"
    exit $?
fi
# all specs: those without live sources side by side, then those asking the sources one Obsidian at a time
# (wdio.conf.mjs, API_SPECS), so no two Obsidians ask a rate-limited source at once
status=0
WDIO_PHASE=rest run || status=1
WDIO_PHASE=api run || status=1
exit $status
