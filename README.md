# KinSecours – Espace autorités (Mac et Windows)

Application de bureau du centre de contrôle KinSecours. Elle ouvre la console
https://kinsecours-admin.vercel.app dans sa propre fenêtre, avec la sirène et les
notifications du système. La console étant en ligne, l'application est toujours à jour.

## Télécharger

Onglet **Releases** de ce dépôt :

- **Mac** : `KinSecours-Autorites-mac.dmg`
- **Windows** : `KinSecours-Autorites-win.exe`

Page de téléchargement : https://kinsecours.vercel.app/telecharger/

## Installer

**Mac** : ouvrez le .dmg, glissez « KinSecours Autorités » dans Applications.
Au premier lancement, macOS dit que l'app ne vient pas d'un développeur identifié :
clic droit sur l'app › Ouvrir › Ouvrir (ou Réglages Système › Confidentialité et sécurité › Ouvrir quand même).

**Windows** : lancez le .exe. Si Windows SmartScreen s'affiche : « Informations complémentaires » › « Exécuter quand même ».

Ces avertissements viennent de l'absence de certificat de signature payant (Apple Developer, certificat Windows).

## Construire une nouvelle version

Changez `version` dans `package.json` puis poussez sur `main` : GitHub Actions construit les deux
installeurs et les publie dans une Release.
