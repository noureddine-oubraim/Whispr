import { useSyncExternalStore } from 'react'
import { getSession, subscribe } from './api/session'
import { AuthPage } from './components/AuthPage'
import { ChatPage } from './components/ChatPage'

// 📘 Notion — Composant : une fonction qui renvoie de l'affichage.
export default function App() {
  // S'abonne à la session (pattern Observer, voir session.ts) : App se réaffiche quand elle change
  const session = useSyncExternalStore(subscribe, getSession)

  // Pas connecté → écran de connexion. Connecté → le chat.
  // key → si on change de compte, React repart d'un écran neuf (aucune donnée de l'ancien compte)
  return session ? <ChatPage key={session.user.id} myId={session.user.id} /> : <AuthPage />
}
