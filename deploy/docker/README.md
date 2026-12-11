# Docker packaging

This directory holds the **container packaging** for the node. The node source
itself lives at the repo root; everything here is about *how it is packaged and
run*. We keep all variants as files on the `dev` trunk (single-trunk model) and
build them with a GitHub Actions matrix — there is no separate `docker` branch.

## Variants

| Variant | Dockerfile | Base image | n8n | Playwright |
|---|---|---|---|---|
| `playwright` | `playwright/Dockerfile` | `mcr.microsoft.com/playwright:v1.65.2-noble` | installed via npm (`2.50.9`, Node 24) | baked into the base |
| `n8n-v2` | `n8n/Dockerfile` | `n8nio/n8n:2.50.9-debian` | image-provided | injected (multi-stage) |
| `n8n-v3` | `n8n/Dockerfile` | `n8nio/n8n:3.6.1-debian` | image-provided | injected (multi-stage) |

`playwright` is the development image (bind-mount + runtime `npm run build`,
live reload). `n8n-v2` / `n8n-v3` are production images: the node is compiled and
baked in at build time, and n8n starts from the official image's own entrypoint.

## Build / run

All commands run from the repo root (build context is `.`).

```bash
# Variant A — dev image (live reload)
docker compose --profile playwright up -d --build     # http://localhost:5678

# Variant B — n8n 2.x production image
docker compose --profile n8n-v2 up -d --build         # http://localhost:5679

# Variant C — n8n 3.x production image
docker compose --profile n8n-v3 up -d --build         # http://localhost:5680
```

Build without running (mirrors the CI matrix):

```bash
docker build -f deploy/docker/playwright/Dockerfile \
  --build-arg NODE_VERSION=24.23.0 --build-arg N8N_VERSION=2.50.9 -t n8n-pw:playwright .

docker build -f deploy/docker/n8n/Dockerfile \
  --build-arg N8N_VERSION=2.50.9 -t n8n-pw:n8n-v2 .

docker build -f deploy/docker/n8n/Dockerfile \
  --build-arg N8N_VERSION=3.6.1 -t n8n-pw:n8n-v3 .
```

Each variant uses its own named data volume (`n8n_data_playwright`,
`n8n_data_v2`, `n8n_data_v3`) so switching variants never mixes n8n DBs.

## Build args

| Arg | Dockerfile | Default | Notes |
|---|---|---|---|
| `NODE_VERSION` | `playwright` | `24.23.0` | Node tarball pin (n8n 2.x needs Node 24 — no Node 26 kafka prebuild) |
| `N8N_VERSION` | both | `2.50.9` | For `n8n`, also selects the `-debian` base tag |
| `PLAYWRIGHT_VERSION` | `n8n` | `1.65.2` | Must match `package.json`'s `playwright` pin |
| `PLAYWRIGHT_BROWSERS` | `n8n` | `chromium` | Space separated: `chromium firefox webkit` |

## How `n8n` injects Playwright into the hardened base

Recent `n8nio/n8n:*-debian` images are **hardened DHI builds**: they purge
`apt`, `dpkg` and `/etc/apt`, and omit the browsers' shared libraries. So we do
**not** run `apt-get` in the runtime image. Instead, the `n8n` Dockerfile is
multi-stage:

1. `pw` (`node:26-trixie-slim`, Debian 13 — same OS as the n8n image, apt
   available) installs Playwright + its OS deps and browsers, then mirrors **only
   the newly added package files** into `/deps` (diffing `dpkg` before/after, so
   the runtime's glibc is never overwritten).
2. `app` compiles the custom node and keeps a pruned `/pkg`.
3. runtime (`n8nio/n8n:<ver>-debian`) copies `/deps` onto `/`, `/ms-playwright`
   and `/pkg` into `~/.n8n/custom/node_modules`, sets
   `N8N_CUSTOM_EXTENSIONS` + `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`, and runs
   as the non-root `node` user.

## Bumping versions

- **Variant A:** update `NODE_VERSION` / `N8N_VERSION` in
  `playwright/Dockerfile` (and the `playwright` service args in
  `docker-compose.yml`).
- **Variants B/C:** `N8N_VERSION` selects the base tag. Update the
  `n8n-v2` / `n8n-v3` args in both `docker-compose.yml` and
  `.github/workflows/docker-images.yml`, and keep the `image:` tags in step.

## Troubleshooting

- **`lib*.so not found` at browser launch:** the `pw` deps diff missed a package.
  Re-run `playwright install-deps` for the exact browser and widen the capture, or
  install Playwright's explicit trixie package list in the `pw` stage.
- **Browsers not found:** confirm `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright` is set
  in the running container and `/ms-playwright` is owned by `node`.
- **n8n doesn't show the node:** confirm
  `N8N_CUSTOM_EXTENSIONS=/home/node/.n8n/custom/node_modules` and that
  `n8n-nodes-playwright-automation/package.json` is present there.
