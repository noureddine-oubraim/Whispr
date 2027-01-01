import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RoomController } from './room.controller';
import { RoomService } from './room.service';
import { UserClient } from './user.client';
import { RoomNotifier } from './room.notifier';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    // 🔒 Lit les secrets dans Whispr/.env (jamais envoyé sur GitHub)
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),

    // Connexion à PostgreSQL — même base que les autres services
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        host: config.getOrThrow<string>('POSTGRES_HOST'),
        port: Number(config.getOrThrow<string>('POSTGRES_PORT')),
        username: config.getOrThrow<string>('POSTGRES_USER'),
        password: config.getOrThrow<string>('POSTGRES_PASSWORD'),
        database: config.getOrThrow<string>('POSTGRES_DB'),
        entities: [Room, RoomMember],
        // ⚠️ false : le service ne modifie JAMAIS les tables tout seul (il pourrait supprimer une colonne).
        //    Tout changement passe par une migration : voir src/migrations/ et "pnpm db:migrate"
        synchronize: false,
      }),
    }),

    // Enregistre les deux entités pour ce module
    TypeOrmModule.forFeature([Room, RoomMember]),
  ],
  controllers: [RoomController],
  providers: [RoomService, UserClient, RoomNotifier, JwtStrategy], // JwtStrategy suffit pour VÉRIFIER les tokens
})
export class AppModule {}
