#!/usr/bin/env bash
# Sets up a TEST Supabase project for the Free/Pro billing flow (docs/billing.md).
# Never point this at the production project.
#
#   TOSS_SECRET_KEY=test_sk_... scripts/billing-test-setup.sh <test-project-ref> <preview-origin>
#
# Needs: `npx supabase login` done once. Optional: PRO_PRICE_KRW (default 4900).
set -euo pipefail

ref="${1:?test Supabase project ref}"
origin="${2:?preview origin, e.g. https://gradpilot-git-billing-me.vercel.app}"
price="${PRO_PRICE_KRW:-4900}"
supabase=(npx --yes supabase@latest)

[[ "${TOSS_SECRET_KEY:-}" == test_sk_* ]] || {
  echo "TOSS_SECRET_KEY must be a Toss *test* secret key (test_sk_...)." >&2
  exit 1
}
[[ "$origin" =~ ^https://[a-z0-9.-]+$ ]] || {
  echo "Preview origin must look like https://host (no path or trailing slash)." >&2
  exit 1
}

read -r -p "Type the TEST project ref again to confirm ($ref): " again
[[ "$again" == "$ref" ]] || { echo "Cancelled." >&2; exit 1; }

"${supabase[@]}" link --project-ref "$ref"
"${supabase[@]}" db push
"${supabase[@]}" secrets set --project-ref "$ref" \
  TOSS_SECRET_KEY="$TOSS_SECRET_KEY" \
  PRO_PRICE_KRW="$price" \
  BILLING_CRON_SECRET="$(openssl rand -hex 32)" \
  ALLOWED_ORIGINS="$origin"
"${supabase[@]}" functions deploy gradpilot-account --project-ref "$ref"
"${supabase[@]}" functions deploy gradpilot-billing --project-ref "$ref"

cat <<MSG

Supabase test project is ready. In Vercel → Settings → Environment Variables,
add these for the **Preview** environment only, then redeploy the preview:

  NEXT_PUBLIC_SUPABASE_URL=https://$ref.supabase.co
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<sb_publishable_... from the test project's API keys>
  NEXT_PUBLIC_ACCOUNT_IDS=1
  NEXT_PUBLIC_BILLING=1
  NEXT_PUBLIC_TOSS_CLIENT_KEY=<test_ck_... paired with the secret key>
  NEXT_PUBLIC_PRO_PRICE_KRW=$price
MSG
