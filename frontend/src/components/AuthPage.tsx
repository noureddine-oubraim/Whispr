import { useState, type SubmitEvent } from 'react'
import { login, register } from '../api'
import { errorText } from '../utils/display'

// Écran de connexion et d'inscription → auth-service
export function AuthPage() {
  // 📘 Notion — State : la mémoire du composant. [valeur, fonction pour la changer].
  //    Quand on appelle setX(...), React réaffiche le composant avec la nouvelle valeur.
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isLogin = mode === 'login'

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault() // Sans ça, le navigateur recharge la page à l'envoi du formulaire
    setBusy(true)
    setError('')
    try {
      if (!isLogin) {
        await register(username, email, password)
        setMode('login') // Si la connexion juste après échoue, on ne réinscrit pas
      }
      await login(username, password)
      // Pas besoin de changer d'écran ici : la session change, donc App affiche le chat
    } catch (error) {
      setError(errorText(error))
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      <div className="auth-intro">
        <h1>Whispr</h1>
        <p>Discute avec tes amis, en privé ou en groupe.</p>
      </div>

      <form onSubmit={handleSubmit}>
        <h2>{isLogin ? 'Connexion' : 'Créer un compte'}</h2>

        <label>
          {isLogin ? 'Nom d’utilisateur ou email' : 'Nom d’utilisateur'}
          {/* 📘 Notion — Champ contrôlé : le state décide du texte affiché, et chaque frappe
              met le state à jour. On a donc toujours la valeur sous la main. */}
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value.trim())}
            autoComplete="username"
            required
            // Même règle que RegisterDto. Le navigateur prévient vite, mais le backend revérifie :
            // 🔒 un contrôle côté frontend n'est jamais une protection
            pattern={isLogin ? undefined : '[a-zA-Z0-9._]{3,20}'}
            title={isLogin ? undefined : '3 à 20 caractères : lettres, chiffres, point et _'}
          />
        </label>

        {!isLogin && (
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>
        )}

        <label>
          Mot de passe
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            minLength={6}
            required
          />
        </label>

        {error && <p className="error" role="alert">{error}</p>}

        <button disabled={busy}>{isLogin ? 'Se connecter' : 'Créer mon compte'}</button>
        <button
          type="button"
          className="quiet"
          onClick={() => {
            setMode(isLogin ? 'register' : 'login')
            setError('')
          }}
        >
          {isLogin ? 'Pas encore de compte ? Inscris-toi' : 'Déjà un compte ? Connecte-toi'}
        </button>
      </form>
    </main>
  )
}
