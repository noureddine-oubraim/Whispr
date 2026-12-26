// 🔒 Vrai seulement si l'adresse pointe vers NOTRE stockage de fichiers.
//    Sinon Eve pourrait envoyer l'adresse de son propre serveur : dès que Bob ouvre le chat,
//    son navigateur charge l'image et Eve récupère son adresse IP.
//
// 📘 Notion — Liste blanche : on décrit ce qui est AUTORISÉ et on refuse tout le reste
//    (plus sûr que d'essayer de lister tout ce qui est dangereux).
export function isOwnMediaUrl(mediaUrl: string, baseUrl: string): boolean {
  if (!URL.canParse(mediaUrl)) return false;

  // Le "/" final est important : sans lui, "http://localhost:9000.pirate.com" passerait
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  // ⚠️ new URL() résout les "../" : si le résultat est différent, l'adresse était piégée
  if (new URL(mediaUrl).href !== mediaUrl || !mediaUrl.startsWith(base)) return false;

  // Après la base : un simple chemin de fichier (pas de "?", "#", "%2F"...)
  return /^[\w-][\w./-]*$/.test(mediaUrl.slice(base.length));
}
