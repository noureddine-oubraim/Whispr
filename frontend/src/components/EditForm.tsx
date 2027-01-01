import { useState } from 'react'
import { editMessage } from '../api'
import { errorText } from '../utils/display'
import type { Message } from '../types'

interface Props {
  message: Message
  onClose: () => void
  onUpdated: (message: Message) => void
}

// Modifier un message, directement dans sa bulle → PUT /messages/:id
export function EditForm({ message, onClose, onUpdated }: Props) {
  const [text, setText] = useState(message.content ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (busy || !text.trim()) return
    setBusy(true)
    setError('')
    try {
      onUpdated(await editMessage(message.id, text.trim()))
      onClose()
    } catch (error) {
      setError(errorText(error))
      setBusy(false)
    }
  }

  return (
    <form
      className="edit"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <textarea
        aria-label="Modifier le message"
        autoFocus
        maxLength={4000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            void submit()
          }
        }}
      />
      {error && <p className="error" role="alert">{error}</p>}
      <div>
        <button type="button" className="quiet" onClick={onClose}>
          Annuler
        </button>
        <button disabled={busy || !text.trim()}>Enregistrer</button>
      </div>
    </form>
  )
}
