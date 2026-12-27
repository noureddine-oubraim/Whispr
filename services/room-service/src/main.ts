import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

// 📘 Notion — UTC : l'heure de référence mondiale. La base (Docker) enregistre en UTC, donc le
//    service doit lire en UTC aussi, sinon les heures sont décalées. Le navigateur, lui,
//    convertit vers l'heure de l'utilisateur.
process.env.TZ = 'UTC';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 🔒 whitelist + forbidNonWhitelisted → erreur 400 si le client envoie un champ absent du DTO
  // transform → convertit le JSON reçu en vraie instance du DTO (ex: "2" → 2 avec @Type)
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // 📘 Notion — CORS : le navigateur bloque les appels vers une autre adresse, sauf si le serveur
  //    l'autorise. Ici on autorise uniquement notre frontend.
  app.enableCors({ origin: app.get(ConfigService).getOrThrow<string>('FRONTEND_URL') });
  await app.listen(3003);
  console.log('Room service running on port 3003');
}

// void → on indique volontairement qu'on n'attend pas le résultat
void bootstrap();