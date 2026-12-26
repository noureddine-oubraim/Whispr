import { useState } from 'react'
import { createGroup, createPrivateRoom } from '../api'
import { errorText } from '../utils/display'
import type { FoundUser, Room } from '../types'
import { Modal } from './Modal'
import { UserSearch } from './UserSearch'

interface Props {
  myId: string
  onClose: () => void
  onCreated: (room: Room) => Promise<void>
}

// Créer un chat privé ou un groupe → room-service
export function NewRoomModal({ myId, onClose, onCreated }: Props) {
  const [type, setType] = useState<'private' | 'group'>('private')
  const [name, setName] = useState('')
  const [members, setMembers] = useState<FoundUser[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // Reçoit la fonction à appeler, pour ne pas écrire 2 fois la gestion des erreurs
  async function create(call: () => Promise<Room>) {
    setBusy(true)
    setError('')
    try {
      await onCreated(await call())
    } catch (error) {
      setError(errorText(error))
      setBusy(false)
    }
  }

  function handlePick(user: FoundUser) {
    // Si le chat privé existe déjà, le backend renvoie l'ancien au lieu d'en créer un 2e
    if (type === 'private') void create(() => createPrivateRoom(user.id))
    // [...members, user] = une NOUVELLE liste. Avec members.push(user), React ne verrait rien changer
    else setMembers([...members, user])
  }

  return (
    <Modal title="Nouvelle discussion" onClose={onClose}>
      <div className="choices">
        <label>
          <input type="radio" checked={type === 'private'} onChange={() => setType('private')} /> Privée
        </label>
        <label>
          <input type="radio" checked={type === 'group'} onChange={() => setType('group')} /> Groupe
        </label>
      </div>

      {type === 'group' && (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void create(() => createGroup(name.trim(), members.map((member) => member.id)))
          }}
        >
          <label>
            Nom du groupe
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          {members.length > 0 && (
            <ul className="chips" aria-label="Membres choisis">
              {members.map((member) => (
                <li key={member.id}>
                  <button
                    type="button"
                    className="quiet"
                    aria-label={`Retirer ${member.username}`}
                    onClick={() => setMembers(members.filter((other) => other.id !== member.id))}
                  >
                    {member.username} ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button disabled={busy || name.trim().length < 2}>Créer le groupe</button>
        </form>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      <UserSearch
        hiddenIds={[myId, ...(type === 'group' ? members.map((member) => member.id) : [])]}
        disabled={busy}
        onPick={handlePick}
      />
    </Modal>
  )
}
