#!/usr/bin/env bash
# Installs the qa-automation-framework skill and the qa-automation-reviewer agent for Claude Code.
#
# Usage:
#   ./install.sh                     user level: ~/.claude (available in every project)
#   ./install.sh --project <dir>     project level: <dir>/.claude (commit it to share with the team)
#   ./install.sh --link              symlink instead of copy (edits in this repo apply immediately)
#   ./install.sh --uninstall [--project <dir>]
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET="$HOME/.claude"
LINK=0
UNINSTALL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --project) TARGET="$(cd "${2:?--project needs a directory}" && pwd)/.claude"; shift ;;
    --link) LINK=1 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

SKILL_SRC="$REPO_DIR/skills/qa-automation-framework"
AGENT_SRC="$REPO_DIR/agents/qa-automation-reviewer.md"
SKILL_DST="$TARGET/skills/qa-automation-framework"
AGENT_DST="$TARGET/agents/qa-automation-reviewer.md"

if [[ $UNINSTALL -eq 1 ]]; then
  rm -rf "$SKILL_DST" "$AGENT_DST"
  echo "Removed the skill and agent from $TARGET"
  exit 0
fi

mkdir -p "$TARGET/skills" "$TARGET/agents"
rm -rf "$SKILL_DST" "$AGENT_DST"

if [[ $LINK -eq 1 ]]; then
  ln -s "$SKILL_SRC" "$SKILL_DST"
  ln -s "$AGENT_SRC" "$AGENT_DST"
else
  cp -R "$SKILL_SRC" "$SKILL_DST"
  cp "$AGENT_SRC" "$AGENT_DST"
fi
chmod +x "$SKILL_DST/scripts/"*.sh "$SKILL_DST/scripts/"*.mjs

echo "Installed into $TARGET"
echo "  skill: qa-automation-framework   (/qa-automation-framework, or just ask Claude to build a test framework)"
echo "  agent: qa-automation-reviewer    (ask Claude to review the tests with the qa-automation-reviewer agent)"
echo "Restart Claude Code (or start a new session) to load them."
