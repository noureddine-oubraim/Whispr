// Forme des données renvoyées par le backend.
// 📘 Notion — Type : TypeScript vérifie AVANT de lancer l'app qu'on n'utilise pas un champ inexistant.

export interface PublicUser {
  id: string
  username: string
  display_name: string | null
  bio: string | null
  avatar_url: string | null
  created_at: string
}

// "extends" = tout PublicUser, plus l'email (visible seulement par soi-même)
export interface MyProfile extends PublicUser {
  email: string
}

export interface FoundUser {
  id: string
  username: string
  avatar_url: string | null
}

export interface RoomMember {
  id: string
  room_id: string
  user_id: string
  role: 'admin' | 'member'
}

export interface Room {
  id: string
  type: 'private' | 'group'
  name: string | null // null pour un chat privé
  created_at: string
  members: RoomMember[]
}

export interface Message {
  id: string
  room_id: string
  sender_id: string
  content: string | null
  type: 'text' | 'image' | 'file' | 'audio'
  media_url: string | null
  reply_to_id: string | null
  created_at: string
  edited_at: string | null // null = jamais modifié
  deleted_at: string | null // null = pas supprimé
}

export interface MessageStatus {
  message_id: string
  user_id: string
  status: 'delivered' | 'read'
}

// Événement temps réel : "user_id a lu message_id"
export interface ReadEvent {
  message_id: string
  room_id: string
  user_id: string
}

// "user_id est en train d'écrire dans room_id"
export interface TypingEvent {
  room_id: string
  user_id: string
}

export interface Session {
  accessToken: string // Prouve qui on est, valable 15 minutes
  refreshToken: string // Sert à obtenir un nouvel accessToken, valable 7 jours
  user: { id: string; username: string; email: string }
}

// Annuaire "id → utilisateur" : les rooms et messages ne contiennent que des ids
export type People = Record<string, PublicUser>
