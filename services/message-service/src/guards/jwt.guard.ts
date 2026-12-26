import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Guard : bloque la requête (401) si le token est absent ou invalide.
// 'jwt' = utilise JwtStrategy
//
// 📘 Notion — Authentification = QUI es-tu ? (erreur 401) → c'est ce que fait ce guard.
//    Autorisation = AS-TU LE DROIT ? (erreur 403) → c'est ce qui manque dans ce service.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}