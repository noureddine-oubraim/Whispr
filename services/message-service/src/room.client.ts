import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Pose une question à room-service : "cet utilisateur est-il membre de cette room ?"
//
// 📘 Notion — Communication entre microservices : les membres appartiennent à room-service,
//    donc on lui demande par HTTP au lieu de lire sa table directement.
@Injectable()
export class RoomClient {
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('ROOM_SERVICE_URL');
  }

  // On transmet le token de l'utilisateur : room-service sait ainsi QUI demande
  // Retourne les ids de tous les membres : ce sont eux qu'il faudra prévenir en temps réel
  async assertMember(roomId: string, authorization: string): Promise<string[]> {
    let status: number;
    try {
      const response = await fetch(`${this.baseUrl}/rooms/${encodeURIComponent(roomId)}`, {
        headers: { authorization },
        signal: AbortSignal.timeout(3000), // N'attend pas plus de 3 secondes
      });
      status = response.status;
      if (status === 200) {
        const room = (await response.json()) as { members: { user_id: string }[] };
        return room.members.map((member) => member.user_id);
      }
    } catch {
      // 📘 Notion — Fail closed : dans le doute (room-service en panne), on REFUSE l'accès
      throw new ServiceUnavailableException('room-service est indisponible');
    }

    // Room inexistante ou accès interdit → même réponse, pour ne rien révéler
    if (status === 403 || status === 404) throw new ForbiddenException('Accès refusé');

    throw new ServiceUnavailableException('room-service a répondu une erreur');
  }
}
