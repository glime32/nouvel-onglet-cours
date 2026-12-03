#!/bin/bash
# Compile l'index des PDF de cours et le déclare comme hôte natif d'Helium (com.glime.pdf).
set -e
cd "$(dirname "$0")/pdf-cherche"
nice -n 19 cargo build --release --offline
install -Dm755 target/release/pdf-cherche ~/.local/bin/pdf-cherche
d=~/.config/net.imput.helium/NativeMessagingHosts
mkdir -p "$d"
cat > "$d/com.glime.pdf.json" <<FIN
{
  "name": "com.glime.pdf",
  "description": "Nouvel onglet : recherche dans les PDF de cours (Moodle-S1) et ouverture dans le lecteur",
  "path": "$HOME/.local/bin/pdf-cherche",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://lhcecfkpdfbpdlocekmammaghmhpedig/"]
}
FIN
~/.local/bin/pdf-cherche maj
