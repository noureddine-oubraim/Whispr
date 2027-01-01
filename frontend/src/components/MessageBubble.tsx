import { useState } from 'react'
import { formatTime, personName } from '../utils/display'
import type { Message, People } from '../types'
import { DeleteModal } from './DeleteModal'
import { EditForm } from './EditForm'

interface Props {
  message: Message
  mine: boolean
  author: string
  showAuthor: boolean
  original?: Message // Le message auquel celui-ci répond, s'il est chargé
  people: People
  status?: string // "Envoyé" ou "Lu", seulement sous mon dernier message
  onReply: () => void
  onUpdated: (message: Message) => void // Après une modification ou une suppression
}

export function MessageBubble(props: Props) {
  const { message, mine, author, showAuthor, original, people, status, onReply, onUpdated } = props
  const [action, setAction] = useState<'edit' | 'delete' | null>(null)
  const close = () => setAction(null)

  // Supprimé : la ligne existe toujours en base, mais sans son contenu
  if (message.deleted_at) {
    return (
      <article className={mine ? 'message mine' : 'message'}>
        <div className="bubble deleted">
          {showAuthor && <strong>{author}</strong>}
          <p>Message supprimé</p>
          <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
        </div>
        {status && <small className="status">{status}</small>}
      </article>
    )
  }

  return (
    <article className={mine ? 'message mine' : 'message'}>
      <div className="bubble">
        {showAuthor && <strong>{author}</strong>}
        {message.reply_to_id && (
          <blockquote>
            {original ? (
              <>
                <b>{personName(people, original.sender_id)}</b>
                <span>{original.deleted_at ? 'Message supprimé' : original.content}</span>
              </>
            ) : (
              'Réponse à un message plus ancien'
            )}
          </blockquote>
        )}
        {/* 🔒 React affiche le contenu comme du TEXTE : un message "<script>…" ne s'exécute pas
            (cette attaque s'appelle XSS) */}
        {action === 'edit' ? (
          <EditForm message={message} onClose={close} onUpdated={onUpdated} />
        ) : (
          <p>{message.content ?? 'Média (affichage à venir)'}</p>
        )}
        <time dateTime={message.created_at}>
          {message.edited_at && 'modifié, '}
          {formatTime(message.created_at)}
        </time>
      </div>
      {action !== 'edit' && (
        <div className="actions">
          <button type="button" className="quiet" onClick={onReply} aria-label={`Répondre à ${author}`}>
            Répondre
          </button>
          {/* 🔒 Cacher ces boutons est un confort : message-service refuse de toute façon (403) */}
          {mine && (
            <>
              {message.type === 'text' && (
                <button type="button" className="quiet" onClick={() => setAction('edit')}>
                  Modifier
                </button>
              )}
              <button type="button" className="quiet" onClick={() => setAction('delete')}>
                Supprimer
              </button>
            </>
          )}
        </div>
      )}
      {status && <small className="status">{status}</small>}
      {action === 'delete' && <DeleteModal message={message} onClose={close} onUpdated={onUpdated} />}
    </article>
  )
}
