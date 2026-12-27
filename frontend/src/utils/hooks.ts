import { useEffect, useState, useSyncExternalStore } from 'react'
import { socket } from '../api/socket'
import type { Message, TypingEvent } from '../types'

// 📘 Notion — Hook : fonction "use..." qui donne une capacité à un composant (mémoire, abonnement...).
//    On peut créer les siens pour réutiliser une logique, comme ceux-ci.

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

// Qui est en train d'écrire dans cette room ? (liste d'ids)
export function useTyping(roomId: string) {
  const [typing, setTyping] = useState<string[]>([])

  useEffect(() => {
    const timers = new Map<string, number>()

    function stop(userId: string) {
      clearTimeout(timers.get(userId))
      timers.delete(userId)
      setTyping((current) => current.filter((id) => id !== userId))
    }

    function handleTyping({ room_id, user_id }: TypingEvent) {
      if (room_id !== roomId) return
      // 📘 Notion — Expiration : sans nouveau signal pendant 4 s, on considère qu'il a arrêté.
      //    Plus sûr qu'un signal "j'ai arrêté", qui se perdrait si son Wi-Fi coupe
      clearTimeout(timers.get(user_id))
      timers.set(user_id, window.setTimeout(() => stop(user_id), 4000))
      setTyping((current) => (current.includes(user_id) ? current : [...current, user_id]))
    }

    // Son message est arrivé → il n'écrit plus
    function handleMessage(message: Message) {
      if (message.room_id === roomId) stop(message.sender_id)
    }

    socket.on('typing', handleTyping)
    socket.on('message_created', handleMessage)
    return () => {
      socket.off('typing', handleTyping)
      socket.off('message_created', handleMessage)
      timers.forEach((timer) => clearTimeout(timer))
    }
  }, [roomId])

  return typing
}
