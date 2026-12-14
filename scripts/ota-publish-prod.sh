#!/usr/bin/env bash
# OTA-Publish auf den production-Branch — mit Schutz gegen die Env-Falle vom 04.11.
# (lokale .env wurde ins Prod-Bundle eingebacken → alle User zeigten auf 192.168.x).
#
# Ablauf:
#   1. Lokale .env/.env.local werden für die Dauer des Publishes weggeräumt.
#   2. Prod-Env wird von den EAS-Servern gezogen (eas env:pull) und ein
#      Preflight-Export gebaut.
#   3. Gate: dist/ darf keine lokalen URLs enthalten und MUSS die Prod-Supabase-URL
#      enthalten — sonst Abbruch vor dem Publish.
#   4. Publish pro Plattform (Web-Bundle-Falle) mit --environment production.
#
# Usage: ./scripts/ota-publish-prod.sh "Update-Message"

set -euo pipefail
cd "$(dirname "$0")/.."

MSG="${1:?Usage: $0 \"Update-Message\"}"
PROD_SUPABASE_URL="laciueqbsljlmzqcdtpr.supabase.co"
BAD_PATTERN='192\.168\.|127\.0\.0\.1|localhost:5432|:54321|:3001'

# --- 1. Lokale Env isolieren (Restore garantiert via trap) -------------------
STASHED=()
PULLED=0
cleanup() {
    # das von env:pull erzeugte .env.local entfernen, DANN Originale zurücklegen
    [ "$PULLED" = "1" ] && rm -f .env.local
    for f in "${STASHED[@]}"; do mv -f "$f.ota-publish-bak" "$f"; done
}
trap cleanup EXIT
for f in .env .env.local .env.development; do
    if [ -f "$f" ]; then
        mv "$f" "$f.ota-publish-bak"
        STASHED+=("$f")
    fi
done

# --- 2. Prod-Env von EAS ziehen + Preflight-Export ---------------------------
npx eas-cli env:pull --environment production --non-interactive
PULLED=1
rm -rf dist
npx expo export --clear --platform ios --platform android

# --- 3. Gate: Bundle-Inhalt prüfen -------------------------------------------
if grep -rE "$BAD_PATTERN" dist/ >/dev/null 2>&1; then
    echo "ABBRUCH: Lokale Dev-URLs im Export gefunden:" >&2
    grep -rEo "$BAD_PATTERN[^\"' ]*" dist/ | sort -u >&2
    exit 1
fi
if ! grep -r "$PROD_SUPABASE_URL" dist/ >/dev/null 2>&1; then
    echo "ABBRUCH: Prod-Supabase-URL ($PROD_SUPABASE_URL) fehlt im Export." >&2
    exit 1
fi
echo "✓ Gate bestanden: keine Dev-URLs, Prod-Supabase-URL vorhanden."

# --- 4. Publish pro Plattform -------------------------------------------------
for platform in ios android; do
    npx eas-cli update --branch production --environment production \
        --platform "$platform" --message "$MSG" --non-interactive
done

echo ""
echo "✓ Publiziert. Verifikation: npx eas-cli update:list --branch production --limit 3"
