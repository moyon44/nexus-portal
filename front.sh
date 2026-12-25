#!/bin/bash
# Front du portail.
#   ./front.sh        compile et met en ligne (à lancer après chaque modification du code)
#   ./front.sh dev    passe en mode développement : les modifications s'affichent en direct
# Seul le conteneur nexus-portal est touché (--no-deps) : ni la base, ni le backend.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

case "${1:-prod}" in
  prod) files=(-f docker-compose.yml) ;;
  dev)  files=(-f docker-compose.yml -f docker-compose.dev.yml) ;;
  *)    echo "Usage : $0 [prod|dev]" >&2; exit 1 ;;
esac

# Si la compilation échoue, on s'arrête ici et la version en ligne ne bouge pas.
docker compose "${files[@]}" build nexus-portal
docker compose "${files[@]}" up -d --no-deps --no-build nexus-portal

# Le conteneur recréé peut changer d'adresse : nginx doit la relire.
for _ in $(seq 1 30); do
  docker exec nexus-portal-nginx wget -qO /dev/null http://nexus-portal:3000/ 2>/dev/null && break
  sleep 1
done
docker exec nexus-portal-nginx nginx -s reload 2>/dev/null
sleep 1
if curl -fsS -m 10 -o /dev/null http://127.0.0.1/; then
  echo "Portail en ligne (${1:-prod})."
else
  echo "Le portail ne répond pas : docker compose logs nexus-portal" >&2; exit 1
fi
