#!/usr/bin/env bash
# Install JS dependencies (exact versions from package-lock.json)
npm ci &&
cd server &&
python3 -m venv venv &&
venv/bin/pip install -r requirements.txt
