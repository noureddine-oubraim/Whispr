import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { User } from './entities/user.entity';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    // 🔒 Lit les secrets dans Whispr/.env (jamais envoyé sur GitHub)
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '../../.env' }),

    // Connexion à PostgreSQL — même base que auth-service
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
        //    Tout changement passe par une migration : voir src/migrations/ et "pnpm db:migrate"
        synchronize: false,
      }),
    }),

    // Enregistre l'entité User pour ce module
    TypeOrmModule.forFeature([User]),
  ],
  controllers: [UserController],
  providers: [UserService, JwtStrategy], // JwtStrategy suffit pour VÉRIFIER les tokens
})
export class AppModule {}
