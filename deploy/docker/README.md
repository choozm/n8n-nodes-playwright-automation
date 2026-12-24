# Docker packaging

This directory holds the **container packaging** for the node. The node source
itself lives at the repo root; everything here is about *how it is packaged and
run*. We keep all variants as files on the `dev` trunk (single-trunk model) and
build them with a GitHub Actions matrix — there is no separate `docker` branch.

## Variants

| Variant | Dockerfile | Base image | n8n | Playwright |
|---|---|---|---|---|
| `playwright` | `playwright/Dockerfile` | `mcr.microsoft.com/playwright:v1.66.1-noble` | installed via npm (`2.50.9`, Node 24) | baked into the base |
| `n8n-v2` | `n8n/Dockerfile` | `n8nio/n8n:2.50.9-debian` | image-provided | injected (multi-stage) |
| `n8n-v3` | `n8n/Dockerfile` | `n8nio/n8n:3.7.5-debian` | image-provided | injected (multi-stage) |

`playwright` is the development image (bind-mount + runtime `npm run build`,
live reload). `n8n-v2` / `n8n-v3` are production images: the node is compiled and
baked in at build time, and n8n starts from the official image's own entrypoint.

> CI (`.github/workflows/docker-images.yml`) builds **only `n8n-v3`** by default.
> `playwright` and `n8n-v2` remain available for local builds — re-add them to the
> workflow matrix if you need them built/published again.

## Build / run

Versions come from `deploy/docker/versions.env` (single source of truth). Pass it
to Compose with `--env-file`:

```bash
# Variant A — dev image (reload)
docker compose --env-file deploy/docker/versions.env --profile playwright up -d --build   # :5678

# Variant B — n8n 2.x production image
docker compose --env-file deploy/docker/versions.env --profile n8n-v2 up -d --build       # :5679

# Variant C — n8n 3.x production image
docker compose --env-file deploy/docker/versions.env --profile n8n-v3 up -d --build       # :5680
```

Build without running (mirrors the CI matrix). `build-args.sh` prints the build
args from `versions.env`:

```bash
sh deploy/docker/build-args.sh playwright   # NODE_VERSION=… N8N_VERSION=… PLAYWRIGHT_VERSION=…
sh deploy/docker/build-args.sh n8n-v2
sh deploy/docker/build-args.sh n8n-v3

# feed them to docker build (example: n8n-v2)
args=$(sh deploy/docker/build-args.sh n8n-v2 | sed 's/^/--build-arg /' | tr '\n' ' ')
docker build -f deploy/docker/n8n/Dockerfile $args -t n8n-pw:n8n-v2 .
```

Each variant uses its own named data volume (`n8n_data_playwright`,
`n8n_data_v2`, `n8n_data_v3`) so switching variants never mixes n8n DBs.

## Build args

All values live in `deploy/docker/versions.env` — the single source of truth for
Compose and CI (no version defaults are baked into the Dockerfiles).

| versions.env key | Used by | Notes |
|---|---|---|
| `PLAYWRIGHT_VERSION` | all | Also selects the Variant A base tag `mcr.microsoft.com/playwright:v<ver>-noble`; must equal `package.json` → `dependencies.playwright` (CI enforces it) |
| `PLAYWRIGHT_BROWSERS` | `n8n` | Space separated: `chromium` / `firefox` / `webkit` |
| `NODE_VERSION` | `playwright` | Node tarball pin (n8n 2.x needs Node 24 — no Node 26 kafka prebuild) |
| `N8N_VERSION_PLAYWRIGHT` | `playwright` | npm `n8n@<ver>` |
| `N8N_VERSION_N8N_V2` / `N8N_VERSION_N8N_V3` | `n8n` | selects `n8nio/n8n:<ver>-debian` |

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
3. runtime (`n8nio/n8n:<ver>-debian`) copies `/deps` onto `/`, `/ms-playwright`,
   and the built node to `/opt/n8n-custom/node_modules/n8n-nodes-playwright-automation`;
   sets `N8N_CUSTOM_EXTENSIONS=/opt/n8n-custom/node_modules` +
   `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright`, and runs as the non-root `node`
   user. The node is loaded from `/opt` (outside the `~/.n8n` volume), so no
   runtime copy is needed and volume permissions can't break startup.

## Headed Chromium / Xvfb

The `n8n` variants start a container-local Xvfb display before n8n through
`/usr/local/bin/start-n8n.sh`. The wrapper exports `DISPLAY=:99` by default and
runs:

```text
Xvfb :99 -screen 0 1280x720x24 -nolisten tcp
```

Set `N8N_START_XVFB=false` to disable it. No VNC server is included; this is
intended for workflows that need a headed Chromium while device approval stays
on the phone. The `n8n-v3` compose file also sets `shm_size: 512m` for Chromium.

## Komodo / registry deploy (build once, run from image)

The `compose.<variant>.yml` files are **image-based** — no `build:`, no
`profiles:`. Point a Komodo **Stack** at one of them and let a Komodo **Build**
(or the `docker-images.yml` workflow) publish the image. The Build's `image_tag`
must equal the tag the compose file references (`playwright`, `n8n-v2`, `n8n-v3`).

Builds (Komodo `[[build]]`, Dockerfile-based — profile is irrelevant here):

| Variant | `dockerfile_path` | `image_tag` | `build_args` |
|---|---|---|---|
| A | `deploy/docker/playwright/Dockerfile` | `playwright` | `NODE_VERSION=24.23.0`, `N8N_VERSION=2.50.9` |
| B | `deploy/docker/n8n/Dockerfile` | `n8n-v2` | `N8N_VERSION=2.50.9`, `PLAYWRIGHT_VERSION=1.66.1`, `PLAYWRIGHT_BROWSERS=chromium` |
| C | `deploy/docker/n8n/Dockerfile` | `n8n-v3` | `N8N_VERSION=3.7.5`, `PLAYWRIGHT_VERSION=1.66.1`, `PLAYWRIGHT_BROWSERS=chromium` |

Stacks (one per variant) — `file_paths` points at the image-based compose; no
`COMPOSE_PROFILES` is needed for these files:

| Variant | `file_paths` | Port | Volume |
|---|---|---|---|
| A | `deploy/docker/compose.playwright.yml` | `5678` | `n8n_data_playwright` |
| B | `deploy/docker/compose.n8n-v2.yml` | `5679` | `n8n_data_v2` |
| C | `deploy/docker/compose.n8n-v3.yml` | `5680` | `n8n_data_v3` |

Override the image / port / webhook / timezone per stack with the compose env
vars `N8N_PW_IMAGE`, `N8N_PW_PORT`, `N8N_PW_WEBHOOK_URL`, `GENERIC_TIMEZONE`, `TZ`.

> The root `docker-compose.yml` (profile + local build) is for local/dev use.
> For Komodo, prefer these image-based files so the build happens once in a Build
> rather than on the deployment host. The profile route only applies to the root
> compose file via `COMPOSE_PROFILES` in the Stack environment.



## Bumping versions

Everything is pinned in **`deploy/docker/versions.env`** — edit one line there
and rebuild:

- **n8n:** bump `N8N_VERSION_PLAYWRIGHT`, `N8N_VERSION_N8N_V2`, or
  `N8N_VERSION_N8N_V3` (confirm the `n8nio/n8n:<ver>-debian` tag exists).
- **Playwright:** bump `PLAYWRIGHT_VERSION`, then run
  `npm install playwright@<ver>` so `package.json` + `package-lock.json` match.
  The `docker-images` workflow fails if `PLAYWRIGHT_VERSION` ≠ `package.json`'s
  `playwright`; the Variant A base tag follows `PLAYWRIGHT_VERSION` automatically.
- **Node (Variant A):** bump `NODE_VERSION`.

Then trigger a build: merge to `dev`, run the `Docker Images` workflow manually
(`workflow_dispatch`), or push an `img-v*` tag.

## Troubleshooting

- **`lib*.so not found` at browser launch:** the `pw` deps diff missed a package.
  Re-run `playwright install-deps` for the exact browser and widen the capture, or
  install Playwright's explicit trixie package list in the `pw` stage.
- **Browsers not found:** confirm `PLAYWRIGHT_BROWSERS_PATH=/ms-playwright` is set
  in the running container and `/ms-playwright` is owned by `node`.
- **n8n doesn't show the node:** confirm
  `N8N_CUSTOM_EXTENSIONS=/opt/n8n-custom/node_modules` and that
  `/opt/n8n-custom/node_modules/n8n-nodes-playwright-automation/package.json`
  exists and is readable by `node`.
- **`Permission denied` under `/home/node/.n8n` at startup:** the data volume is
  owned by root. Fix once with
  `docker run --rm -u 0 -v <volume>:/data alpine chown -R 1000:1000 /data`
  (n8n itself writes there; the custom node no longer needs the volume).
