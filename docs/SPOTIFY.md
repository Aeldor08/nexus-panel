# Tes playlists Spotify dans NEXUS

La carte **Playlists** de l'onglet **Média** lance tes playlists d'un clic, sur le PC (aussi depuis le téléphone).
Deux façons de s'en servir :

| | Sans rien régler (tout compte, gratuit compris) | Compte relié (Spotify Premium) |
|---|---|---|
| Ce qui s'affiche | les raccourcis que tu ajoutes | **toutes** tes playlists, plus tes raccourcis |
| Un clic | ouvre la playlist dans l'appli Spotify du PC | la playlist **démarre** sur le PC |
| Mise en place | aucune | une fois, 5 minutes (ci-dessous) |

## Sans Premium : les raccourcis

1. Dans Spotify : **⋯** à côté de la playlist (ou de l'album, de l'artiste, du titre, du podcast) → **Partager** →
   **Copier le lien**.
2. Dans NEXUS, onglet **Média**, carte **Playlists** : colle le lien, donne un nom si tu veux → **+ Ajouter**.

La pochette et le nom sont récupérés tout seuls. Un clic sur le raccourci l'ouvre dans l'appli Spotify du PC (dans
le navigateur si l'appli n'est pas installée) : il reste à appuyer sur Lecture. **✕** retire le raccourci.

## Avec Premium : relier ton compte

Spotify demande que chaque programme qui lit tes playlists ait sa propre « appli » de développeur. NEXUS n'a pas
de serveur à lui : tu crées donc **ton** appli, dans **ton** compte, une seule fois (gratuit). Depuis 2026, Spotify
réserve ces applis aux comptes **Premium**, et lancer la lecture à distance demande aussi Premium.

### 1. Ouvrir le tableau de bord développeur

1. Va sur <https://developer.spotify.com/dashboard> et connecte-toi avec ton compte Spotify Premium.
2. La première fois : accepte les conditions des développeurs (et confirme ton adresse e-mail si Spotify le demande).

### 2. Créer l'appli

1. **Create app**.
2. **App name** : `NEXUS` ; **App description** : ce que tu veux (ex. `Mes playlists sur mon PC`).
3. **Redirect URIs** : `http://127.0.0.1:8890/callback` → **Add**.
   > Exactement ainsi, avec **:8890** (sans port, le tableau de bord affiche « This redirect URI is not secure »).
   > Si le port 8890 est déjà pris sur ton PC, NEXUS en prend un autre : Spotify l'accepte pour l'adresse
   > `127.0.0.1`. Pas de `localhost` : Spotify le refuse.
4. **Which API/SDKs are you planning to use?** : coche **Web API**, accepte les conditions → **Save**.

### 3. Copier l'identifiant client

Dans ton appli : **Settings** (ou **Basic Information**) → copie le **Client ID** (32 caractères, chiffres et
lettres de a à f). Le **Client secret** ne sert pas : NEXUS utilise la connexion « PKCE », prévue pour les
programmes installés sur un PC.

### 4. Le donner à NEXUS et se connecter

1. Sur le PC où tourne NEXUS (pas depuis le téléphone) : **⚙ Réglages** → **Spotify**.
2. Colle l'identifiant client → **Enregistrer**.
3. **🔗 Se connecter à Spotify** : une page de Spotify s'ouvre dans ton navigateur ; accepte, dans les 5 minutes.
4. La page affiche « NEXUS est relié à Spotify ✔ » : ferme-la. Tes playlists apparaissent dans **Média**.

Le même mode d'emploi, avec les étapes déjà faites cochées, s'ouvre depuis **Média** (« Mode d'emploi ») et depuis
⚙ Réglages → Spotify.

## Ce que NEXUS demande à Spotify

- **Lire tes playlists** (`playlist-read-private`, `playlist-read-collaborative`) : pour la liste de la carte.
- **Voir et piloter la lecture** (`user-read-playback-state`, `user-modify-playback-state`) : pour lancer une
  playlist sur l'appli Spotify du PC.

NEXUS ne modifie jamais tes playlists. L'accès donné par Spotify (jeton de rafraîchissement) est rangé dans le
gestionnaire d'identifiants de Windows, envoyé uniquement à `accounts.spotify.com` et `api.spotify.com`, jamais
écrit dans les journaux. L'identifiant client et les raccourcis sont dans `config.json` (section `spotify`, exclue
de Git).

Pour couper l'accès : ⚙ Réglages → Spotify → **Se déconnecter** (les raccourcis restent). Tu peux aussi le retirer
depuis spotify.com → **Compte** → **Gérer les applis**.

## Problèmes courants

| Message | Solution |
|---|---|
| « This redirect URI is not secure » (tableau de bord) | Ajoute le port : `http://127.0.0.1:8890/callback`. |
| `INVALID_CLIENT: Invalid redirect URI` (page de Spotify) | L'adresse de retour de ton appli doit être exactement `http://127.0.0.1:8890/callback` (étape 2). |
| « User not registered in the Developer Dashboard », « Ce compte n'est pas autorisé dans ton appli Spotify » | Une appli en mode développement ne sert qu'aux comptes inscrits : dans ton appli → **User Management** → ajoute le nom et l'adresse e-mail du compte Spotify (5 comptes au plus). |
| « Lancer une playlist depuis NEXUS demande Spotify Premium » | Spotify réserve ce mode à Premium : NEXUS ouvre alors la playlist dans l'appli, comme un raccourci. |
| « Aucun appareil Spotify trouvé » | Ouvre l'appli Spotify sur ce PC, connectée au même compte, puis réessaie. NEXUS essaie de la lancer lui-même et l'attend une douzaine de secondes. |
| « Reconnecte-toi » | Spotify limite la durée de l'accès (quelques mois) : ⚙ Réglages → Spotify → **Se connecter à Spotify**. |
| « Délai dépassé (5 minutes) » | Relance **Se connecter à Spotify** et accepte dans les 5 minutes. |
