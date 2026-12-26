import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 🔒 whitelist + forbidNonWhitelisted → erreur 400 si le client envoie un champ absent du DTO
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }));
  await app.listen(3002);
  console.log('User service running on port 3002');
}

bootstrap();