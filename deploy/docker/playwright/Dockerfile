# Version pins come from deploy/docker/versions.env (single source of truth).
ARG PLAYWRIGHT_VERSION
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

# The Playwright image tracks the newest Node (26.x as of 1.65.2), but n8n's
# native dependency chain (@confluentinc/kafka-javascript via n8n-nodes-base)
# ships no prebuilt binary for Node 26 (ABI v147), so a global n8n install would
# fall back to compiling from source and fail on `not found: make`. n8n requires
# node >= 24 and does have prebuilts for it.
#
# Installing Node 24 from the official tarball deliberately avoids apt: the
# image's nodejs package is 26 and `apt-get install --allow-downgrades nodejs`
# still reports it as "already the newest version", leaving the pin unapplied.
# /opt/node/bin comes first on PATH, so node, npm and `npm -g` gains (n8n) all
# resolve to the pinned version.
ARG NODE_VERSION
ENV PATH=/opt/node/bin:$PATH
RUN set -eux; \
    arch="$(dpkg --print-architecture)"; \
    case "$arch" in \
        amd64) node_arch=x64 ;; \
        arm64) node_arch=arm64 ;; \
        *) echo "Unsupported architecture: $arch" >&2; exit 1 ;; \
    esac; \
    cd /tmp; \
    base="https://nodejs.org/dist/v${NODE_VERSION}"; \
    curl -fsSLO "${base}/node-v${NODE_VERSION}-linux-${node_arch}.tar.gz"; \
    curl -fsSLO "${base}/SHASUMS256.txt"; \
    grep " node-v${NODE_VERSION}-linux-${node_arch}.tar.gz\$" SHASUMS256.txt | sha256sum -c -; \
    mkdir -p /opt/node; \
    tar -xzf "node-v${NODE_VERSION}-linux-${node_arch}.tar.gz" -C /opt/node --strip-components=1; \
    rm -f "node-v${NODE_VERSION}-linux-${node_arch}.tar.gz" SHASUMS256.txt; \
    node -v; \
    [ "$(node -p 'process.versions.node.split(".")[0]')" = "${NODE_VERSION%%.*}" ]

WORKDIR /app

# Pin n8n: an unpinned install re-resolves `latest` whenever the build cache is
# cold and can jump releases behind the runner's back.
ARG N8N_VERSION
RUN npm install -g "n8n@${N8N_VERSION}" && npm ls -g n8n --depth=0

# Copy manifests first so dependency installation is cached between source changes
COPY package.json package-lock.json ./

# --ignore-scripts: Playwright browsers are already baked into the base image,
# and a dev dependency's preinstall hook (only-allow) rejects npm installs.
RUN npm ci --ignore-scripts

# Copy source code
COPY . .

# Copy entrypoint
COPY deploy/docker/playwright/entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

ENTRYPOINT ["docker-entrypoint.sh"]
