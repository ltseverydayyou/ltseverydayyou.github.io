#!/bin/sh
set -eu
exec sh "$(dirname "$0")/github-push-generated.sh" "$@"
