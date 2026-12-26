import { useEffect, useState } from 'react'
import { searchUsers } from '../api'
import { errorText } from '../utils/display'
import type { FoundUser } from '../types'
import { Avatar } from './Avatar'

interface Props {
  hiddenIds: string[] // Personnes à ne pas proposer (moi, ou déjà membres)
  disabled?: boolean
  onPick: (user: FoundUser) => void
}

// Recherche de personnes → user-service. Réutilisé pour créer une room ET ajouter un membre
export function UserSearch({ hiddenIds, disabled, onPick }: Props) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ query: string; users: FoundUser[] } | null>(null)
  const [error, setError] = useState('')
  const query = text.trim()

  useEffect(() => {
    if (!query) return
    let ignore = false

    // 📘 Notion — Debounce : attendre une petite pause dans la frappe avant de chercher.
    //    Taper "alice" fait 1 requête au lieu de 5.
    const timer = setTimeout(() => {
      searchUsers(query)
        .then((users) => {
          if (ignore) return
          setFound({ query, users })
          setError('')
        })
        .catch((error: unknown) => {
          if (!ignore) setError(errorText(error))
        })
    }, 300)

    // Nettoyage, exécuté avant le prochain effet : annule la recherche devenue inutile
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [query])

  const users = query ? found?.users.filter((user) => !hiddenIds.includes(user.id)) : undefined

  return (
    <div className="search">
      <label>
        Chercher par nom d’utilisateur
        <input type="search" value={text} onChange={(event) => setText(event.target.value)} autoFocus />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      {users?.length === 0 && found?.query === query && <p className="hint">Personne à proposer.</p>}
      <ul>
        {users?.map((user) => (
          <li key={user.id}>
            <button type="button" className="row" disabled={disabled} onClick={() => onPick(user)}>
              <Avatar name={user.username} />
              <strong>{user.username}</strong>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
