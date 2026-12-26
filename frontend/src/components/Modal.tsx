import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode // Ce qu'on met entre <Modal> et </Modal>
}

// Fenêtre par-dessus la page. <dialog> est fourni par le navigateur : il gère Échap et le focus
export function Modal({ title, onClose, children }: Props) {
  // 📘 Notion — useRef : garde un lien direct vers un élément de la page
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault() // C'est React qui ferme, pas le navigateur
        onClose()
      }}
    >
      <header>
        <h2>{title}</h2>
        <button type="button" className="quiet" onClick={onClose}>
          Fermer
        </button>
      </header>
      {children}
    </dialog>
  )
}
