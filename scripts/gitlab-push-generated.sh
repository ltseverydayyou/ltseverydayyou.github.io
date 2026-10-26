#!/bin/sh
set -eu
git add -- "$@"
if git diff --cached --quiet; then
  echo "Generated files are current"
  exit 0
fi
git config user.name "GitLab CI"
git config user.email "gitlab-ci@users.noreply.gitlab.com"
git commit -m "chore: update generated site assets [skip ci]"
git remote set-url origin "https://gitlab-ci-token:${CI_JOB_TOKEN}@${CI_SERVER_HOST}/${CI_PROJECT_PATH}.git"
git push -o ci.skip origin "HEAD:${CI_DEFAULT_BRANCH}"
