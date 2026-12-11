# DOOM Shareware WASM

Le raccourci du bureau lance la version solo du portage WebAssembly
[cloudflare/doom-wasm](https://github.com/cloudflare/doom-wasm). La page,
`default.cfg`, le JavaScript et le module WASM sont servis localement par
Nginx ; aucun service multijoueur ni téléchargement depuis le navigateur
n'est nécessaire. `/doom/` est le chemin proxifié par Vite en développement et
par Nginx en production. La partie démarre automatiquement quand le moteur est
initialisé. Selon les règles d’autoplay du navigateur, le son peut rester
suspendu jusqu’au premier clic ou appui de touche dans le jeu.

## Ressources et licence

Les binaires `websockets-doom.js` et `websockets-doom.wasm` sont compilés depuis
le portage [cloudflare/doom-wasm](https://github.com/cloudflare/doom-wasm), à
la révision immuable
[`65e0d3ae2ffa604155eebd96ed40da6567bd08f4`](https://github.com/cloudflare/doom-wasm/tree/65e0d3ae2ffa604155eebd96ed40da6567bd08f4).
Le patcher `patches/0001-skip-opl-detection-on-emscripten.py` saute la
détection synchrone de la puce OPL qui attend le callback audio et fige le
navigateur ; il conserve le pilote SDL et son émulation logicielle OPL3. La
licence GNU GPL version 2 est incluse dans `COPYING.md`.

Pour reconstruire le moteur et remplacer les fichiers dans `public/`, lancez
depuis la racine du dépôt :

```bash
bash doom-wasm/build.sh
```

Cette commande nécessite Git et Docker ; elle utilise l'image Emscripten
`emscripten/emsdk:3.1.55` et télécharge la révision épinglée ci-dessus.

Le WAD shareware n'est pas redistribué par Git. Placez le fichier fourni par
l'utilisateur dans `wad/DOOM1.WAD` avant de construire l'image ; le Dockerfile
le copie dans le site sous le nom attendu `doom1.wad`. Ce fichier local est
exclu du suivi Git.

Pour reconstruire et lancer le service pendant le développement, depuis la
racine du dépôt :

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build
```

Les empreintes SHA-256 actuelles des fichiers compilés inclus sont :

- `websockets-doom.js` : `84d05aff4b6d6c5a35b1769a6daa1f88d023bec999d723aa32088717db353c5b`
- `websockets-doom.wasm` : `888fc2f6d1ccbdd1fbf3d8d2a4d6f3af5a26b1291411b3f12049e791fe8d3d10`
