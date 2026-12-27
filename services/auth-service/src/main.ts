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

  // Active la validation globale des DTOs (class-validator)
  // Sans ça, les @IsEmail(), @IsString() etc. ne fonctionnent pas
  // 🔒 whitelist + forbidNonWhitelisted → erreur 400 si le client envoie un champ absent du DTO
  // transform → convertit le JSON reçu en vraie instance du DTO (ex: "2" → 2 avec @Type)
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  // 📘 Notion — CORS : le navigateur bloque les appels vers une autre adresse, sauf si le serveur
  //    l'autorise. Ici on autorise uniquement notre frontend.
  app.enableCors({ origin: app.get(ConfigService).getOrThrow<string>('FRONTEND_URL') });

  // L'auth-service tourne sur le port 3001
  // (3000 sera réservé pour un API Gateway plus tard)
  await app.listen(3001);
  console.log('Auth service running on port 3001');
}

// void → on indique volontairement qu'on n'attend pas le résultat
void bootstrap();