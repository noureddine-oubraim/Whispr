import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser, JwtPayload } from '../types/auth-user';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      // Extrait le token depuis le header: Authorization: Bearer <token>
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'), // 🔒 Vient du .env
    });
  }

  // Appelé automatiquement après validation du token
  // Le payload = données décodées du JWT
  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload) throw new UnauthorizedException();
    return { id: payload.sub, email: payload.email, username: payload.username };
  }
}