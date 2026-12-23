# syntax=docker/dockerfile:1
# 打包与运行默认使用 Bun（锁定当前最新版 1.4.5；升级时同时更新 build.sh 的
# BUN_VERSION 与这里）。容器内只带 bun：运行可选 node 仅在宿主上通过
# PI_WEB_RUNTIME=node 生效（见 bin/pi-web-runtime.js）。
FROM oven/bun:1.4.5 AS build

WORKDIR /app

COPY package.json package-lock.json ./
# No dependency runs install scripts. node-pty loads its prebuilt linux-x64 and linux-arm64
# binaries without them, and the root postinstall only fixes macOS binaries.
# bun reads the npm lockfile, so versions match what npm would install.
RUN bun install --ignore-scripts

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# --bun runs next with the Bun runtime directly (its shebang is node, which the image lacks)
RUN bun --bun node_modules/.bin/next build
# What the npm package holds, as `files` in package.json: no build cache, no dev dependencies.
RUN rm -rf .next/cache && find .next -name '*.js.map' -delete && bun install --production --ignore-scripts

FROM oven/bun:1.4.5 AS runtime
ENV NODE_ENV=production \
    HOME=/home/node \
    PORT=30141 \
    PI_WEB_HOSTNAME=0.0.0.0 \
    PI_WEB_NO_OPEN=1

# git is used by project tools; bash is needed by the agent's shell tool and terminal;
# openssh-client gives git its ssh transport plus ssh-keygen and ssh-keyscan.
RUN apt-get update \
    && apt-get install -y --no-install-recommends bash ca-certificates git openssh-client \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /home/node/.pi/agent /home/node/.agents/skills /home/node/pi-cwd \
    && chown -R node:node /home/node/.pi /home/node/.agents /home/node/pi-cwd

# pi-web's web terminal opens $SHELL
ENV SHELL=/bin/bash

WORKDIR /app
COPY --from=build --chown=node:node /app/bin ./bin
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/next.config.ts /app/package.json ./
USER node

EXPOSE 30141
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["bun", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}`).then(r => process.exit(r.status < 500 ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["bun", "--bun", "bin/pi-web.js"]
