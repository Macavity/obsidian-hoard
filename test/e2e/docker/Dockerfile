# Image for the smoke run: Node, a virtual display, what Electron links against, and this repo's dependencies.
# Built by scripts/smoke-docker.mjs from a context that holds only the three package files and entry.sh.
FROM node:24-bookworm
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends xvfb xauth libgtk-3-0 libnss3 libasound2 libgbm1 libxss1 libxtst6 \
       libatk-bridge2.0-0 libdrm2 libxkbcommon0 libsecret-1-0 libnotify4 fonts-liberation \
    && apt-get clean
RUN corepack enable
WORKDIR /work
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY entry.sh /usr/local/bin/hoard-smoke
ENV OBSIDIAN_CACHE=/cache SMOKE_OUT=/out
ENTRYPOINT ["sh", "/usr/local/bin/hoard-smoke"]
