import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './gateway/redis-io.adapter';

// Point d'entrée : c'est le premier fichier exécuté au démarrage du service
// 📘 Notion — UTC : l'heure de référence mondiale. La base (Docker) enregistre en UTC, donc le
//    service doit lire en UTC aussi, sinon les heures sont décalées. Le navigateur, lui,
//    convertit vers l'heure de l'utilisateur.
process.env.TZ = 'UTC';

async function bootstrap() {
  // Crée l'application à partir du module racine
  const app = await NestFactory.create(AppModule);

  // 📘 Notion — Pipe : filtre qui vérifie ou transforme les données AVANT le controller
  // Vérifie chaque body reçu selon les règles des DTO (sinon → erreur 400)
  // 🔒 whitelist + forbidNonWhitelisted → erreur 400 si le client envoie un champ absent du DTO
  // transform → convertit le JSON reçu en vraie instance du DTO (ex: "2" → 2 avec @Type)
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // 📘 Notion — CORS : le navigateur bloque les appels vers une autre adresse, sauf si le serveur
  //    l'autorise. Ici on autorise uniquement notre frontend.
  app.enableCors({ origin: app.get(ConfigService).getOrThrow<string>('FRONTEND_URL') });

  // Temps réel : partagé entre toutes les copies du service grâce à Redis
  app.useWebSocketAdapter(new RedisIoAdapter(app, app.get(ConfigService).getOrThrow<string>('REDIS_URL')));

  // Chaque service a son port : auth 3001, user 3002, room 3003, message 3004
  await app.listen(3004);
  console.log('Message service running on port 3004');
}

// void → on indique volontairement qu'on n'attend pas le résultat
void bootstrap();