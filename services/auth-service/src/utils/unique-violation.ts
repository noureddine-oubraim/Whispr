import { QueryFailedError } from 'typeorm';

// true si PostgreSQL a refusé un doublon (contrainte UNIQUE). Son code d'erreur est 23505.
//
// 📘 Notion — Pourquoi la base ? Vérifier dans le code puis écrire laisse un petit délai où une
//    autre requête peut passer. La contrainte UNIQUE, elle, ne laisse jamais passer un doublon.
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const { code } = error.driverError as { code?: string };
  return code === '23505';
}
