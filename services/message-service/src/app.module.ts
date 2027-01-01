import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MessageController } from './message.controller';
import { MessageService } from './message.service';
import { RoomClient } from './room.client';
import { Message } from './entities/message.entity';
import { MessageStatus } from './entities/message-status.entity';
import { JwtStrategy } from './strategies/jwt.strategy';
import { MessageGateway } from './gateway/message.gateway';

// Module racine : assemble toutes les pièces du service
//
// 📘 Notion — Microservice : petite application indépendante avec UNE responsabilité
//    (ici les messages). Idéalement chaque service a sa propre base ; ici elle est partagée.
// 📘 Pattern — Singleton : par défaut, NestJS crée UNE seule instance de chaque provider
//    et la partage partout.
@Module({
  imports: [
    // 🔒 Lit les secrets dans Whispr/.env (jamais envoyé sur GitHub)
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),

    // 📘 Notion — ORM : traduit classe ↔ table et objet ↔ ligne
    // Connexion à PostgreSQL (TypeORM = parler à la base avec des classes, sans écrire de SQL)
    // 📘 Pattern — Factory : "useFactory" est une fonction qui fabrique la configuration,
    //    une fois le .env lu
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        // getOrThrow → si la variable manque, le service refuse de démarrer
        host: config.getOrThrow<string>('POSTGRES_HOST'),
        port: Number(config.getOrThrow<string>('POSTGRES_PORT')),
        username: config.getOrThrow<string>('POSTGRES_USER'),
        password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
        database: config.getOrThrow<string>('POSTGRES_DB'),
        entities: [Message, MessageStatus], // 1 entité = 1 table
        // ⚠️ false : le service ne modifie JAMAIS les tables tout seul (il pourrait supprimer une colonne).
        //    Tout changement passe par une migration : voir src/migrations/ et "pnpm db:migrate"
        synchronize: false,
      }),
    }),

    // Vérifie le token des connexions WebSocket (JwtStrategy, elle, ne gère que les requêtes HTTP)
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({ secret: config.getOrThrow<string>('JWT_SECRET') }),
    }),

    // Rend les repositories Message et MessageStatus injectables dans MessageService
    TypeOrmModule.forFeature([Message, MessageStatus]),
  ],
  controllers: [MessageController], // Reçoivent les requêtes HTTP
  providers: [MessageService, MessageGateway, RoomClient, JwtStrategy], // Classes que NestJS crée et injecte
})
export class AppModule {}
