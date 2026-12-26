import { formatTime, personName } from '../utils/display'
import type { Message, People } from '../types'

interface Props {
  message: Message
  mine: boolean
  author: string
  showAuthor: boolean
  original?: Message // Le message auquel celui-ci répond, s'il est chargé
  people: People
  status?: string // "Envoyé" ou "Lu", seulement sous mon dernier message
  onReply: () => void
}

export function MessageBubble({ message, mine, author, showAuthor, original, people, status, onReply }: Props) {
  return (
    <article className={mine ? 'message mine' : 'message'}>
      <div className="bubble">
        {showAuthor && <strong>{author}</strong>}
        {message.reply_to_id && (
          <blockquote>
            {original ? (
              <>
                <b>{personName(people, original.sender_id)}</b>
                <span>{original.content}</span>
              </>
            ) : (
              'Réponse à un message plus ancien'
            )}
          </blockquote>
        )}
        {/* 🔒 React affiche le contenu comme du TEXTE : un message "<script>…" ne s'exécute pas
            (cette attaque s'appelle XSS) */}
        <p>{message.content ?? 'Média (affichage à venir)'}</p>
        <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
      </div>
      <button type="button" className="quiet reply" onClick={onReply} aria-label={`Répondre à ${author}`}>
        Répondre
      </button>
      {status && <small className="status">{status}</small>}
    </article>
  )
}
