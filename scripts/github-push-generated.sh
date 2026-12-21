#!/bin/sh
set -eu
[ "$#" -gt 0 ] || { echo "Specify generated paths." >&2; exit 2; }
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)
site_git() { git -c "safe.directory=$root" -c core.hooksPath=/dev/null -C "$root" "$@"; }
cd "$root"
remote=$(site_git remote get-url --push origin)
case "$remote" in
  https://github.com/ltseverydayyou/ltseverydayyou.github.io.git|https://github.com/ltseverydayyou/ltseverydayyou.github.io|git@github.com:ltseverydayyou/ltseverydayyou.github.io.git) ;;
  *) echo "Expected the GitHub site as origin." >&2; exit 1 ;;
esac
branch=$(site_git branch --show-current)
[ "$branch" = main ] || { echo "Switch to main first." >&2; exit 1; }
site_git add -- "$@"
if site_git diff --cached --quiet -- "$@"; then
  echo "Generated files are current."
  exit 0
fi
site_git -c user.name=ltseverydayyou -c user.email=117316014+ltseverydayyou@users.noreply.github.com commit --only -m "Update generated site assets" -- "$@"
site_git push origin HEAD:refs/heads/main
