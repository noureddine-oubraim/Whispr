import type { People, Room } from '../types'

// Petites fonctions d'affichage, sans React

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Une erreur est survenue'
}

export function personName(people: People, userId: string) {
  const person = people[userId]
  return person ? person.display_name || person.username : 'Utilisateur inconnu'
}

// Un chat privé n'a pas de nom : on affiche celui de l'autre personne
export function roomName(room: Room, people: People, myId: string) {
  if (room.type === 'group') return room.name ?? 'Groupe'
  const other = room.members.find((member) => member.user_id !== myId)
  return other ? personName(people, other.user_id) : 'Discussion'
}

export function formatTime(date: string) {
  return new Date(date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function formatDay(date: string) {
  const day = new Date(date)
  if (day.toDateString() === new Date().toDateString()) return 'Aujourd’hui'
  return day.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}
