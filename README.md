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

Le WAD et les documents sont montés en lecture seule. Par défaut, Compose
utilise `doom-wasm/wad/DOOM1.WAD` et `public/documents/` ; configurez
`DOOM_WAD_PATH` et `DOCUMENTS_PATH` pour choisir d'autres chemins locaux.
Le WAD doit exister avant le démarrage : Compose ne crée pas de fichier ou de
répertoire de remplacement s'il manque.

Dans WebStorm, sélectionnez la configuration partagée **Portfolio Dev** dans
le menu d’exécution, puis cliquez sur Run. Elle lance les deux fichiers Compose
avec `--build`. Le plugin Docker doit être activé et une connexion Docker nommée
`Docker` configurée dans Settings → Build, Execution, Deployment → Docker.
Ouvrez ensuite `http://localhost:5173`.

OnlyOffice et le service de documents démarrent avec cette même configuration
de développement. Le premier lancement télécharge l’image OnlyOffice Document
Server locale et peut prendre un moment ; la configuration de production
n’inclut pas ce service et utilise l’instance NAS configurée.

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

Cette configuration requiert `ONLYOFFICE_JWT_SECRET` et utilise l’instance
OnlyOffice distante. Elle construit localement les images ; pour TrueNAS,
utilisez plutôt `compose.truenas.yaml`.

## Images de production et TrueNAS

Une release GitHub publiée exécute les tests, construit les images
`portfolio`, `documents` et `doom-wasm`, puis les publie sur GHCR. Les tags
versionnés correspondent au tag de release sans le préfixe `v` (par exemple
`v2.1.0` devient `2.1.0`) et le tag `stable` n’est déplacé qu’après la
publication des trois images. Les builds visent `linux/amd64` et `linux/arm64`.
Une release seule ne met pas à jour l’application TrueNAS.

Dans TrueNAS SCALE 25.10, ouvrez **Apps → Discover Apps → Custom App → Install
via YAML** et collez le contenu de `compose.truenas.yaml`. L’éditeur YAML ne
fournit pas les variables d’interpolation d’un fichier `.env` ; les images,
tags, chemins et port sont donc écrits directement dans le fichier.

Avant de sauvegarder, remplacez `ONLYOFFICE_JWT_SECRET: ""` dans le YAML par le
secret déjà configuré sur l’instance OnlyOffice. Ne copiez pas le secret dans
ce dépôt. Pour changer de version ou de dataset, modifiez directement les trois
tags d’image, les sources de volumes et le port dans l’éditeur TrueNAS.

Créez d’abord le dataset `HDDs/Applications/win7folio` et ses dossiers ; placez
les données sans les ajouter au dépôt :

- WAD : `/mnt/HDDs/Applications/win7folio/wad/DOOM1.WAD`.
- Documents publics et CV : `/mnt/HDDs/Applications/win7folio/documents/`.
- Le dossier documents est lisible par l’UID/GID `568:568` utilisé par le
  service ; le WAD doit être lisible par Nginx (mode `0444` convient).
- Port hôte du portfolio : `8081`, à vérifier avant le déploiement.

Les deux montages sont en lecture seule et utilisent `create_host_path: false` :
un chemin manquant fait échouer le démarrage au lieu de créer un fichier WAD ou
un dossier vide. Le service documents n’est pas publié sur un port hôte.

Les packages GHCR sont privés par défaut. Rendez les trois packages publics
pour les pulls anonymes, ou ajoutez dans TrueNAS des identifiants GHCR autorisés
en lecture (`read:packages`) avant de créer l’application. Le YAML utilise le
tag mutable `stable` et `pull_policy: always` ; pour épingler une version,
remplacez `stable` par le même tag de release, par exemple `2.1.0`, dans les
trois images.

Les trois images ne sont pas publiées atomiquement : un échec au milieu peut
laisser certains tags de release publiés, mais `stable` ne bouge qu’après le
succès des trois. N’installez pas une release incomplète ; les versions
successives doivent rester compatibles. Pour revenir en arrière, remplacez les
trois tags d’image par le tag immuable de la release précédente.
Le workflow refuse d’écraser un tag de release déjà présent ; en cas de
publication partielle, publiez un nouveau numéro de version plutôt que de
réutiliser les tags incomplets.

### Détection des mises à jour TrueNAS

TrueNAS 25.10 expose `image_updates_available` dans l’API `app.query` et
`truenas-auto-update` sélectionne les apps signalées par `upgrade_available`,
puis appelle `app.upgrade`. Son code actuel indique que les apps Compose
personnalisées sont signalées quand une nouvelle image est disponible ; cela
rend le suivi du tag `stable` compatible en principe, mais ne prouve pas que le
NAS détecte effectivement chaque changement de digest GHCR. Une release GitHub
ne déclenche pas elle-même cette vérification.

Après la première release, vérifiez l’état d’update de l’app dans TrueNAS et
les logs de `truenas-auto-update` après son passage planifié. Si `stable` ne
produit pas de signal d’update, ouvrez uniquement l’application Win7Folio dans
TrueNAS, remplacez les trois tags `stable` par le même tag immuable de release
et sauvegardez le YAML ; TrueNAS redéploie alors cette configuration sans
intervention SSH. Pour revenir en arrière, remettez les trois tags précédents.
Ne changez pas les filtres ou le planning de l’updater partagé pour ce test.

Références : [API TrueNAS 25.10 `app.query`](https://api.truenas.com/v25.10.0/api_methods_app.query.html),
[écran des apps Compose personnalisées](https://www.truenas.com/docs/scale/25.10/scaleuireference/apps/installcustomappscreens)
et [code de `truenas-auto-update`](https://github.com/marvinvr/truenas-auto-update/blob/main/app/main.py).

## DNS, NPMplus et HTTPS

Les changements suivants sont à faire manuellement dans le DNS et NPMplus ; ils
ne modifient pas les autres proxy hosts ni les règles réseau globales :

1. Pointer `jeremy-saudemont.fr` et `www.jeremy-saudemont.fr` vers l’adresse
   publique déjà utilisée par NPMplus. Conserver l’enregistrement existant de
   `onlyoffice.jeremy-saudemont.fr`.
2. Dans NPMplus, créer le proxy host `www.jeremy-saudemont.fr` vers
   `http://192.168.1.40:8081`. Vérifier que le port `8081` est libre avant le
   déploiement. Le proxy OnlyOffice existant doit conserver son backend et
   accepter les WebSockets.
3. Utiliser un certificat couvrant explicitement `jeremy-saudemont.fr`,
   `www.jeremy-saudemont.fr` et `onlyoffice.jeremy-saudemont.fr`. Un certificat
   `*.jeremy-saudemont.fr` seul ne couvre pas le domaine nu. Activer HTTPS et
   forcer SSL sur le host `www`.
4. Ajouter un host de redirection permanent de `jeremy-saudemont.fr` vers
   `https://www.jeremy-saudemont.fr`, en conservant le chemin et la query string
   et en utilisant un certificat valide pour le nom source.
5. Sur le seul proxy host OnlyOffice, ajouter explicitement
   `https://www.jeremy-saudemont.fr` à `frame-ancestors`. Lire d’abord la CSP
   actuelle, conserver ses autres directives et tous les domaines requis par
   les intégrations existantes. Si NPMplus remplace l’en-tête CSP du serveur,
   réémettre la politique complète mise à jour plutôt qu’ajouter un second
   en-tête : plusieurs CSP sont appliquées simultanément. Vérifier également
   `X-Frame-Options` et retirer uniquement sur ce proxy host toute valeur
   contradictoire telle que `DENY` ou `SAMEORIGIN`.

Avant la bascule, contrôler l’architecture du NAS (`linux/amd64` ou
`linux/arm64`), la disponibilité du port `8081`, l’accès en lecture de l’UID
`568:568` au dataset et la visibilité ou l’authentification GHCR. Après
déploiement, vérifier la redirection HTTP→HTTPS, l’ouverture du portfolio, le
lancement de Doom, l’index et la lecture du CV, puis la récupération réelle
d’une URL de téléchargement signée par OnlyOffice. Ces vérifications en
production restent à effectuer depuis TrueNAS/NPMplus.

## DOOM Shareware

Le raccourci **DOOM** de `C:/Program Files` lance le portage WebAssembly du
projet [cloudflare/doom-wasm](https://github.com/cloudflare/doom-wasm) en mode
solo, sans serveur multijoueur. En développement, l’iframe utilise `/doom/` ;
Vite et Nginx en production proxifient ce chemin vers le conteneur Doom, sans
URL Docker ou localhost codée dans le client.

Le conteneur embarque uniquement les fichiers compilés dans
`doom-wasm/public/`. Le WAD shareware est monté à l'exécution, sous le nom
`doom1.wad` attendu par le portage ; il reste hors de l’image et de Git. Pour
un nouveau clone, placez votre copie de `DOOM1.WAD` dans ce dossier avant de
démarrer Compose, ou définissez `DOOM_WAD_PATH` :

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

Déposez les documents dans `public/documents/` (sous-dossiers possibles) ou
dans le chemin configuré par `DOCUMENTS_PATH`. Ils apparaissent dans le dossier
« Documents » du bureau Windows. Un double-clic ouvre une fenêtre OnlyOffice
en lecture seule, comme les applications `.webapp`. Les noms contenant des
espaces et des accents sont pris en charge. L’index est lu depuis le volume à
chaque chargement du site ; après un ajout, un déplacement ou une suppression,
rechargez la page pour actualiser la liste.

Les formats associés sont DOC/DOCX/DOCM/DOT/DOTX, ODT/OTT/RTF,
PPT/PPTX/PPS/PPSX/POT/POTX/ODP/OTP, XLS/XLSX/ODS/OTS/CSV et PDF.
Leur disponibilité effective dépend des formats pris en charge par la version
d'OnlyOffice installée. Les fichiers ne sont pas inclus dans les images et le
volume est accessible en lecture seule au serveur.

Le raccourci CV utilise `CV.webapp` et pointe actuellement vers
`/user-documents/CV V2.docx`. Placez `CV V2.docx` à la racine du dossier
documents monté ; cette URL historique est conservée et sert le fichier depuis
le même volume que les autres documents.

Le fichier DOCX est personnel et exclu du suivi Git. Après un clone, déposez-le
dans le dossier documents local ou configuré pour activer le raccourci CV.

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
montage de documents est en lecture seule. L’index et les documents sont
accessibles aux visiteurs du portfolio.

En développement, `ONLYOFFICE_PUBLIC_URL` vaut `/onlyoffice` et Vite proxifie
les requêtes HTTP et WebSocket vers le service local. En production, configurez
`ONLYOFFICE_PUBLIC_URL` avec l’URL HTTPS de l’instance NAS et
`DOCUMENTS_DOWNLOAD_URL` avec le préfixe public HTTPS
`https://www.jeremy-saudemont.fr/api/documents/files` ; OnlyOffice récupère
alors les octets à l’aide d’une URL signée temporaire. Nginx n’expose que
l’index public, la page d’ouverture et la route de téléchargement signée, pas
le service entier.

La configuration `compose.prod.yaml` exige `ONLYOFFICE_JWT_SECRET`, partagé
avec l’instance OnlyOffice existante ; choisissez une valeur aléatoire forte et
ne la versionnez pas. Les valeurs de développement par défaut ne sont jamais
acceptées en mode production.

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
