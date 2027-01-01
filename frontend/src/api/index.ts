import { AUTH_URL, MESSAGE_URL, ROOM_URL, USER_URL, request } from './http'
import { getSession, setSession } from './session'
import type { FoundUser, Message, MessageStatus, MyProfile, PublicUser, Room, Session } from '../types'

// Une fonction = une route du backend.
// 📘 Pattern — Facade : les composants appellent login() ou sendMessage() sans connaître
//    les adresses, les tokens ni fetch. Si une route change, on ne modifie que ce fichier.

// ─── auth-service (3001) ──────────────────────────────────────
export function register(username: string, email: string, password: string) {
  return request<{ message: string }>(`${AUTH_URL}/register`, 'POST', { username, email, password })
}

export async function login(identifier: string, password: string) {
  // Un username ne contient jamais de @ : s'il y en a un, c'est un email
  const who = identifier.includes('@') ? { email: identifier } : { username: identifier }
  setSession(await request<Session>(`${AUTH_URL}/login`, 'POST', { ...who, password }))
}

export async function logout() {
  const refreshToken = getSession()?.refreshToken
  try {
    await request(`${AUTH_URL}/logout`, 'POST', { refreshToken })
  } finally {
    setSession(null) // Même si le serveur ne répond pas, on quitte la session ici
  }
}

// ─── user-service (3002) ──────────────────────────────────────
export function getMe() {
  return request<MyProfile>(`${USER_URL}/me`)
}

export function updateMe(changes: { username: string; display_name: string | null; bio: string | null }) {
  return request<MyProfile>(`${USER_URL}/me`, 'PUT', changes)
}

export function searchUsers(text: string) {
  // encodeURIComponent → protège les caractères spéciaux (&, ?, espaces) dans une adresse
  return request<FoundUser[]>(`${USER_URL}/search?q=${encodeURIComponent(text)}`)
}

export function getUser(username: string) {
  return request<PublicUser>(`${USER_URL}/${encodeURIComponent(username)}`)
}

export async function getUsersByIds(ids: string[]) {
  // Le backend accepte 100 ids maximum par requête : on découpe la liste
  const groups: string[][] = []
  for (let i = 0; i < ids.length; i += 100) groups.push(ids.slice(i, i + 100))
  // 📘 Notion — Promise.all : lance toutes les requêtes ensemble et attend la dernière
  const results = await Promise.all(
    groups.map((group) => request<PublicUser[]>(`${USER_URL}/by-ids?ids=${group.join(',')}`)),
  )
  return results.flat()
}

// ─── room-service (3003) ──────────────────────────────────────
export function getRooms() {
  return request<Room[]>(ROOM_URL)
}

export function createPrivateRoom(userId: string) {
  return request<Room>(ROOM_URL, 'POST', { type: 'private', members: [userId] })
}

export function createGroup(name: string, members: string[]) {
  return request<Room>(ROOM_URL, 'POST', { type: 'group', name, members })
}

export function addMember(roomId: string, userId: string) {
  return request<{ message: string }>(`${ROOM_URL}/${roomId}/members`, 'POST', { user_id: userId })
}

// ─── message-service (3004) ───────────────────────────────────
export const PAGE_SIZE = 50 // Même nombre que dans message.service.ts

// Renvoie les plus récents en premier
export function getMessages(roomId: string, page: number) {
  return request<Message[]>(`${MESSAGE_URL}/room/${roomId}?page=${page}`)
}

export function sendMessage(roomId: string, content: string, replyToId?: string) {
  return request<Message>(MESSAGE_URL, 'POST', { room_id: roomId, content, reply_to_id: replyToId })
}

export function editMessage(messageId: string, content: string) {
  return request<Message>(`${MESSAGE_URL}/${messageId}`, 'PUT', { content })
}

export function deleteMessage(messageId: string) {
  return request<Message>(`${MESSAGE_URL}/${messageId}`, 'DELETE')
}

export function markAsRead(messageId: string) {
  return request<MessageStatus>(`${MESSAGE_URL}/${messageId}/read`, 'POST')
}

export function getMessageStatus(messageId: string) {
  return request<MessageStatus[]>(`${MESSAGE_URL}/${messageId}/status`)
}
