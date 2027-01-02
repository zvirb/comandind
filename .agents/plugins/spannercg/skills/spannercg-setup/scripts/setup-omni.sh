#!/usr/bin/env bash
set -euo pipefail

# Bootstrap local Spanner Omni in Docker, configure SpannerCG on this machine,
# and index or sync this repository using local gitignored .spannercg/ state
# plus a temporary SCIP overlay.

SPANNERCG_VERSION="0.1.19"
SCIP_TS_VERSION="0.6.2"
OMNI_IMAGE="us-docker.pkg.dev/spanner-omni/images/spanner-omni:2026.r4-lts.1"
CONTAINER_NAME="${SPANNERCG_OMNI_CONTAINER:-spannercg-omni}"
VOLUME_NAME="${SPANNERCG_OMNI_VOLUME:-spannercg-omni}"
ENDPOINT="${SPANNERCG_OMNI_ENDPOINT:-localhost:15000}"
OMNI_CPUS="${SPANNERCG_OMNI_CPUS:-2}"
USE_SCIP=1
REBUILD=0

for arg in "$@"; do
  case "$arg" in
    --no-scip) USE_SCIP=0 ;;
    --rebuild) REBUILD=1 ;;
    -h|--help)
      echo "Usage: $(basename "$0") [--no-scip] [--rebuild]"
      echo "  Starts local Spanner Omni, configures ~/.config/spannercg/config.json,"
      echo "  and indexes or syncs this repository (with scip-typescript by default)."
      echo "  --rebuild  Drop the remote graph and rebuild from scratch."
      echo "  --no-scip  Skip the scip-typescript overlay (--no-scip-guard)."
      exit 0
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      exit 1
      ;;
  esac
done

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$REPO_ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: node >= 22.16 is required." >&2
  exit 1
fi
if ! node -e 'const [maj, min] = process.versions.node.split(".").map(Number); process.exit((maj > 22 || (maj === 22 && min >= 16)) ? 0 : 1);'; then
  echo "Error: node $(node --version) is too old; SpannerCG requires >= 22.16.0." >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker is required to run local Spanner Omni." >&2
  exit 1
fi

run_spannercg() {
  if command -v spannercg >/dev/null 2>&1; then
    spannercg "$@"
  else
    npx -y "@google-cloud/spannercg@${SPANNERCG_VERSION}" "$@"
  fi
}

# Start or create the persistent Spanner Omni container.
if docker container inspect "$CONTAINER_NAME" >/dev/null 2>&1; then
  if [ "$(docker container inspect -f '{{.State.Running}}' "$CONTAINER_NAME")" != "true" ]; then
    echo "Starting stopped container ${CONTAINER_NAME}..."
    docker start "$CONTAINER_NAME" >/dev/null
  fi
else
  echo "Creating container ${CONTAINER_NAME} (${OMNI_IMAGE})..."
  docker run -d \
    --name "$CONTAINER_NAME" \
    --restart unless-stopped \
    --network host \
    --cpus="$OMNI_CPUS" \
    -v "${VOLUME_NAME}:/spanner" \
    "$OMNI_IMAGE" start-single-server >/dev/null
fi

PORT="${ENDPOINT##*:}"
HOST="${ENDPOINT%:*}"
if [ "$HOST" = "localhost" ]; then
  HOST="127.0.0.1"
fi

echo "Waiting for Spanner Omni at ${HOST}:${PORT}..."
READY=0
for _ in $(seq 1 45); do
  if (echo >/dev/tcp/"$HOST"/"$PORT") 2>/dev/null; then
    READY=1
    break
  fi
  sleep 2
done
if [ "$READY" != "1" ]; then
  echo "Error: Spanner Omni did not start listening on ${HOST}:${PORT} within 90s." >&2
  docker logs --tail 40 "$CONTAINER_NAME" >&2 || true
  exit 1
fi

CONFIG_FILE="${HOME}/.config/spannercg/config.json"
if [ ! -f "$CONFIG_FILE" ]; then
  echo "Configuring SpannerCG for local Spanner Omni (${ENDPOINT})..."
  printf 'n\n' | run_spannercg setup --backend omni --endpoint "$ENDPOINT"
fi

REPO_ID="$(node -e '
const fs = require("fs");
try {
  const cfg = JSON.parse(fs.readFileSync("spannercg.json", "utf8"));
  if (cfg.repoId) process.stdout.write(cfg.repoId);
} catch {}
')"
if [ -z "$REPO_ID" ]; then
  REPO_ID="$(basename "$(dirname "$REPO_ROOT")")/$(basename "$REPO_ROOT")"
fi

REPO_INFO="$(run_spannercg repos --json 2>/dev/null | node -e '
const fs = require("fs");
const target = process.argv[1];
try {
  const data = JSON.parse(fs.readFileSync(0, "utf8"));
  const list = Array.isArray(data) ? data : (data.repos || []);
  const match = list.find((r) => (typeof r === "string" ? r : (r.repoId || r.id || r.name)) === target);
  if (match) {
    const sha = typeof match === "object" && match.headSha ? match.headSha : "";
    process.stdout.write(`1\t${sha}`);
  } else {
    process.stdout.write("0\t");
  }
} catch {
  process.stdout.write("0\t");
}
' "$REPO_ID")"

IFS=$'\t' read -r ALREADY_INDEXED INDEXED_SHA <<< "$REPO_INFO"
ALREADY_INDEXED="${ALREADY_INDEXED:-0}"
INDEXED_SHA="${INDEXED_SHA:-}"
CURRENT_SHA="$(git rev-parse HEAD 2>/dev/null || true)"

if [ "$REBUILD" != "1" ] && [ "$ALREADY_INDEXED" = "1" ] && [ -d ".spannercg" ] && [ -n "$CURRENT_SHA" ] && [ "$INDEXED_SHA" = "$CURRENT_SHA" ] && [ -z "$(git status --porcelain)" ]; then
  echo "SpannerCG graph for ${REPO_ID} is already up to date at ${CURRENT_SHA:0:8}."
  run_spannercg status --repo "$REPO_ID"
  exit 0
fi

SCIP_ARGS=()
SCIP_DIR=""
cleanup() {
  if [ -n "$SCIP_DIR" ] && [ -d "$SCIP_DIR" ]; then
    rm -rf "$SCIP_DIR"
  fi
}
trap cleanup EXIT

if [ "$USE_SCIP" = "1" ] && [ -f "tsconfig.json" ]; then
  SCIP_DIR="$(mktemp -d)"
  echo "Building temporary scip-typescript overlay in ${SCIP_DIR}..."
  npx -y "@sourcegraph/scip-typescript@${SCIP_TS_VERSION}" index --output "${SCIP_DIR}/index-js.scip"
  SCIP_ARGS+=(--scip "${SCIP_DIR}/")
elif [ "$USE_SCIP" = "0" ]; then
  SCIP_ARGS+=(--no-scip-guard)
fi

if [ "$REBUILD" = "1" ] || { [ "$ALREADY_INDEXED" = "1" ] && [ ! -d ".spannercg" ]; }; then
  if [ "$ALREADY_INDEXED" = "1" ]; then
    echo "Dropping remote graph for ${REPO_ID} before rebuilding with local .spannercg/ state..."
    run_spannercg drop-repo --yes "$REPO_ID"
  fi
  rm -rf .spannercg
  echo "Indexing ${REPO_ID} into local Spanner Omni..."
  printf '\n\n' | SPANNERCG_REGISTRY_REPO_ID="$REPO_ID" run_spannercg index --store-source "${SCIP_ARGS[@]}"
elif [ "$ALREADY_INDEXED" = "1" ] && [ -d ".spannercg" ]; then
  echo "Syncing existing SpannerCG graph for ${REPO_ID}..."
  SPANNERCG_REGISTRY_REPO_ID="$REPO_ID" run_spannercg sync --store-source "${SCIP_ARGS[@]}"
else
  echo "Indexing ${REPO_ID} into local Spanner Omni..."
  printf '\n\n' | SPANNERCG_REGISTRY_REPO_ID="$REPO_ID" run_spannercg index --store-source "${SCIP_ARGS[@]}"
fi

run_spannercg status --repo "$REPO_ID"
