import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser, JwtPayload } from '../types/auth-user';

// Strategy : explique COMMENT vérifier le token JWT
//
// 📘 Pattern — Strategy : plusieurs façons interchangeables de faire la même chose
//    (se connecter par JWT, Google...). On change de stratégie sans toucher aux routes.
// 📘 Notion — JWT : carte d'identité signée. Tout le monde peut la LIRE (jamais de mot de
//    passe dedans), mais seul celui qui a la clé secrète peut la FABRIQUER.
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      // Lit le token dans le header "Authorization: Bearer <token>"
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      // Même clé que auth-service : ainsi ce service vérifie le token sans l'appeler
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'), // 🔒 Vient du .env
    });
  }

  // Appelé si le token est valide ; la valeur retournée devient req.user
  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload) throw new UnauthorizedException();
    return { id: payload.sub, email: payload.email, username: payload.username };
  }
}