# OnlyOffice Document Server

Le service Compose utilise l'image officielle `onlyoffice/documentserver` et
active son contrôle JWT. Le secret doit être le même que celui du service
`documents`, qui signe la configuration d'affichage en lecture seule.

OnlyOffice accède aux documents sur le réseau Docker via `documents:3000`. Le
navigateur charge le serveur à travers le chemin `/onlyoffice` du portfolio ;
les routes du service de documents restent internes.