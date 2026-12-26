import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // ⚠️ Le backend n'autorise que http://localhost:5173 (CORS, variable FRONTEND_URL).
  // strictPort → si le port est pris, Vite s'arrête au lieu d'en choisir un autre qui serait bloqué
  server: { port: 5173, strictPort: true },
})
