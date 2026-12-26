// Lance la migration SQL dans le conteneur postgres : pnpm db:migrate
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('./001-ids-en-uuid.sql', import.meta.url));

// $POSTGRES_USER et $POSTGRES_DB existent déjà DANS le conteneur : aucun secret à écrire ici.
// ON_ERROR_STOP : s'arrête à la première erreur au lieu de continuer.
const psql = 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"';
const { status, error } = spawnSync('docker', ['compose', 'exec', '-T', 'postgres', 'sh', '-c', psql], {
  input: sql, // Le fichier SQL est envoyé à psql
  stdio: ['pipe', 'inherit', 'inherit'],
});

if (error) console.error(error.message);
console.log(status === 0 ? 'Migration réussie' : 'Migration échouée : la base n’a pas été modifiée');
process.exit(status ?? 1);
