#!/usr/bin/env bash
# Add a daily NHL HTML report.
# Usage: scripts/add_report.sh /path/to/report.html 2026-12-30
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [[ $# -lt 2 ]]; then
  echo "Usage: $0 /path/to/report.html YYYY-MM-DD [--title TITLE] [--games N]" >&2
  exit 1
fi
exec python3 "$ROOT/scripts/add_report.py" "$@"
