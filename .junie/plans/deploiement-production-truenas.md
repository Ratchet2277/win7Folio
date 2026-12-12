---
sessionId: session-261211-140932-6bu8
---

# Objectifs

### Mise en production
- Héberger le portfolio sur `https://www.jeremy-saudemont.fr` et rediriger le domaine sans `www` vers cette adresse.
- Publier des images Docker lors d’une release GitHub, puis utiliser le mécanisme de mise à jour TrueNAS existant si sa compatibilité est confirmée.
- Utiliser l’instance `https://onlyoffice.jeremy-saudemont.fr`, sans en installer une seconde.
- Monter le WAD et les documents publics depuis un dossier du dataset NAS, sans les inclure dans Git ni dans les images. Les documents déposés sont indexés au chargement du site ; un rechargement suffit après modification.
- Conserver les documents en lecture seule côté serveur et les modifications locales dans le navigateur.

# Conception technique

### État actuel
`compose.yaml` construit trois services et une instance OnlyOffice locale. `doom-wasm/Dockerfile` exige le WAD à la construction. `build/plugins/files.mjs` indexe les documents pendant le build, tandis que `documents/server.mjs` utilise une adresse Docker interne et un script OnlyOffice local.

### Adaptations
- Ajouter un Compose TrueNAS autonome utilisant les images GHCR préconstruites, sans `build` ni service OnlyOffice. Conserver la configuration de développement locale. Monter en lecture seule des dossiers dédiés, par exemple `/mnt/HDDs/Applications/win7folio/wad/DOOM1.WAD` et `/mnt/HDDs/Applications/win7folio/documents/` ; valider les permissions et ne pas créer silencieusement un répertoire à la place du WAD manquant.
- Retirer le WAD de l’image Doom et l’injecter au chemin `doom1.wad` attendu, y compris en développement. Servir le CV `CV V2.docx` et les autres documents depuis le dossier NAS, avec les URL existantes du raccourci CV.
- Ajouter au service `documents` un index JSON en lecture seule des formats pris en charge, récursif, sans suivre les liens symboliques hors racine. Charger cet index dans `src/main.js` avant l’overlay IndexedDB, en dédupliquant les chemins existants ; éviter toute écriture de l’overlay si l’index est indisponible pour ne pas enregistrer de suppressions accidentelles. Les nouveaux documents apparaissent au prochain rechargement.
- Rendre configurables l’URL publique d’OnlyOffice et l’URL de téléchargement des documents. En production, exposer uniquement les téléchargements temporaires signés nécessaires à OnlyOffice, via HTTPS sur le domaine du portfolio ; ajuster Nginx, CSP et WebSockets selon les origines réellement utilisées. Partager le secret JWT de l’instance existante sans valeur par défaut en production et vérifier que celle-ci peut joindre les URL de téléchargement et accepte leur destination.
- Un workflow GitHub Actions teste et construit les images sans données personnelles, puis les publie sur GHCR avec un tag immuable de release et un tag `stable` après succès des builds. Prévoir la visibilité ou l’authentification GHCR. Une release seule ne déclenche pas la mise à jour du NAS : vérifier la détection des changements de tags d’une app Compose personnalisée par TrueNAS 25.10 et `truenas-auto-update` ; à défaut, documenter une mise à jour manuelle depuis TrueNAS, sans déploiement SSH implicite. Plusieurs images ne sont pas publiées atomiquement : conserver la compatibilité entre versions successives et documenter le retour aux tags immuables d’une même release.
- Documenter la création manuelle du proxy et de la redirection NPMplus, DNS et certificat couvrant les deux noms. Adapter `frame-ancestors` pour autoriser explicitement l’origine du portfolio sans supprimer les origines nécessaires aux intégrations existantes ; vérifier aussi les éventuels en-têtes `X-Frame-Options` contradictoires.

### Flux
```mermaid
graph LR
  Release --> Actions --> GHCR
  GHCR --> TrueNAS
  Browser --> NPMplus --> Portfolio
  Portfolio --> Documents
  Portfolio --> Doom
  Browser --> OnlyOffice
  OnlyOffice -->|URL signee HTTPS| NPMplus
  Documents --> Dataset
  Doom --> Dataset
```

### Fichiers principaux
`compose.yaml`, `compose.dev.yaml`, nouveau Compose TrueNAS, `Dockerfile`, `doom-wasm/Dockerfile`, `docker/nginx/default.conf`, `documents/server.mjs`, `build/plugins/files.mjs`, `src/main.js`, nouveau workflow `.github/workflows/`, tests associés et README. Les secrets, le WAD et les documents ne seront pas versionnés.

# Vérification

- Tester l’index : sous-dossiers, noms accentués, CV, formats exclus, liens symboliques, doublons et absence du service sans corruption IndexedDB.
- Tester la configuration OnlyOffice distante, la signature JWT, les URL temporaires et l’accès en lecture seule ; vérifier l’ouverture réelle d’un document depuis le navigateur et son téléchargement par l’instance distante.
- Construire les images sans WAD ni CV, valider les configurations Compose dev et TrueNAS, puis tester le WAD monté en lecture seule.
- Sur le NAS, contrôler l’architecture CPU, les permissions du dataset, les ports disponibles et la visibilité GHCR avant déploiement. Vérifier HTTPS et redirection, lancement de Doom, lecture du CV, puis détection et installation d’une nouvelle release par l’updater. Si celle-ci échoue, appliquer et documenter le mode manuel.
- Prévoir un retour arrière par tags de release ; ne pas modifier les autres applications ou les règles réseau globales.

# Delivery Steps

### ✓ Step 1: Externaliser le WAD et les documents
Le WAD et les documents sont chargés en lecture seule depuis des volumes, sans être inclus dans les images.
- Adapter `doom-wasm/Dockerfile` et les Compose locaux pour monter le WAD à l’exécution.
- Ajouter l’index documentaire au service `documents` et le charger avant la persistance dans `src/main.js`.
- Préserver le raccourci CV, dédupliquer l’index et protéger l’overlay si le service est indisponible.
- Ajouter les tests du montage, de l’index et des cas de persistance.

### ✓ Step 2: Connecter l’OnlyOffice existant
Le portfolio ouvre les documents avec l’instance OnlyOffice du NAS, toujours en lecture seule.
- Configurer les origines OnlyOffice et les URL temporaires de téléchargement dans `documents/server.mjs`.
- Adapter le proxy et les politiques CSP tout en conservant le fonctionnement local.
- Tester JWT, téléchargements signés, restrictions d’accès et erreurs de configuration.

### ✓ Step 3: Publier les images de release
Une release GitHub produit des images GHCR versionnées et utilisables sans sources privées.
- Ajouter le workflow de tests, construction et publication avec tags immuables et `stable`.
- Ajouter le Compose TrueNAS utilisant ces images et les volumes du dataset.
- Valider les builds sans WAD ni CV et documenter visibilité GHCR, compatibilité entre images et retour arrière.

### ! Step 4: Configurer et valider la production
Le portfolio est préparé pour TrueNAS et son fonctionnement public peut être vérifié de bout en bout.
- Documenter ou effectuer les opérations autorisées sur les dossiers, les secrets et l’application TrueNAS, après contrôle des ports et permissions.
- Configurer les hôtes NPMplus, la redirection HTTPS et les autorisations d’intégration OnlyOffice sans perturber les services existants.
- Vérifier le site, Doom et les documents, puis tester la détection d’une nouvelle image par `truenas-auto-update` et documenter le repli manuel si nécessaire.