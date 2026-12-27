import { useSyncExternalStore } from 'react'
import { socket } from '../api/socket'

// 📘 Notion — Hook : fonction "use..." qui donne une capacité à un composant (mémoire, abonnement...).
//    On peut créer les siens pour réutiliser une logique, comme ces deux-là.

// La ligne temps réel est-elle ouverte ?
function subscribeToSocket(listener: () => void) {
  socket.on('connect', listener)
  socket.on('disconnect', listener)
  return () => {
    socket.off('connect', listener)
    socket.off('disconnect', listener)
  }
}

export function useConnected() {
  return useSyncExternalStore(subscribeToSocket, () => socket.connected)
}

// L'onglet est-il affiché ? Un message arrivé dans un onglet caché n'est pas encore "lu"
function subscribeToVisibility(listener: () => void) {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}

export function useVisible() {
  return useSyncExternalStore(subscribeToVisibility, () => document.visibilityState === 'visible')
}
