#!/usr/bin/env bash
# OTA-Publish auf den production-Branch — mit Schutz gegen die Env-Falle vom 04.11.
# (lokale .env wurde ins Prod-Bundle eingebacken → alle User zeigten auf 192.168.x).
#
# Ablauf:
#   1. Lokale .env/.env.local werden für die Dauer des Publishes weggeräumt.
#   2. Prod-Env wird von den EAS-Servern gezogen (eas env:pull) und ein
#      Preflight-Export gebaut.
#   3. Gate: das Hermes-Bundle darf keine lokalen URLs enthalten und MUSS die
#      Prod-Supabase-URL und den Superwall-Key enthalten — sonst Abbruch vor dem
#      Publish. Geprüft per `strings` auf der .hbc (grep -r übersieht Treffer im
#      Binärbundle) und mit Here-Strings (`echo | grep -q` + pipefail = SIGPIPE).
#   4. Publish pro Plattform (Web-Bundle-Falle) mit --environment production.
#
# Usage: ./scripts/ota-publish-prod.sh "Update-Message" [Rollout-Prozent 1–100, Default 100]
#        OTA_DRY_RUN=1 ./scripts/ota-publish-prod.sh "…"  → nur Export + Gate, kein Publish

set -euo pipefail
cd "$(dirname "$0")/.."

MSG="${1:?Usage: $0 \"Update-Message\" [Rollout-Prozent]}"
ROLLOUT="${2:-100}"
[[ "$ROLLOUT" =~ ^[0-9]+$ ]] && [ "$ROLLOUT" -ge 1 ] && [ "$ROLLOUT" -le 100 ] || { echo "Rollout-Prozent muss 1–100 sein" >&2; exit 1; }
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
for platform in ios android; do
    HBC=$(find "dist/_expo/static/js/$platform" -name "*.hbc" | head -1)
    [ -n "$HBC" ] || { echo "ABBRUCH: kein $platform-Bundle in dist/" >&2; exit 1; }
    STR=$(strings "$HBC")
    if grep -qE "$BAD_PATTERN" <<< "$STR"; then
        echo "ABBRUCH: Lokale Dev-URLs im $platform-Bundle:" >&2
        grep -oE "($BAD_PATTERN)[^\"' ]*" <<< "$STR" | sort -u >&2
        exit 1
    fi
    grep -qF "$PROD_SUPABASE_URL" <<< "$STR" || { echo "ABBRUCH: Prod-Supabase-URL fehlt im $platform-Bundle." >&2; exit 1; }
    KEY_VAR="EXPO_PUBLIC_SUPERWALL_API_KEY_$(tr '[:lower:]' '[:upper:]' <<< "$platform")"
    SW=$(grep "^$KEY_VAR=" .env.local | cut -d= -f2- | tr -d '"')
    [ -n "$SW" ] && grep -qF "$SW" <<< "$STR" || { echo "ABBRUCH: $KEY_VAR fehlt im $platform-Bundle." >&2; exit 1; }
done
echo "✓ Gate bestanden: keine Dev-URLs, Prod-Supabase-URL + Superwall-Keys in beiden Bundles."
if [ "${OTA_DRY_RUN:-0}" = "1" ]; then
    echo "OTA_DRY_RUN=1 → kein Publish."
    exit 0
fi

# --- 4. Publish pro Plattform -------------------------------------------------
# EAS nimmt --rollout-percentage nur 0–99; 100 % = Flag weglassen
ROLLOUT_ARGS=()
[ "$ROLLOUT" -lt 100 ] && ROLLOUT_ARGS=(--rollout-percentage "$ROLLOUT")
for platform in ios android; do
    npx eas-cli update --branch production --environment production \
        --platform "$platform" --message "$MSG" "${ROLLOUT_ARGS[@]}" --non-interactive
done

echo ""
echo "✓ Publiziert. Verifikation: npx eas-cli update:list --branch production --limit 3"
