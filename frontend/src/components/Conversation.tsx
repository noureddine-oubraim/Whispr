import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PAGE_SIZE, getMessageStatus, getMessages, markAsRead } from '../api'
import { socket } from '../api/socket'
import { errorText, formatDay, personName, roomName } from '../utils/display'
import { useConnected, useTyping, useVisible } from '../utils/hooks'
import type { Message, People, ReadEvent, Room } from '../types'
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
function lastFromOthers(messages: Message[], myId: string) {
  const senders = new Set([myId])
  return messages.toReversed().filter((message) => {
    if (senders.has(message.sender_id)) return false
    senders.add(message.sender_id)
    return true
  })
}

// Ajoute un message à la fin, sauf s'il y est déjà : mon propre message arrive 2 fois,
// par la réponse HTTP et par le WebSocket
function addMessage(messages: Message[] | null, message: Message) {
  const list = messages ?? []
  return list.some((other) => other.id === message.id) ? list : [...list, message]
}

// Les messages d'une room → message-service
export function Conversation({ room, people, myId, onRoomChanged, onBack }: Props) {
  const [messages, setMessages] = useState<Message[] | null>(null) // Du plus ancien au plus récent
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(false)
  const [version, setVersion] = useState(0) // +1 = "recharge les messages"
  const [readers, setReaders] = useState<Record<string, string[]>>({}) // message → qui l'a lu
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [showMembers, setShowMembers] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [error, setError] = useState('')
  const connected = useConnected()
  const visible = useVisible()
  const typing = useTyping(room.id)

  // ─── Charger la 1re page, à l'ouverture et après une reconnexion ───
  useEffect(() => {
    let ignore = false // Devient true si on quitte la room avant la réponse

    async function load() {
      try {
        const newestFirst = await getMessages(room.id, 1)
        if (ignore) return
        const page = newestFirst.toReversed()
        const last = page.at(-1)
        // Un message a pu arriver par WebSocket pendant le chargement : on le garde
        setMessages((current) =>
          (current ?? []).filter((m) => !last || m.created_at >= last.created_at).reduce(addMessage, page),
        )
        setPage(1)
        setHasMore(newestFirst.length === PAGE_SIZE)
        setError('')

        // Qui a lu mon dernier message ?
        const mine = newestFirst.find((message) => message.sender_id === myId)
        if (!mine) return
        const statuses = await getMessageStatus(mine.id)
        if (!ignore) statuses.filter((s) => s.status === 'read').forEach(addReader)
      } catch (error) {
        if (!ignore) setError(errorText(error))
      }
    }

    void load()
    return () => {
      ignore = true
    }
  }, [room.id, myId, version])

  function addReader({ message_id, user_id }: { message_id: string; user_id: string }) {
    setReaders((current) => {
      const known = current[message_id] ?? []
      return known.includes(user_id) ? current : { ...current, [message_id]: [...known, user_id] }
    })
  }

  // Message modifié ou supprimé : on remplace l'ancienne version par la nouvelle
  function replaceMessage(updated: Message) {
    // Déjà supprimé → on n'y touche plus, même si une ancienne modification arrive en retard
    setMessages((current) => current?.map((m) => (m.id === updated.id && !m.deleted_at ? updated : m)) ?? null)
    // On était en train d'y répondre, mais il n'existe plus
    if (updated.deleted_at) setReplyTo((current) => (current?.id === updated.id ? null : current))
  }

  // ─── Temps réel : le serveur nous prévient ──────────────────
  // 📘 Pattern — Observer : on s'abonne avec on(), on se désabonne avec off()
  useEffect(() => {
    function handleMessage(message: Message) {
      if (message.room_id === room.id) setMessages((current) => addMessage(current, message))
    }
    function handleUpdate(message: Message) {
      if (message.room_id === room.id) replaceMessage(message)
    }
    function handleRead(read: ReadEvent) {
      if (read.room_id === room.id) addReader(read)
    }
    function handleConnect() {
      setVersion((current) => current + 1)
    }
    socket.on('message_created', handleMessage)
    socket.on('message_updated', handleUpdate)
    socket.on('message_read', handleRead)
    socket.on('connect', handleConnect)
    return () => {
      socket.off('message_created', handleMessage)
      socket.off('message_updated', handleUpdate)
      socket.off('message_read', handleRead)
      socket.off('connect', handleConnect)
    }
  }, [room.id])

  // ─── Marquer "lu" ce qui est vraiment affiché ───────────────
  const marked = useRef(new Set<string>()) // Déjà signalés : évite les requêtes en double
  useEffect(() => {
    if (!visible || !messages) return
    for (const { id } of lastFromOthers(messages, myId)) {
      if (marked.current.has(id)) continue
      marked.current.add(id)
      markAsRead(id).catch(() => marked.current.delete(id)) // Échec → on réessaiera
    }
  }, [messages, visible, myId])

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

  // ─── Défilement ─────────────────────────────────────────────
  // Nouveau message → en bas, sauf si on est en train de relire plus haut.
  // Anciens messages ajoutés au-dessus → la vue ne bouge pas
  const listRef = useRef<HTMLDivElement>(null)
  const fromBottom = useRef(0) // Distance entre la vue et le bas de la liste
  const newestId = useRef<string | undefined>(undefined)

  // useLayoutEffect → comme useEffect, mais AVANT que l'écran soit dessiné : pas de saut visible
  useLayoutEffect(() => {
    const list = listRef.current
    if (!list || !messages) return
    const newest = messages.at(-1)
    if (newest?.id !== newestId.current) {
      const readingAbove = newestId.current && fromBottom.current > 80 && newest?.sender_id !== myId
      newestId.current = newest?.id
      if (readingAbove) {
        fromBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight
        return
      }
      fromBottom.current = 0
    }
    list.scrollTop = list.scrollHeight - fromBottom.current - list.clientHeight
  }, [messages, myId])

  const lastMine = messages?.findLast((message) => message.sender_id === myId)

  function readLabel() {
    const ids = readers[lastMine?.id ?? ''] ?? []
    if (ids.length === 0) return 'Envoyé'
    if (room.type === 'private') return 'Lu'
    return `Lu par ${ids.map((id) => personName(people, id)).join(', ')}`
  }

  return (
    <main className="conversation">
      <header>
        <button type="button" className="quiet back" onClick={onBack}>
          Retour
        </button>
        <h2>{roomName(room, people, myId)}</h2>
        <button type="button" className="quiet" onClick={() => setShowMembers(true)}>
          Membres
        </button>
      </header>
      {!connected && <p className="offline" role="status">Temps réel coupé, reconnexion…</p>}

      <div
        className="messages"
        ref={listRef}
        tabIndex={0}
        role="log"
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
                onUpdated={replaceMessage}
              />
            </div>
          )
        })}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      {/* Toujours présent, même vide : la page ne saute pas quand quelqu'un écrit */}
      <p className="typing" aria-live="polite">
        {typing.length > 0 &&
          `${typing.map((id) => personName(people, id)).join(', ')} ${typing.length > 1 ? 'écrivent' : 'écrit'}…`}
      </p>

      <MessageForm
        roomId={room.id}
        replyTo={replyTo}
        replyAuthor={replyTo ? personName(people, replyTo.sender_id) : ''}
        onCancelReply={() => setReplyTo(null)}
        onSent={(message) => {
          setReplyTo(null)
          setMessages((current) => addMessage(current, message))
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
