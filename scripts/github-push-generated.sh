#!/bin/sh
set -eu
[ "$#" -gt 0 ] || { echo "Specify generated paths." >&2; exit 2; }
root=$(git rev-parse --show-toplevel)
cd "$root"
remote=$(git remote get-url --push origin)
case "$remote" in
  https://github.com/ltseverydayyou/ltseverydayyou.github.io.git|https://github.com/ltseverydayyou/ltseverydayyou.github.io|git@github.com:ltseverydayyou/ltseverydayyou.github.io.git) ;;
  *) echo "Expected the GitHub site as origin." >&2; exit 1 ;;
esac
branch=$(git branch --show-current)
[ "$branch" = main ] || { echo "Switch to main first." >&2; exit 1; }
git add -- "$@"
if git diff --cached --quiet -- "$@"; then
  echo "Generated files are current."
  exit 0
fi
git -c user.name=ltseverydayyou -c user.email=117316014+ltseverydayyou@users.noreply.github.com commit --only -m "Update generated site assets" -- "$@"
git push origin HEAD:refs/heads/main
