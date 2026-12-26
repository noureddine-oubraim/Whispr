import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

// Point d'entrée : c'est le premier fichier exécuté au démarrage du service
async function bootstrap() {
  // Crée l'application à partir du module racine
  const app = await NestFactory.create(AppModule);

  // 📘 Notion — Pipe : filtre qui vérifie ou transforme les données AVANT le controller
  // Vérifie chaque body reçu selon les règles des DTO (sinon → erreur 400)
  // 🔒 whitelist + forbidNonWhitelisted → erreur 400 si le client envoie un champ absent du DTO
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));

  // Chaque service a son port : auth 3001, user 3002, room 3003, message 3004
  await app.listen(3004);
  console.log('Message service running on port 3004');
}

bootstrap();