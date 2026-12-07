#!/usr/bin/env bash
# One-command deploy behind your existing Caddy.
#
#   ./deploy.sh cryptodashboard.ittqc.com
#
# Optional overrides:
#   CADDY_CONTAINER=stocky-caddy-1
#   CADDYFILE=/home/ubuntu/pos/stocky-docker/Caddyfile
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

DOMAIN="${1:-}"
CADDY="${CADDY_CONTAINER:-stocky-caddy-1}"
NETWORK="cryptodash_default"

die() { echo "ERROR: $*" >&2; exit 1; }
[ -n "$DOMAIN" ] || die "usage: ./deploy.sh <domain>   e.g. ./deploy.sh cryptodashboard.ittqc.com"
docker inspect "$CADDY" >/dev/null 2>&1 || die "Caddy container '$CADDY' not found (set CADDY_CONTAINER=...)"

# Find the Caddyfile on the host from the Caddy container's mount
CADDYFILE="${CADDYFILE:-$(docker inspect "$CADDY" --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}')}"
[ -f "$CADDYFILE" ] || die "Caddyfile not found (set CADDYFILE=/path/to/Caddyfile)"

echo "==> 1/5 Settings"
echo "    nothing to configure (static site, no secrets)"

echo "==> 2/5 Build and start containers"
docker compose up -d --build

echo "==> 3/5 Connect Caddy to the $NETWORK network"
if docker inspect "$CADDY" --format '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}' | grep -qw "$NETWORK"; then
    echo "    already connected"
else
    docker network connect "$NETWORK" "$CADDY"
    echo "    connected"
fi

echo "==> 4/5 Add $DOMAIN to $CADDYFILE"
if grep -qE "^${DOMAIN//./\\.}[[:space:]]*\{" "$CADDYFILE"; then
    echo "    already present - not touched"
else
    cp "$CADDYFILE" "$CADDYFILE.bak.$(date +%Y%m%d%H%M%S)"
    # Append (>>) keeps the file's inode, so Caddy's bind mount sees the change
    sed "s/__DOMAIN__/$DOMAIN/" caddy/cryptodash.caddy >> "$CADDYFILE"
    echo "    added (backup saved next to it)"
fi

echo "==> 5/5 Validate and reload Caddy"
if ! docker exec "$CADDY" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
    docker exec "$CADDY" caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile || true
    die "Caddyfile is invalid - restore the newest $CADDYFILE.bak.* and check the error above"
fi
docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile \
    || docker restart "$CADDY"

cat <<DONE

Done. In ~30 seconds open:  https://$DOMAIN
  (make sure the DNS A record for $DOMAIN points at this server)

Check:
  curl -s https://$DOMAIN/health; echo
  docker logs --tail 20 $CADDY      # certificate status
DONE
