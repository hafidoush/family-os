#!/bin/sh
# Copie le relais (fichier unique) dans l'extension Chrome et dans le site Family OS
# (public/drive/, pour l'installer sur iPhone avec l'app Userscripts).
cd "$(dirname "$0")" || exit 1
cp familyos-intermarche.user.js extension-chrome/familyos-intermarche.user.js
cp familyos-intermarche.user.js ../public/drive/familyos-intermarche.user.js
echo "Relais copié."
