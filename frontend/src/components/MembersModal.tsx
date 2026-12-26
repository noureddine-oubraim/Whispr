import { useState } from 'react'
import { addMember, getUser } from '../api'
import { errorText, personName } from '../utils/display'
import type { FoundUser, People, PublicUser, Room } from '../types'
import { Avatar } from './Avatar'
import { Modal } from './Modal'
import { UserSearch } from './UserSearch'

interface Props {
  room: Room
  people: People
  myId: string
  onClose: () => void
  onRoomChanged: () => Promise<void>
}

// Membres d'une room, leur profil, et ajout d'un membre → room-service + user-service
export function MembersModal({ room, people, myId, onClose, onRoomChanged }: Props) {
  const [profile, setProfile] = useState<PublicUser | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const me = room.members.find((member) => member.user_id === myId)
  // 🔒 Cacher le formulaire est un confort. La vraie protection est dans room-service (erreur 403)
  const canAdd = room.type === 'group' && me?.role === 'admin'

  async function showProfile(username: string) {
    setError('')
    try {
      setProfile(await getUser(username))
    } catch (error) {
      setError(errorText(error))
    }
  }

  async function handleAdd(user: FoundUser) {
    setBusy(true)
    setError('')
    try {
      await addMember(room.id, user.id)
      await onRoomChanged()
    } catch (error) {
      setError(errorText(error))
    }
    setBusy(false)
  }

  return (
    <Modal title="Membres" onClose={onClose}>
      <ul>
        {room.members.map((member) => {
          const name = personName(people, member.user_id)
          const username = people[member.user_id]?.username
          return (
            <li key={member.id}>
              <button
                type="button"
                className="row"
                disabled={!username}
                onClick={() => username && void showProfile(username)}
              >
                <Avatar name={name} />
                <span>
                  <strong>{member.user_id === myId ? `${name} (moi)` : name}</strong>
                  {member.role === 'admin' && <small>Admin</small>}
                </span>
              </button>
              {profile?.id === member.user_id && (
                <p className="bio">
                  @{profile.username}
                  <br />
                  {profile.bio ?? 'Pas encore de bio.'}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      {error && <p className="error" role="alert">{error}</p>}
      {canAdd && (
        <>
          <h3>Ajouter un membre</h3>
          <UserSearch
            hiddenIds={room.members.map((member) => member.user_id)}
            disabled={busy}
            onPick={(user) => void handleAdd(user)}
          />
        </>
      )}
    </Modal>
  )
}
