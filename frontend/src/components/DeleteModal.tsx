import { useState } from 'react'
import { deleteMessage } from '../api'
import { errorText } from '../utils/display'
import type { Message } from '../types'
import { Modal } from './Modal'

interface Props {
  message: Message
  onClose: () => void
  onUpdated: (message: Message) => void
}

// Demande confirmation, car c'est définitif → DELETE /messages/:id
export function DeleteModal({ message, onClose, onUpdated }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    setBusy(true)
    setError('')
    try {
      onUpdated(await deleteMessage(message.id))
      onClose()
    } catch (error) {
      setError(errorText(error))
      setBusy(false)
    }
  }

  return (
    <Modal title="Supprimer ce message ?" onClose={onClose}>
      <p>Il sera effacé pour tout le monde. C’est définitif.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="danger" disabled={busy} onClick={() => void handleDelete()}>
        Supprimer
      </button>
    </Modal>
  )
}
