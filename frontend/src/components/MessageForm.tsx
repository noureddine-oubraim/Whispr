import { useRef, useState } from 'react'
import { sendMessage } from '../api'
import { socket } from '../api/socket'
import { errorText } from '../utils/display'
import type { Message } from '../types'

interface Props {
  roomId: string
  replyTo: Message | null
  replyAuthor: string
  onCancelReply: () => void
  onSent: (message: Message) => void
}

export function MessageForm({ roomId, replyTo, replyAuthor, onCancelReply, onSent }: Props) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // 📘 Notion — Throttle : au plus 1 signal toutes les 2,5 s, même si on tape 50 lettres.
  //    À ne pas confondre avec le debounce (UserSearch), qui attend qu'on ARRÊTE de taper.
  const lastSignal = useRef(0)

  function signalTyping() {
    if (Date.now() - lastSignal.current < 2500) return
    lastSignal.current = Date.now()
    // volatile → si la ligne est coupée, le signal est jeté : inutile de l'envoyer plus tard
    socket.volatile.emit('typing', roomId)
  }

  async function submit() {
    if (busy || !text.trim()) return
    setBusy(true) // Empêche d'envoyer 2 fois le même message
    setError('')
    try {
      const message = await sendMessage(roomId, text.trim(), replyTo?.id)
      // On vide le champ seulement si l'envoi a réussi, et si on n'a rien retapé entre-temps
      setText((current) => (current === text ? '' : current))
      // Prochain signal possible dans 1 s (et pas 2,5) : le serveur ignore ceux qui sont plus rapprochés
      lastSignal.current = Date.now() - 1500
      onSent(message)
    } catch (error) {
      setError(errorText(error))
    }
    setBusy(false)
  }

  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      {error && <p className="error" role="alert">{error}</p>}
      {replyTo && (
        <p className="replying">
          <span>
            Réponse à <b>{replyAuthor}</b> : {replyTo.content}
          </span>
          <button type="button" className="quiet" onClick={onCancelReply}>
            Annuler
          </button>
        </p>
      )}
      <textarea
        aria-label="Message"
        placeholder="Écris un message"
        rows={1}
        maxLength={4000}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          if (event.target.value.trim()) signalTyping()
        }}
        onKeyDown={(event) => {
          // Entrée = envoyer, Maj + Entrée = nouvelle ligne
          // isComposing → Entrée sert parfois à valider un mot (clavier japonais, chinois…)
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            void submit()
          }
        }}
      />
      <button disabled={busy || !text.trim()}>Envoyer</button>
    </form>
  )
}
