#!/usr/bin/env bash

# Purpose: run the Odyssey Health Docker Compose stacks from repo scripts.
# Used by: root package.json compose:* scripts.
# Notes: detects the host-visible repository path when running Docker from
# inside the devcontainer, then exports OH_REPO_ROOT so bind mounts work with
# Docker-outside-of-Docker workflows.

set -euo pipefail

usage() {
    cat <<'USAGE'
Usage: bash scripts/compose.sh <dev|test> <config|up|down|logs|ps> [args...]
USAGE
}

if [ "$#" -lt 2 ]; then
    usage >&2
    exit 2
fi

stack="$1"
action="$2"
shift 2

case "$stack" in
    dev)
        compose_files=(-f infra/compose/docker-compose.yml -f infra/compose/docker-compose.dev.yml)
        export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-oh-dev}"
        ;;
    test)
        compose_files=(-f infra/compose/docker-compose.yml -f infra/compose/docker-compose.test.yml)
        export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-oh-test}"
        ;;
    *)
        usage >&2
        exit 2
        ;;
esac

case "$action" in
    config | up | down | logs | ps)
        ;;
    *)
        usage >&2
        exit 2
        ;;
esac

detect_container_id() {
    local cgroup_path
    local cgroup_id
    if [ -f /proc/1/cpuset ]; then
        cgroup_path="$(head -1 /proc/1/cpuset 2>/dev/null || true)"
        cgroup_id="$(basename "$cgroup_path" 2>/dev/null || true)"
        if [[ "$cgroup_id" =~ ^[a-f0-9]{12,64}$ ]]; then
            printf '%s\n' "$cgroup_id"
            return 0
        fi
    fi

    hostname
}

detect_host_repo_root() {
    if [ -n "${OH_REPO_ROOT:-}" ]; then
        printf '%s\n' "$OH_REPO_ROOT"
        return 0
    fi

    local container_id
    container_id="$(detect_container_id)"

    if [ -z "$container_id" ]; then
        return 1
    fi

    docker inspect "$container_id" \
        --format '{{range .Mounts}}{{printf "%s|%s\n" .Source .Destination}}{{end}}' 2>/dev/null |
        while IFS='|' read -r source destination; do
            if [ -z "$source" ] || [ -z "$destination" ]; then
                continue
            fi

            case "$PWD/" in
                "$destination"/*)
                    relative_path="${PWD#"$destination"}"
                    printf '%s%s\n' "$source" "$relative_path"
                    return 0
                    ;;
            esac
        done
}

detected_root="$(detect_host_repo_root || true)"
if [ -z "$detected_root" ]; then
    detected_root="$PWD"
fi

export OH_REPO_ROOT="$detected_root"

case "$action" in
    config)
        docker compose "${compose_files[@]}" config "$@"
        ;;
    up)
        docker compose "${compose_files[@]}" up --build "$@"
        ;;
    down)
        docker compose "${compose_files[@]}" down "$@"
        ;;
    logs)
        docker compose "${compose_files[@]}" logs -f "$@"
        ;;
    ps)
        docker compose "${compose_files[@]}" ps "$@"
        ;;
esac
