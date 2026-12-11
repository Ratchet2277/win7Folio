<div align="center">
  <a href="https://nainemom.github.io/win7" target="_blank">
    <img src="https://raw.githubusercontent.com/nainemom/win7/master/public/favicon.ico" height="150"/>
    <h1><b> Microsoft Windows 7 Preview on Web </b></h1>
  </a>
  <p>Yet another OS preview via web technologies focused on Microsoft Windows 7.<p>
  <hr />
  <img src="https://raw.githubusercontent.com/nainemom/win7/master/screen-record.gif" height="281"/>
</div>

## Setup
```bash
git clone https://github.com/nainemom/win7.git # clone the repo
cd win7 # go to repo directory
npm i # install project dependencies
npm run dev # start the app on your browser + hot reload
```

## Développement avec Docker

Le stack local lance le portfolio Vite sur `http://localhost:5173`. Le service
DOOM WASM reste également accessible directement sur `http://localhost:8080`,
mais le raccourci du bureau passe par le chemin `/doom/` du portfolio :

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build
```

Le projet est monté dans le conteneur du portfolio, donc Vite conserve son
live reload. Le serveur écoute sur le port fixe `5173`.

Dans WebStorm, sélectionnez la configuration partagée **Portfolio Dev** dans
le menu d’exécution, puis cliquez sur Run. Elle lance les deux fichiers Compose
avec `--build`. Le plugin Docker doit être activé et une connexion Docker nommée
`Docker` configurée dans Settings → Build, Execution, Deployment → Docker.
Ouvrez ensuite `http://localhost:5173`.

OnlyOffice et le service de documents démarrent avec cette même configuration.
Le premier lancement télécharge l’image OnlyOffice Document Server et peut
prendre un moment.

En développement, `documents/` et `shared/` sont montés en lecture seule dans
le service `documents`. Node surveille ces sources et redémarre le serveur après
chaque modification ; il n'est pas nécessaire de reconstruire son image. Pour
appliquer ces montages à un conteneur déjà créé, exécutez une fois :

```bash
docker compose -f compose.yaml -f compose.dev.yaml up -d --force-recreate documents
```

Après un redémarrage du service, rouvrez le document OnlyOffice : les URLs
temporaires précédentes ne sont plus valides. Ces montages de développement ne
s'appliquent pas à `compose.prod.yaml` et ne permettent pas au service d'écrire
dans les sources du projet.

## Production

Le build est servi par Nginx sur `http://localhost:8081` :

```bash
docker compose -f compose.yaml -f compose.prod.yaml up --build -d
```

## DOOM Shareware

Le raccourci **DOOM** de `C:/Program Files` lance le portage WebAssembly du
projet [cloudflare/doom-wasm](https://github.com/cloudflare/doom-wasm) en mode
solo, sans serveur multijoueur. En développement, l’iframe utilise `/doom/` ;
Vite et Nginx en production proxifient ce chemin vers le conteneur Doom, sans
URL Docker ou localhost codée dans le client.

Le conteneur embarque les fichiers compilés dans `doom-wasm/public/` et copie
`doom-wasm/wad/DOOM1.WAD` sous le nom `doom1.wad` attendu par le portage. Ce WAD
shareware est fourni localement et exclu de Git. Pour un nouveau clone, placez
votre copie de `DOOM1.WAD` dans ce dossier avant de construire l’image :

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build
```

La partie démarre automatiquement à l’ouverture. Selon les règles d’autoplay
du navigateur, le son peut rester suspendu jusqu’au premier clic ou appui de
touche dans le jeu. Les binaires JavaScript et WebAssembly sont construits
depuis les sources Cloudflare avec le contournement de détection OPL qui évite
le blocage de l'initialisation musicale ; la reconstruction et la licence
GPL-2.0 sont documentées dans `doom-wasm/README.md` et
`doom-wasm/COPYING.md`.

## Documents et CV

Déposez les documents dans `public/documents/` (sous-dossiers possibles). Ils
apparaissent dans le dossier « Documents » du bureau Windows. Un double-clic
ouvre une fenêtre OnlyOffice en lecture seule, comme les applications `.webapp`.
Les noms contenant des espaces et des accents sont pris en charge.

Les formats associés sont DOC/DOCX/DOCM/DOT/DOTX, ODT/OTT/RTF,
PPT/PPTX/PPS/PPSX/POT/POTX/ODP/OTP, XLS/XLSX/ODS/OTS/CSV et PDF.
Leur disponibilité effective dépend des formats pris en charge par la version
d'OnlyOffice installée. Les fichiers publics sont indexés au démarrage et au build ;
en dev, les ajouts et suppressions déclenchent un rechargement du bureau.

Le raccourci CV utilise `CV.webapp` et pointe actuellement vers
`src/C:/User/Document/CV V2.docx`. Ce dossier est également associé à OnlyOffice
et accessible depuis « Documents » dans le menu Démarrer.

Le fichier DOCX est personnel et exclu du suivi Git. Après un clone, déposez-le
localement dans ce dossier pour activer le raccourci CV.

Pour modifier le CV, changez son champ `document` :

```json
{
  "icon": "C:/Windows/system/icons/docx.png",
  "document": "/user-documents/CV V2.docx",
  "width": 900,
  "height": 700
}
```

Le service `documents` fournit les fichiers à OnlyOffice avec des jetons signés
liés au document et valables une heure. L'édition, les commentaires et les
révisions sont désactivés ; le service ne permet que les requêtes GET et les
montages `public/documents` et `src/C:/User/Document` sont en lecture seule.
Les documents de ces deux dossiers sont accessibles aux visiteurs du portfolio.

Le navigateur utilise le chemin `/onlyoffice` du portfolio, y compris pour les
WebSockets ; aucun nom de service Docker n'est requis côté client. Vite gère ce
proxy en dev et Nginx en production. Les services de documents restent internes
au réseau Docker. Pour une installation de production, définissez
`ONLYOFFICE_JWT_SECRET` avec une valeur aléatoire forte avant le démarrage ; la
valeur fournie par défaut convient uniquement au développement local.

Les opérations du bureau sont modifiables côté client dans `C:/User` et `D:` ;
les dossiers système directs de `C:/User` restent réservés. Les modifications
sont conservées dans IndexedDB du navigateur quand cette API est disponible et
ne sont jamais écrites sur le serveur. L'import de fichiers réels depuis le PC
n'est pas encore implémenté.

Pour vérifier la configuration OnlyOffice et le transfert des documents :

```bash
npm run test:documents
npm run test:fs
```

## Contributing
Pull requests are welcome! Checkout the [Issues](https://github.com/nainemom/win7/issues) tab to find `good first issue` labeled issues. Also for manual major changes, please open an issue first to discuss what you would like to change.

Please make sure to run `npm run lint` command before sending your PR!

## License
[Apache License 2.0](https://choosealicense.com/licenses/apache-2.0/)
