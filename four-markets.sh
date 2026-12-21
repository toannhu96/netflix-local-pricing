#!/bin/sh
set -eu
curl -fsS --max-time 160 \
  -H 'Accept: application/json' \
  -H 'X-Countries: pk,ar,vn,us' \
  https://price.context.dev/help.netflix.com/en/node/24926
