import { DataSource } from 'typeorm';
import { Message } from './entities/message.entity';
import { MessageStatus } from './entities/message-status.entity';

// Configuration utilisée par les commandes "migration:*" (le service, lui, utilise app.module.ts).
//
// 📘 Notion — Migration : un changement de la base écrit dans un fichier et gardé dans Git.
//    up() l'applique, down() l'annule. TypeORM retient celles déjà exécutées dans la table
//    "migrations_message" et ne joue que les nouvelles, chacune dans une transaction.
process.loadEnvFile('../../.env'); // N'écrase pas une variable déjà définie dans le terminal

export default new DataSource({
  type: 'postgres',
  host: process.env.POSTGRES_HOST,
  port: Number(process.env.POSTGRES_PORT),
  username: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  entities: [Message, MessageStatus],
  migrations: ['src/migrations/*.ts'],
  // ⚠️ Base partagée : chaque service a SA table de suivi, sinon ils se mélangeraient
  migrationsTableName: 'migrations_message',
});
