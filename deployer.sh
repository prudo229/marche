#!/usr/bin/env bash
# Met MarketDay en service dans Firebase : règles de sécurité, adresse marketday….web.app, puis serveur.
# À lancer depuis Google Cloud Shell (https://shell.cloud.google.com), dans le dossier du dépôt :
#   bash deployer.sh
set -euo pipefail
cd "$(dirname "$0")"
PROJET=marche-4e224
fb() { npx --yes firebase-tools@latest --project "$PROJET" "$@"; }

echo "== 1/4  Connexion à Firebase"
fb login --no-localhost

echo "== 2/4  Adresse du site"
SITE=$(node -e "try{console.log(require('./.firebaserc.local.json').site)}catch{}" 2>/dev/null || true)
if [ -z "$SITE" ]; then
  EXISTANTS=$(fb hosting:sites:list --json | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log((JSON.parse(s).result.sites||[]).map(x=>x.name.split('/').pop()).join(' ')))")
  for nom in marketday marketday-benin marketday-bj marketday-app marketday-letswork; do
    if [[ " $EXISTANTS " == *" $nom "* ]] || fb hosting:sites:create "$nom" >/dev/null 2>&1; then SITE=$nom; break; fi
  done
  [ -n "$SITE" ] || { echo "Aucune adresse marketday n'est libre. Créez un site dans Firebase > Hosting puis relancez."; exit 1; }
  echo "{\"site\":\"$SITE\"}" > .firebaserc.local.json
fi
# Adresse officielle visitée par les utilisateurs (Cloudflare) : liens des e-mails et retour de paiement.
export SITE_URL="https://marketday-benin.prudencegohoungo7.workers.dev"
echo "Adresse officielle : $SITE_URL (copie de secours : https://$SITE.web.app)"
fb target:apply hosting marketday "$SITE"

echo "== 3/4  Site et règles de sécurité (gratuit)"
npm ci
BASE_PATH=/ npm run build
fb deploy --only firestore,hosting:marketday
# Le comptage des visites a été retiré du site : on efface les anciens compteurs (sans effet s'il n'y en a plus).
fb firestore:delete stats --recursive --force || echo "Anciens compteurs de visites non effacés : supprimez la collection « stats » dans la console."

echo "== 4/4  Serveur : codes, e-mails, notifications, rappels, paiements (forfait Blaze requis)"
read -rp "Le projet est-il passé au forfait Blaze ? (o/n) " blaze
if [ "$blaze" != "o" ]; then
  echo "Le site est en ligne : $SITE_URL"
  echo "Relancez ce script après le passage à Blaze pour activer le serveur."
  exit 0
fi
FEDAPAY_ENV=$(grep -s '^FEDAPAY_ENV=' functions/.env | cut -d= -f2 || true)
printf 'FEDAPAY_ENV=%s\nSITE_URL=%s\n' "${FEDAPAY_ENV:-sandbox}" "$SITE_URL" > functions/.env

secret() { printf '%s' "$2" | fb functions:secrets:set "$1" --data-file - --force; }
existe() { fb functions:secrets:access "$1" >/dev/null 2>&1; }

if ! existe SMTP_URL; then
  echo "Adresse Gmail qui enverra les e-mails, et son « mot de passe d'application » (16 lettres)."
  echo "Il se crée sur https://myaccount.google.com/apppasswords (validation en 2 étapes requise)."
  read -rp "Adresse Gmail : " gmail
  read -rsp "Mot de passe d'application : " mdp; echo
  secret SMTP_URL "$(GMAIL="$gmail" MDP="$mdp" node -e "const e=encodeURIComponent;console.log('smtps://'+e(process.env.GMAIL.trim())+':'+e(process.env.MDP.replace(/\s/g,''))+'@smtp.gmail.com:465')")"
fi
for nom in FEDAPAY_SECRET_KEY FEDAPAY_WEBHOOK_SECRET; do
  if ! existe "$nom"; then
    read -rsp "$nom (Entrée si vous ne l'avez pas encore) : " v; echo
    # Sans clé, un secret aléatoire est enregistré : les paiements restent simplement indisponibles.
    secret "$nom" "${v:-non-configure-$(openssl rand -hex 24)}"
  fi
done
(cd functions && npm ci)
fb deploy --only functions --force
echo "Terminé. Site : $SITE_URL"
