import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { RedisModule, getRedisConnectionToken } from '@nestjs-modules/ioredis';
import type Redis from 'ioredis';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { User } from './entities/user.entity';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    // 🔒 Lit les secrets dans Whispr/.env (jamais envoyé sur GitHub)
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),

    // Connexion à PostgreSQL
    // getOrThrow → si la variable manque, le service refuse de démarrer
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.getOrThrow<string>('POSTGRES_HOST'),
        port: Number(config.getOrThrow<string>('POSTGRES_PORT')),
        username: config.getOrThrow<string>('POSTGRES_USER'),
        password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
        database: config.getOrThrow<string>('POSTGRES_DB'),
        entities: [User],
        // ⚠️ false : le service ne modifie JAMAIS les tables tout seul (il pourrait supprimer une colonne).
        //    La table users est gérée par les migrations de user-service
        synchronize: false,
      }),
    }),

    // Enregistre l'entité User pour pouvoir l'utiliser dans AuthService
    TypeOrmModule.forFeature([User]),

    // Configuration JWT : auth-service est le seul à SIGNER des tokens
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '15m' },
      }),
    }),

    // 📘 Notion — Rate limiting : limite le nombre de requêtes par adresse IP.
    //    Par défaut 60 par minute ; login et register sont plus stricts (voir AuthController)
    // 🔒 Les compteurs sont dans Redis, pas dans la mémoire du service : ils survivent à un
    //    redémarrage et sont partagés entre toutes les copies d'auth-service.
    // 📘 Pattern — Strategy : "storage" dit OÙ compter. On remplace la mémoire par Redis sans
    //    toucher aux @Throttle du controller.
    ThrottlerModule.forRootAsync({
      inject: [getRedisConnectionToken()], // Réutilise la connexion Redis déclarée plus bas
      useFactory: (redis: Redis) => ({
        throttlers: [{ ttl: 60_000, limit: 60 }],
        storage: new ThrottlerStorageRedisService(redis),
      }),
    }),

    // Connexion à Redis
    RedisModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'single',
        url: config.getOrThrow<string>('REDIS_URL'),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
})
export class AppModule {}
