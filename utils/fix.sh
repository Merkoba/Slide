#!/usr/bin/env bash
files=$(git ls-files -- "*.js")
files=$(echo $files | tr " " "\n" | grep -vE '(^|/)songs/' | grep -vE '(^|/)dist/' | grep -vE '(^|/)vite.config.js$' | grep -vE '(^|/)src/libs/*' | tr "\n" " ")

if [ -n "$files" ]; then
  ./node_modules/.bin/eslint --fix -c eslint.config.mjs $files
fi