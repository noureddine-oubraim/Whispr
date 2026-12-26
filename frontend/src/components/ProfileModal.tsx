import { useEffect, useState, type SubmitEvent } from 'react'
import { getMe, updateMe } from '../api'
import { errorText } from '../utils/display'
import { Modal } from './Modal'

interface Props {
  onClose: () => void
  onSaved: () => Promise<void>
}

// Voir et modifier mon profil → user-service
export function ProfileModal({ onClose, onSaved }: Props) {
  const [form, setForm] = useState<{ username: string; displayName: string; bio: string } | null>(null)
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getMe()
      .then((me) => {
        setForm({ username: me.username, displayName: me.display_name ?? '', bio: me.bio ?? '' })
        setEmail(me.email)
      })
      .catch((error: unknown) => setError(errorText(error)))
  }, [])

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault()
    if (!form) return
    setBusy(true)
    setError('')
    try {
      await updateMe({
        username: form.username,
        // Champ vidé → null, ce qui efface la valeur dans la base
        display_name: form.displayName.trim() || null,
        bio: form.bio.trim() || null,
      })
      await onSaved()
      onClose()
    } catch (error) {
      setError(errorText(error))
      setBusy(false)
    }
  }

  return (
    <Modal title="Mon profil" onClose={onClose}>
      {!form && !error && <p className="hint">Chargement…</p>}
      {form && (
        <form onSubmit={handleSubmit}>
          <p className="hint">{email}</p>
          {/* {...form, x: y} = copie de form, avec seulement x de changé */}
          <label>
            Nom d’utilisateur
            <input
              value={form.username}
              onChange={(event) => setForm({ ...form, username: event.target.value })}
              pattern="[a-zA-Z0-9._]{3,20}"
              title="3 à 20 caractères : lettres, chiffres, point et _"
              required
            />
          </label>
          <label>
            Nom affiché
            <input
              value={form.displayName}
              onChange={(event) => setForm({ ...form, displayName: event.target.value })}
              minLength={2}
              maxLength={50}
            />
          </label>
          <label>
            Bio
            <textarea
              value={form.bio}
              onChange={(event) => setForm({ ...form, bio: event.target.value })}
              maxLength={150}
              rows={3}
            />
          </label>
          <button disabled={busy}>Enregistrer</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  )
}
