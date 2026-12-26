import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PAGE_SIZE, getMessageStatus, getMessages, markAsRead } from '../api'
import { errorText, formatDay, personName, roomName } from '../utils/display'
import type { Message, People, Room } from '../types'
import { MembersModal } from './MembersModal'
import { MessageBubble } from './MessageBubble'
import { MessageForm } from './MessageForm'

interface Props {
  room: Room
  people: People
  myId: string
  onRoomChanged: () => Promise<void>
  onBack: () => void
}

// Le dernier message de chaque AUTRE personne : c'est lui qu'on marque "lu".
// Marquer les 50 messages ferait 50 requêtes à chaque ouverture
function lastFromOthers(newestFirst: Message[], myId: string) {
  const senders = new Set([myId])
  return newestFirst.filter((message) => {
    if (senders.has(message.sender_id)) return false
    senders.add(message.sender_id)
    return true
  })
}

// Les messages d'une room → message-service
export function Conversation({ room, people, myId, onRoomChanged, onBack }: Props) {
  const [messages, setMessages] = useState<Message[] | null>(null) // Du plus ancien au plus récent
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [version, setVersion] = useState(0) // +1 = "recharge les messages"
  const [seen, setSeen] = useState<{ messageId: string; readers: string[] } | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [showMembers, setShowMembers] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState('')

  // ─── Charger la 1re page, à l'ouverture et quand on clique sur Actualiser ───
  // ⏭️ Avec le temps réel, les nouveaux messages arriveront ici tout seuls
  useEffect(() => {
    let ignore = false // Devient true si on quitte la room avant la réponse

    async function load() {
      try {
        const newestFirst = await getMessages(room.id, 1)
        if (ignore) return
        setMessages(newestFirst.toReversed())
        setPage(1)
        setHasMore(newestFirst.length === PAGE_SIZE)
        setError('')

        // "Lu" : je marque les messages des autres, et je regarde qui a lu mon dernier message
        const mine = newestFirst.find((message) => message.sender_id === myId)
        const [statuses] = await Promise.all([
          mine ? getMessageStatus(mine.id) : [],
          ...lastFromOthers(newestFirst, myId).map((message) => markAsRead(message.id)),
        ])
        if (ignore || !mine) return
        const readers = statuses.filter((s) => s.status === 'read').map((s) => s.user_id)
        setSeen({ messageId: mine.id, readers })
      } catch (error) {
        if (!ignore) setError(errorText(error))
      }
    }

    void load()
    return () => {
      ignore = true
    }
  }, [room.id, myId, version])

  // ─── Messages plus anciens (pagination) ─────────────────────
  async function loadOlder() {
    setLoadingOlder(true)
    try {
      const older = await getMessages(room.id, page + 1)
      setMessages((current) => {
        // Un message arrivé entre-temps décale les pages : on enlève ceux qu'on a déjà
        const known = new Set(current?.map((message) => message.id))
        return [...older.toReversed().filter((message) => !known.has(message.id)), ...(current ?? [])]
      })
      setPage(page + 1)
      setHasMore(older.length === PAGE_SIZE)
      setError('')
    } catch (error) {
      setError(errorText(error))
    }
    setLoadingOlder(false)
  }

  // ─── Défilement : en bas pour un nouveau message, immobile pour les anciens ───
  const listRef = useRef<HTMLDivElement>(null)
  const fromBottom = useRef(0) // Distance entre la vue et le bas de la liste
  const newestId = useRef<string | undefined>(undefined)

  // useLayoutEffect → comme useEffect, mais AVANT que l'écran soit dessiné : pas de saut visible
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || !messages) return
    const newest = messages.at(-1)?.id
    if (newest !== newestId.current) fromBottom.current = 0
    newestId.current = newest
    list.scrollTop = list.scrollHeight - fromBottom.current - list.clientHeight
  }, [messages])

  const lastMine = messages?.findLast((message) => message.sender_id === myId)

  function readLabel() {
    const readers = seen && seen.messageId === lastMine?.id ? seen.readers : []
    if (readers.length === 0) return 'Envoyé'
    if (room.type === 'private') return 'Lu'
    return `Lu par ${readers.map((id) => personName(people, id)).join(', ')}`
  }

  return (
    <main className="conversation">
      <header>
        <button type="button" className="quiet back" onClick={onBack}>
          Retour
        </button>
        <h2>{roomName(room, people, myId)}</h2>
        <button type="button" className="quiet" onClick={() => setVersion(version + 1)}>
          Actualiser
        </button>
        <button type="button" className="quiet" onClick={() => setShowMembers(true)}>
          Membres
        </button>
      </header>

      <div
        className="messages"
        ref={listRef}
        tabIndex={0}
        aria-label="Messages"
        onScroll={(event) => {
          const list = event.currentTarget
          fromBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight
        }}
      >
        {!messages && !error && <p className="hint">Chargement…</p>}
        {messages?.length === 0 && <p className="hint">Aucun message. Écris le premier !</p>}
        {hasMore && (
          <button type="button" className="quiet older" disabled={loadingOlder} onClick={() => void loadOlder()}>
            Messages plus anciens
          </button>
        )}
        {messages?.map((message, index) => {
          const day = formatDay(message.created_at)
          const previous = messages[index - 1]
          const newDay = !previous || formatDay(previous.created_at) !== day
          return (
            <div key={message.id}>
              {newDay && <p className="day">{day}</p>}
              <MessageBubble
                message={message}
                mine={message.sender_id === myId}
                author={personName(people, message.sender_id)}
                showAuthor={room.type === 'group' && message.sender_id !== myId}
                original={messages.find((other) => other.id === message.reply_to_id)}
                people={people}
                status={message.id === lastMine?.id ? readLabel() : undefined}
                onReply={() => setReplyTo(message)}
              />
            </div>
          )
        })}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <MessageForm
        roomId={room.id}
        replyTo={replyTo}
        replyAuthor={replyTo ? personName(people, replyTo.sender_id) : ''}
        onCancelReply={() => setReplyTo(null)}
        onSent={(message) => {
          setReplyTo(null)
          setMessages((current) => [...(current ?? []).filter((other) => other.id !== message.id), message])
        }}
      />

      {showMembers && (
        <MembersModal
          room={room}
          people={people}
          myId={myId}
          onClose={() => setShowMembers(false)}
          onRoomChanged={onRoomChanged}
        />
      )}
    </main>
  )
}
