import { getSession, setSession } from './session'
import type { Session } from '../types'

// Adresse de chaque microservice.
// Plus tard, un API Gateway (une seule porte d'entrée) remplacera ces 4 adresses.
export const AUTH_URL = 'http://localhost:3001/auth'
export const USER_URL = 'http://localhost:3002/users'
export const ROOM_URL = 'http://localhost:3003/rooms'
export const MESSAGE_URL = 'http://localhost:3004/messages'
export const SOCKET_URL = 'http://localhost:3004'

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

// Envoie UNE requête, avec le token si on est connecté
async function send(url: string, method: Method, body?: unknown) {
  const headers: Record<string, string> = {}
  const session = getSession()
  if (session) headers.Authorization = `Bearer ${session.accessToken}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  try {
    return await fetch(url, { method, headers, body: JSON.stringify(body) })
  } catch {
    // fetch échoue seulement si le serveur ne répond pas du tout (éteint, ou bloqué par CORS)
    throw new Error('Serveur injoignable. Vérifie que Docker est ouvert et que "pnpm dev" tourne.')
  }
}

// NestJS renvoie { message: "..." } ou { message: ["...", "..."] }
async function toError(response: Response) {
  if (response.status === 429) return new Error('Trop d’essais. Réessaie dans une minute.')
  const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null
  const message = body?.message ?? `Erreur ${response.status}`
  return new Error(Array.isArray(message) ? message.join(', ') : message)
}

// 📘 Notion — Refresh : l'accessToken expire après 15 min. On en demande un nouveau en silence,
//    l'utilisateur ne voit rien.
// ⚠️ Un refresh token ne sert qu'UNE fois. Si 3 requêtes échouent en même temps, elles doivent
//    partager le même refresh : on garde donc la promesse en cours dans cette variable.
let refreshing: Promise<void> | null = null

async function refreshSession(refreshToken: string) {
  const response = await send(`${AUTH_URL}/refresh`, 'POST', { refreshToken })
  // Déconnecté pendant l'attente ? Alors on ne reconnecte pas
  if (getSession()?.refreshToken !== refreshToken) return
  if (response.ok) {
    setSession((await response.json()) as Session)
  } else {
    const error = await toError(response)
    // 401 = session vraiment finie → retour à l'écran de connexion
    if (response.status === 401) setSession(null)
    throw error
  }
}

// Aussi utilisée par socket.ts, d'où l'export
export function renewSession() {
  const session = getSession()
  if (!session) return Promise.resolve()
  refreshing ??= refreshSession(session.refreshToken).finally(() => (refreshing = null))
  return refreshing
}

// Fonction utilisée par toute l'app. <T> = type de la réponse attendue
export async function request<T>(url: string, method: Method = 'GET', body?: unknown): Promise<T> {
  const usedToken = getSession()?.accessToken
  let response = await send(url, method, body)

  // Token expiré → on le renouvelle, puis on rejoue la requête une fois
  const session = getSession()
  if (response.status === 401 && session) {
    // Si une autre requête l'a déjà renouvelé, pas besoin de recommencer
    if (session.accessToken === usedToken) await renewSession()
    response = await send(url, method, body)
  }

  if (!response.ok) throw await toError(response)
  return (await response.json()) as T
}
