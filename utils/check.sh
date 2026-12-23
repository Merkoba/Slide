#!/usr/bin/env bash
export NODE_OPTIONS="--no-warnings"

# Fail loudly instead of reporting a false "lint passed" when node is missing.
if ! command -v node > /dev/null; then
  echo "check.sh: node not found on PATH" >&2
  exit 1
fi

# Only check files that have changed recently
last_tag=$(git describe --tags --abbrev=0)

# Pick one
# files=$(git diff --name-only $last_tag HEAD -- '*.js')
files=$(git ls-files -- "*.js")
files=$(echo $files | tr " " "\n" | grep -vE '(^|/)songs/' | grep -vE '(^|/)dist/' | grep -vE '(^|/)vite.config.js$' | grep -vE '(^|/)src/libs/*' | tr "\n" " ")

if [ -n "$files" ]; then
  ./node_modules/.bin/eslint --cache -c eslint.config.mjs $files
fi