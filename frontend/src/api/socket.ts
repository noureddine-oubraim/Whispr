import { io, type Socket } from 'socket.io-client'
import type { Message, ReadEvent } from '../types'
import { SOCKET_URL, renewSession } from './http'
import { getSession } from './session'

// Événements reçus. Mêmes noms que ServerEvents dans message.gateway.ts
interface ServerEvents {
  message_created: (message: Message) => void
  message_read: (read: ReadEvent) => void
}

// 📘 Notion — WebSocket : une ligne qui reste ouverte avec le serveur, comme un appel téléphonique.
//    Socket.io s'occupe des détails : si le Wi-Fi coupe, il se reconnecte tout seul.
// Une seule ligne pour toute l'app. autoConnect: false → ChatPage l'ouvre quand on est connecté
export const socket: Socket<ServerEvents, Record<string, never>> = io(SOCKET_URL, {
  autoConnect: false,
  transports: ['websocket'],
  // Fonction (et pas une valeur) → relit le token à CHAQUE connexion, donc toujours le plus récent
  auth: (send) => send({ token: getSession()?.accessToken }),
})

// Token refusé → on le renouvelle, puis on réessaie.
// Pour les autres erreurs (serveur éteint, Wi-Fi coupé), Socket.io réessaie déjà tout seul
socket.on('connect_error', (error) => {
  if (error.message !== 'unauthorized') return
  renewSession()
    .catch(() => {}) // Si la session est finie, renewSession() ramène à l'écran de connexion
    .finally(() => {
      // Petite pause : évite d'appeler le serveur en boucle si ça échoue encore
      setTimeout(() => {
        if (getSession()) socket.connect()
      }, 1000)
    })
})

// Le serveur coupe la ligne quand le token expire (15 min). Dans ce cas précis,
// Socket.io ne se reconnecte pas tout seul : c'est à nous de rappeler
socket.on('disconnect', (reason) => {
  if (reason === 'io server disconnect' && getSession()) socket.connect()
})
