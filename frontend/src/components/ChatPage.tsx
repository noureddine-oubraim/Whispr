import { useCallback, useEffect, useState } from 'react'
import { getRooms, getUsersByIds, logout } from '../api'
import { socket } from '../api/socket'
import { errorText, personName, roomName } from '../utils/display'
import type { Message, People, Room } from '../types'
import { Avatar } from './Avatar'
import { Conversation } from './Conversation'
import { NewRoomModal } from './NewRoomModal'
import { ProfileModal } from './ProfileModal'

// Charge mes rooms (room-service), puis le nom des membres (user-service).
// 📘 Notion — Microservices : room-service ne connaît que des ids. C'est donc le frontend qui
//    assemble les réponses des 2 services.
async function fetchChat(myId: string) {
  const rooms = await getRooms()
  // Set → enlève les doublons (Alice est dans plusieurs rooms). myId → pour avoir aussi mon nom
  const ids = new Set([myId, ...rooms.flatMap((room) => room.members.map((m) => m.user_id))])
  const users = await getUsersByIds([...ids])
  const people: People = Object.fromEntries(users.map((user) => [user.id, user]))
  rooms.sort((a, b) => b.created_at.localeCompare(a.created_at)) // Plus récentes en premier
  return { rooms, people }
}

export function ChatPage({ myId }: { myId: string }) {
  const [rooms, setRooms] = useState<Room[] | null>(null) // null = pas encore chargé
  const [people, setPeople] = useState<People>({})
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [unread, setUnread] = useState<Record<string, number>>({}) // room → messages non lus
  const [modal, setModal] = useState<'new' | 'profile' | null>(null)
  const [error, setError] = useState('')

  // useCallback → garde la MÊME fonction entre 2 affichages, sinon l'effet ci-dessous
  // croirait qu'elle a changé et tournerait en boucle
  const reload = useCallback(async () => {
    try {
      const chat = await fetchChat(myId)
      setRooms(chat.rooms)
      setPeople(chat.people)
      setError('')
    } catch (error) {
      setError(errorText(error))
    }
  }, [myId])

  // 📘 Notion — useEffect : "fais ceci après l'affichage, et à chaque fois que [reload] change".
  //    Ici : une fois, à l'ouverture du chat.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- les set... viennent après l'attente du serveur
    void reload()
  }, [reload])

  // ─── Temps réel ─────────────────────────────────────────────
  // Ouvre la ligne avec le serveur, et la ferme quand on quitte le chat (déconnexion)
  useEffect(() => {
    // À chaque (re)connexion, on recharge : des choses ont pu arriver pendant la coupure
    socket.on('connect', reload)
    // Ajouté à un groupe, ou nouveau membre dans un groupe → room-service nous prévient
    socket.on('room_updated', reload)
    socket.connect()
    return () => {
      socket.off('connect', reload)
      socket.off('room_updated', reload)
      socket.disconnect()
    }
  }, [reload])

  // Un message est arrivé, dans n'importe laquelle de mes rooms
  useEffect(() => {
    function handleMessage(message: Message) {
      // Room ou personne encore inconnue (on vient de m'ajouter) → on recharge la liste
      const known = rooms?.some((room) => room.id === message.room_id) && people[message.sender_id]
      if (!known) void reload()

      if (message.sender_id !== myId && message.room_id !== selectedId) {
        setUnread((current) => ({ ...current, [message.room_id]: (current[message.room_id] ?? 0) + 1 }))
      }
    }
    socket.on('message_created', handleMessage)
    // ⚠️ Toujours se désabonner, sinon chaque message serait traité 2 fois, puis 3...
    return () => {
      socket.off('message_created', handleMessage)
    }
  }, [rooms, people, myId, selectedId, reload])

  function openRoom(roomId: string) {
    setSelectedId(roomId)
    setUnread((current) => ({ ...current, [roomId]: 0 }))
  }

  const selected = rooms?.find((room) => room.id === selectedId)

  return (
    <div className={selected ? 'chat chat-open' : 'chat'}>
      <nav className="sidebar" aria-label="Discussions">
        <header>
          <h1>Whispr</h1>
          <button type="button" onClick={() => setModal('new')}>
            Nouvelle discussion
          </button>
        </header>

        {error && (
          <p className="error" role="alert">
            {error}{' '}
            <button type="button" className="quiet" onClick={() => void reload()}>
              Réessayer
            </button>
          </p>
        )}
        {!rooms && !error && <p className="hint">Chargement…</p>}
        {rooms?.length === 0 && (
          <p className="hint">Aucune discussion. Cherche quelqu’un avec « Nouvelle discussion ».</p>
        )}

        {/* 📘 Notion — map : transforme chaque room en un bouton.
            key → aide React à reconnaître chaque ligne quand la liste change */}
        <ul>
          {rooms?.map((room) => {
            const name = roomName(room, people, myId)
            return (
              <li key={room.id}>
                <button
                  type="button"
                  className="row"
                  aria-current={room.id === selectedId}
                  onClick={() => openRoom(room.id)}
                >
                  <Avatar name={name} />
                  <span>
                    <strong>{name}</strong>
                    <small>{room.type === 'group' ? `Groupe, ${room.members.length} membres` : 'Privé'}</small>
                  </span>
                  {unread[room.id] > 0 && (
                    <span className="badge" aria-label={`${unread[room.id]} non lus`}>
                      {unread[room.id]}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>

        <footer>
          <button type="button" className="row" onClick={() => setModal('profile')}>
            <Avatar name={people[myId] ? personName(people, myId) : '?'} />
            <span>
              <strong>{people[myId] ? personName(people, myId) : 'Mon profil'}</strong>
              <small>Modifier mon profil</small>
            </span>
          </button>
          {/* catch vide : même si le serveur est éteint, logout() ferme la session ici */}
          <button type="button" className="quiet" onClick={() => void logout().catch(() => {})}>
            Déconnexion
          </button>
        </footer>
      </nav>

      {selected ? (
        // key → en changeant de room, React recrée le composant : pas de messages de l'ancienne room
        <Conversation
          key={selected.id}
          room={selected}
          people={people}
          myId={myId}
          onRoomChanged={reload}
          onBack={() => setSelectedId(null)}
        />
      ) : (
        <main className="empty">
          <p>Choisis une discussion pour lire ses messages.</p>
        </main>
      )}

      {/* 📘 Notion — Les données descendent, les événements remontent : ChatPage donne des infos
          au composant (props), et le composant le prévient avec une fonction (onCreated). */}
      {modal === 'new' && (
        <NewRoomModal
          myId={myId}
          onClose={() => setModal(null)}
          onCreated={async (room) => {
            await reload()
            openRoom(room.id)
            setModal(null)
          }}
        />
      )}
      {modal === 'profile' && <ProfileModal onClose={() => setModal(null)} onSaved={reload} />}
    </div>
  )
}
