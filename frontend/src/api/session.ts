import type { Session } from '../types'

// Garde la session (tokens + user) et prévient l'app quand elle change.
//
// 📘 Pattern — Observer : "préviens-moi quand ça change". App s'abonne avec subscribe() ;
//    à chaque connexion/déconnexion, on appelle tous les abonnés.
//    Même idée que s'abonner à une chaîne YouTube. On la retrouvera avec les WebSockets.

const KEY = 'whispr-session'

// 📘 Notion — sessionStorage : petite mémoire du navigateur, propre à CHAQUE onglet.
//    Elle survit à F5, et permet d'être Alice dans un onglet et Bob dans un autre.
// ⚠️ Lisible par tout script de la page. En production, un cookie "httpOnly" est plus sûr
//    pour le refresh token (le JavaScript ne peut pas le lire).
function readStorage(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Session | null
  } catch {
    return null // Contenu abîmé → on se reconnecte
  }
}

let current = readStorage()
const listeners = new Set<() => void>()

export function getSession() {
  return current
}

export function setSession(session: Session | null) {
  current = session
  if (session) sessionStorage.setItem(KEY, JSON.stringify(session))
  else sessionStorage.removeItem(KEY)
  listeners.forEach((listener) => listener())
}

// Retourne la fonction pour se désabonner
export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
