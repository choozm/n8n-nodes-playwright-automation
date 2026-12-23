# syntax=docker/dockerfile:1.7
#
# Variant B/C — n8n Debian image + Playwright injected.
#
# The recent n8nio/n8n:*-debian images are hardened DHI builds: they purge apt,
# dpkg and /etc/apt, and ship without the shared libraries the browsers need. So
# we cannot `apt-get install` inside the runtime image. Instead:
#   * stage `pw`  -> install Playwright + its OS deps on Debian 13 (same OS as the
#                    n8n debian image) and mirror ONLY the newly added package
#                    files into /deps (no glibc clobber);
#   * stage `app` -> compile the custom node and keep a pruned runtime package;
#   * runtime     -> the official n8n image, plus /deps, browsers and the node.
#
# Build args (values come from deploy/docker/versions.env):
#   N8N_VERSION          n8n release (selects the -debian base tag)
#   PLAYWRIGHT_VERSION   must match package.json's playwright pin
#   PLAYWRIGHT_BROWSERS  space separated: chromium (default) / firefox / webkit
ARG N8N_VERSION
ARG PLAYWRIGHT_VERSION
ARG PLAYWRIGHT_BROWSERS=chromium

# ---------------------------------------------------------------------------
# 1) Playwright browsers + system deps on Debian 13 (trixie), where apt exists.
# ---------------------------------------------------------------------------
FROM node:26-trixie-slim AS pw
ARG PLAYWRIGHT_VERSION
ARG PLAYWRIGHT_BROWSERS
ENV DEBIAN_FRONTEND=noninteractive \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Snapshot the packages present before installing, so we can diff afterwards.
RUN dpkg-query -W -f='${Package}\n' | sort -u > /before.txt

RUN npm install -g --ignore-scripts "playwright@${PLAYWRIGHT_VERSION}" \
 && playwright install --with-deps ${PLAYWRIGHT_BROWSERS}

# Mirror only the files of the packages Playwright added into /deps. Copying this
# tree onto / in the runtime adds the browser libs without replacing its glibc.
RUN dpkg-query -W -f='${Package}\n' | sort -u > /after.txt \
 && comm -13 /before.txt /after.txt > /added.txt \
 && mkdir -p /deps \
 && { while IFS= read -r pkg; do dpkg -L "$pkg"; done < /added.txt; } | sort -u \
    | while IFS= read -r f; do \
        if [ -f "$f" ] || [ -L "$f" ]; then \
          mkdir -p "/deps$(dirname "$f")"; \
          cp -a "$f" "/deps$f"; \
        fi; \
      done

# ---------------------------------------------------------------------------
# 2) Build the custom node (pure TypeScript; distro/Node minor irrelevant).
# ---------------------------------------------------------------------------
FROM node:24-trixie-slim AS app
WORKDIR /src

COPY package.json package-lock.json ./
# --ignore-scripts: skip Playwright's download (handled in `pw`) and a dev
# dependency's `only-allow` preinstall hook that rejects npm installs.
RUN npm ci --ignore-scripts

COPY . .
RUN npm run build \
 && npm prune --omit=dev \
 && mkdir -p /pkg \
 && cp -a dist package.json node_modules /pkg

# ---------------------------------------------------------------------------
# 3) Runtime: official n8n Debian image + our additions. The Node 26 runtime
#    (with n8n's precompiled native modules) is inherited. The custom node is
#    loaded from /opt (outside the ~/.n8n volume), so no runtime copy is needed.
# ---------------------------------------------------------------------------
FROM n8nio/n8n:${N8N_VERSION}-debian AS runtime
ARG N8N_VERSION

USER root
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    N8N_CUSTOM_EXTENSIONS=/opt/n8n-custom/node_modules \
    NODE_FUNCTION_ALLOW_EXTERNAL=playwright

COPY --from=pw /deps/ /
COPY --from=pw /ms-playwright /ms-playwright

# Load the custom node from a node_modules-style dir under /opt, i.e. outside the
# ~/.n8n data volume. Nothing has to be copied into the (possibly root-owned)
# volume at runtime, and image updates are picked up automatically.
COPY --from=app /pkg /opt/n8n-custom/node_modules/n8n-nodes-playwright-automation
COPY deploy/docker/n8n/start-n8n.sh /usr/local/bin/start-n8n.sh

RUN chmod +x /usr/local/bin/start-n8n.sh \
 && command -v Xvfb >/dev/null 2>&1 \
 && chown -R node:node /opt/n8n-custom /ms-playwright

USER node
EXPOSE 5678
ENTRYPOINT ["tini", "--", "/usr/local/bin/start-n8n.sh"]

LABEL org.opencontainers.image.title="n8n-nodes-playwright-automation (n8n ${N8N_VERSION})" \
      org.opencontainers.image.source="https://github.com/choozm/n8n-nodes-playwright-automation" \
      org.opencontainers.image.version="${N8N_VERSION}"
