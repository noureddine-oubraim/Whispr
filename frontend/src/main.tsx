import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Point de départ : React prend la <div id="root"> de index.html et y affiche <App />
// StrictMode → en développement, exécute les effets 2 fois pour révéler les oublis de nettoyage.
//   C'est pour ça que tu verras des requêtes en double dans l'onglet Network : c'est normal.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
