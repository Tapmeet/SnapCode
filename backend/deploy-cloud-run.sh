#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:?Set PROJECT_ID}"
REGION="${REGION:-northamerica-northeast2}"
SERVICE="${SERVICE:-snapcode-api}"

# Secret must already exist:
# printf '%s' "$GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=- --replication-policy=automatic

gcloud run deploy "$SERVICE" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --source . \
  --allow-unauthenticated \
  --min 0 \
  --max 3 \
  --cpu 1 \
  --memory 512Mi \
  --concurrency 20 \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
