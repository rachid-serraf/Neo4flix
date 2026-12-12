#!/usr/bin/env bash
#
# Neo4flix local development runner.
#
# Starts Neo4j, every Spring Boot microservice and the Angular dev server in the
# background, writes each service log to .dev/logs/<service>.log and provides a
# small interactive console to follow individual logs.
#
# Ctrl+C, Ctrl+D or closing the terminal stops every process that was started.
#
# Usage:
#   ./dev.sh [--no-neo4j] [--no-frontend] [--only movie-service,user-service]
#
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
COMPOSE_FILE="$ROOT_DIR/docker-compose.yml"
LOG_DIR="$ROOT_DIR/.dev/logs"

SKIP_NEO4J=0
SKIP_FRONTEND=0
ONLY=""

usage() {
  cat <<'EOF'
Usage: ./dev.sh [options]

Options:
  --no-neo4j            Do not start the Neo4j container.
  --no-frontend         Do not start the Angular dev server.
  --only a,b            Only start the listed backend services (comma separated).
  -h, --help            Show this help.

Environment:
  SKIP_NEO4J=1          Same as --no-neo4j.
  SKIP_FRONTEND=1       Same as --no-frontend.
  ONLY=movie-service    Same as --only.

Interactive commands:
  <service>             Follow that service's log.
  all                   Follow every log.
  status                Show whether each service is running.
  restart <service>     Restart one service.
  stop <service>        Stop one service.
  q / quit / exit       Stop everything and leave.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-neo4j) SKIP_NEO4J=1; shift ;;
    --no-frontend) SKIP_FRONTEND=1; shift ;;
    --only) ONLY="${2:-}"; shift 2 ;;
    --only=*) ONLY="${1#*=}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

SKIP_NEO4J="${SKIP_NEO4J:-0}"
SKIP_FRONTEND="${SKIP_FRONTEND:-0}"
ONLY="${ONLY:-}"

if [[ -t 1 ]]; then
  BOLD=$'\033[1m'; DIM=$'\033[2m'; RESET=$'\033[0m'
  GREEN=$'\033[32m'; RED=$'\033[31m'; YELLOW=$'\033[33m'; CYAN=$'\033[36m'
else
  BOLD=''; DIM=''; RESET=''; GREEN=''; RED=''; YELLOW=''; CYAN=''
fi

BACKEND_SERVICES=(movie-service user-service rating-service recommendation-service api-gateway)

declare -a SERVICE_ORDER=()
declare -A SERVICE_PID=()
declare -A SERVICE_LOG=()
declare -A SERVICE_PORT=()
declare -A SERVICE_KIND=()

COMPOSE=()
STARTED_NEO4J=0
CLEANED=0

mkdir -p "$LOG_DIR"

service_port() {
  case "$1" in
    movie-service) echo "${MOVIE_SERVICE_PORT:-8081}" ;;
    user-service) echo "${USER_SERVICE_PORT:-8082}" ;;
    rating-service) echo "${RATING_SERVICE_PORT:-8083}" ;;
    recommendation-service) echo "${RECOMMENDATION_SERVICE_PORT:-8084}" ;;
    api-gateway) echo "${API_GATEWAY_PORT:-8080}" ;;
    frontend) echo "${FRONTEND_PORT:-4200}" ;;
    neo4j) echo "7474/7687" ;;
    *) echo "-" ;;
  esac
}

is_running() {
  local pid="${1:-}"
  [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null
}

exists_service() {
  case "$1" in
    neo4j|frontend) return 0 ;;
    movie-service|user-service|rating-service|recommendation-service|api-gateway) return 0 ;;
    *) return 1 ;;
  esac
}

only_selected() {
  local name="$1"
  [[ -z "$ONLY" ]] && return 0
  local item
  IFS=',' read -ra _items <<< "$ONLY"
  for item in "${_items[@]}"; do
    item="${item//[[:space:]]/}"
    [[ "$item" == "$name" ]] && return 0
  done
  return 1
}

warn() { echo "${YELLOW}$*${RESET}" >&2; }
err()  { echo "${RED}$*${RESET}" >&2; }

detect_compose() {
  if docker compose version >/dev/null 2>&1; then
    COMPOSE=(docker compose)
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE=(docker-compose)
  else
    COMPOSE=()
  fi
}

wait_for_port() {
  local host="$1" port="$2" timeout="${3:-120}" elapsed=0
  while (( elapsed < timeout )); do
    if (exec 3<>"/dev/tcp/$host/$port") 2>/dev/null; then
      return 0
    fi
    sleep 1
    (( elapsed += 1 ))
    if (( elapsed % 5 == 0 )); then
      printf '.'
    fi
  done
  printf '\n'
  return 1
}

start_neo4j() {
  [[ "$SKIP_NEO4J" -eq 1 ]] && return 0

  if ! command -v docker >/dev/null 2>&1; then
    warn "Docker not found, skipping Neo4j. Start it yourself or use --no-neo4j."
    return 0
  fi

  detect_compose
  if [[ ${#COMPOSE[@]} -eq 0 ]]; then
    warn "Docker Compose not found, skipping Neo4j."
    return 0
  fi

  if "${COMPOSE[@]}" -f "$COMPOSE_FILE" ps --services --filter status=running 2>/dev/null | grep -qx neo4j; then
    echo "Neo4j already running."
    STARTED_NEO4J=0
    return 0
  fi

  echo "Starting Neo4j..."
  if ! "${COMPOSE[@]}" -f "$COMPOSE_FILE" up -d neo4j; then
    err "Could not start Neo4j via Docker Compose."
    return 1
  fi
  STARTED_NEO4J=1

  echo -n "Waiting for Neo4j on port 7687 "
  if wait_for_port localhost 7687 180; then
    echo " ${GREEN}ready${RESET}"
  else
    warn "Neo4j did not open port 7687 in time; services will keep retrying."
  fi
}

start_bg() {
  local name="$1" workdir="$2"; shift 2
  local log="$LOG_DIR/$name.log"
  : > "$log"

  (
    cd "$workdir" || exit 1
    exec setsid "$@"
  ) >>"$log" 2>&1 </dev/null &

  local pid=$!
  SERVICE_PID["$name"]="$pid"
  SERVICE_LOG["$name"]="$log"
  SERVICE_PORT["$name"]="$(service_port "$name")"
  local existing found=0
  for existing in "${SERVICE_ORDER[@]}"; do
    if [[ "$existing" == "$name" ]]; then found=1; break; fi
  done
  [[ "$found" -eq 0 ]] && SERVICE_ORDER+=("$name")
  echo "  ${GREEN}started${RESET} $name (pid $pid, log $log)"
}

start_one() {
  local name="$1"
  SERVICE_KIND["$name"]="backend"
  case "$name" in
    movie-service)
      start_bg "$name" "$BACKEND_DIR" ./gradlew :movie-service:bootRun --console=plain ;;
    user-service)
      start_bg "$name" "$BACKEND_DIR" ./gradlew :user-service:bootRun --console=plain ;;
    rating-service)
      start_bg "$name" "$BACKEND_DIR" ./gradlew :rating-service:bootRun --console=plain ;;
    recommendation-service)
      start_bg "$name" "$BACKEND_DIR" ./gradlew :recommendation-service:bootRun --console=plain ;;
    api-gateway)
      start_bg "$name" "$BACKEND_DIR" ./gradlew :api-gateway:bootRun --console=plain ;;
    frontend)
      SERVICE_KIND["$name"]="frontend"
      start_bg "$name" "$FRONTEND_DIR" npm start ;;
    *)
      err "Unknown service: $name"
      return 1 ;;
  esac
}

stop_pid() {
  local pid="${1:-}"
  [[ -z "$pid" ]] && return 0
  kill -0 "$pid" 2>/dev/null || return 0

  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  local i
  for (( i = 0; i < 25; i++ )); do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 0.1
  done
  kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
}

stop_service() {
  local name="$1"
  if [[ "$name" == "neo4j" ]]; then
    if [[ ${#COMPOSE[@]} -gt 0 ]]; then
      echo "  stopping neo4j"
      "${COMPOSE[@]}" -f "$COMPOSE_FILE" stop neo4j >/dev/null 2>&1 || true
    fi
    STARTED_NEO4J=0
    return 0
  fi

  local pid="${SERVICE_PID[$name]:-}"
  [[ -z "$pid" ]] && return 0
  echo "  stopping $name"
  stop_pid "$pid"
  unset 'SERVICE_PID[$name]'
}

cleanup() {
  [[ "$CLEANED" -eq 1 ]] && return 0
  CLEANED=1
  trap - INT TERM HUP EXIT

  echo
  echo "${YELLOW}Stopping all services...${RESET}"

  local i name
  for (( i = ${#SERVICE_ORDER[@]} - 1; i >= 0; i-- )); do
    name="${SERVICE_ORDER[i]}"
    stop_service "$name"
  done

  if [[ "$STARTED_NEO4J" -eq 1 && ${#COMPOSE[@]} -gt 0 ]]; then
    echo "  stopping neo4j"
    "${COMPOSE[@]}" -f "$COMPOSE_FILE" stop neo4j >/dev/null 2>&1 || true
  fi

  echo "${GREEN}All services stopped.${RESET}"
}

on_signal() {
  cleanup
  exit 130
}

print_status() {
  printf '%-24s %-9s %-10s %s\n' "SERVICE" "KIND" "PORT" "STATE"
  printf '%-24s %-9s %-10s ' "neo4j" "docker" "7474/7687"
  if [[ ${#COMPOSE[@]} -gt 0 ]] && "${COMPOSE[@]}" -f "$COMPOSE_FILE" ps --services --filter status=running 2>/dev/null | grep -qx neo4j; then
    echo "${GREEN}running${RESET}"
  else
    echo "${DIM}stopped${RESET}"
  fi

  local name kind state
  for name in "${SERVICE_ORDER[@]}"; do
    kind="${SERVICE_KIND[$name]:-service}"
    if is_running "${SERVICE_PID[$name]:-}"; then
      state="${GREEN}running${RESET}"
    else
      state="${RED}stopped${RESET}"
    fi
    printf '%-24s %-9s %-10s %s\n' "$name" "$kind" "${SERVICE_PORT[$name]:--}" "$state"
  done
}

stream_logs() {
  local -a files=()
  local name
  for name in "$@"; do
    [[ -f "${SERVICE_LOG[$name]:-}" ]] && files+=("${SERVICE_LOG[$name]}")
  done
  if [[ ${#files[@]} -eq 0 ]]; then
    warn "No log files found yet."
    return 0
  fi

  echo "${DIM}-- streaming (press any key to return, Ctrl+C stops everything) --${RESET}"
  tail -n 40 -f "${files[@]}" &
  local tail_pid=$!

  local key
  if ! read -rsn1 key; then
    kill "$tail_pid" 2>/dev/null
    wait "$tail_pid" 2>/dev/null
    return 1
  fi
  kill "$tail_pid" 2>/dev/null
  wait "$tail_pid" 2>/dev/null
  return 0
}

show_menu() {
  cat <<EOF

${BOLD}Neo4flix dev${RESET} — logs: ${CYAN}$LOG_DIR${RESET}
  ${BOLD}<service>${RESET}  follow a service log (e.g. ${CYAN}movie-service${RESET}, ${CYAN}frontend${RESET})
  ${BOLD}all${RESET}        follow every log
  ${BOLD}status${RESET}     show service state
  ${BOLD}restart <s>${RESET} restart a service
  ${BOLD}stop <s>${RESET}    stop a service
  ${BOLD}q${RESET}          stop everything and exit
EOF
}

connect_stdin_to_tty() {
  # When launched from an IDE the script may not have a controlling terminal.
  if [[ ! -t 0 && -t 1 ]]; then
    exec </dev/tty 2>/dev/null || true
  fi
}

connect_stdin_to_tty
detect_compose

trap on_signal INT TERM HUP
trap cleanup EXIT

echo "${BOLD}Neo4flix development environment${RESET}"

start_neo4j || true

echo
echo "Starting backend services..."
for name in "${BACKEND_SERVICES[@]}"; do
  if only_selected "$name"; then
    start_one "$name"
  fi
done

if [[ "$SKIP_FRONTEND" -eq 0 ]] && only_selected "frontend"; then
  echo "Starting frontend..."
  start_one "frontend"
fi

echo
print_status
show_menu

while true; do
  printf '\n%s> %s' "$BOLD" "$RESET"
  if ! read -r cmd; then
    exit 0
  fi

  cmd="${cmd#"${cmd%%[![:space:]]*}"}"
  cmd="${cmd%"${cmd##*[![:space:]]}"}"

  case "$cmd" in
    "")
      continue ;;
    q|quit|exit)
      exit 0 ;;
    status)
      print_status ;;
    all)
      stream_logs "${SERVICE_ORDER[@]}" || exit 0 ;;
    restart\ *|stop\ *)
      action="${cmd%% *}"
      target="${cmd#* }"
      if ! exists_service "$target"; then
        warn "Unknown service: $target"
        continue
      fi
      if [[ "$action" == "stop" ]]; then
        stop_service "$target"
        continue
      fi
      if [[ "$target" == "neo4j" ]]; then
        stop_service "neo4j"
        start_neo4j || true
      else
        is_running "${SERVICE_PID[$target]:-}" && stop_service "$target"
        start_one "$target"
      fi ;;
    *)
      if exists_service "$cmd"; then
        if [[ "$cmd" == "neo4j" ]]; then
          warn "Neo4j runs in Docker; see: docker compose logs -f neo4j"
          continue
        fi
        stream_logs "$cmd" || exit 0
      else
        warn "Unknown command: $cmd (try 'status', a service name, or 'q')"
      fi ;;
  esac
done
