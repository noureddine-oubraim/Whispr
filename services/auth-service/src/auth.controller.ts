import { Controller, Post, Get, Body, HttpCode, UseGuards, Request } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from './guards/jwt.guard';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import type { AuthUser } from './types/auth-user';

// 🔒 10 essais par minute et par IP : empêche de tester des milliers de mots de passe (erreur 429)
const STRICT_LIMIT = { default: { ttl: 60_000, limit: 10 } };

@Controller('auth') // Toutes les routes commencent par /auth
@UseGuards(ThrottlerGuard) // Limite appliquée à toutes les routes de ce controller
export class AuthController {

  constructor(private authService: AuthService) {}

  // POST /auth/register
  @Post('register')
  @Throttle(STRICT_LIMIT)
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  // POST /auth/login
  @Post('login')
  @Throttle(STRICT_LIMIT)
  @HttpCode(200) // Par défaut NestJS retourne 201 pour POST, on force 200 pour login
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // POST /auth/refresh
  @Post('refresh')
  async refresh(@Body('refreshToken') refreshToken: string) {
    // @Body('refreshToken') → extrait uniquement le champ refreshToken du body
    return this.authService.refresh(refreshToken);
  }

  // POST /auth/logout
  @Post('logout')
  @HttpCode(200)
  async logout(@Body('refreshToken') refreshToken: string) {
    return this.authService.logout(refreshToken);
  }

  // GET /auth/me — route protégée, nécessite un token valide
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@Request() req: { user: AuthUser }) {
    // req.user est injecté automatiquement par JwtStrategy.validate()
    return req.user;
  }
}