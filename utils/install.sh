#!/usr/bin/env bash
# Install JS dependencies. Uses `npm install` (not `npm ci`) because
# package-lock.json is git-ignored, so the local lockfile may be stale.
# Direct dependencies are pinned in package.json to keep builds reproducible.
npm install &&
cd server &&
python3 -m venv venv &&
venv/bin/pip install -r requirements.txt
