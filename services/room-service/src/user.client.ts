import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Demande à user-service si des utilisateurs existent (même principe que RoomClient
// dans message-service : chaque service reste responsable de ses propres données)
@Injectable()
export class UserClient {
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('USER_SERVICE_URL');
  }

  // Une seule requête pour tous les IDs, au lieu d'une requête par utilisateur
  async assertUsersExist(ids: string[], authorization: string): Promise<void> {
    if (ids.length === 0) return;

    let found: unknown;
    try {
      const response = await fetch(`${this.baseUrl}/users/by-ids?ids=${ids.join(',')}`, {
        headers: { authorization },
        signal: AbortSignal.timeout(3000), // N'attend pas plus de 3 secondes
      });
      if (!response.ok) throw new Error(`user-service a répondu ${response.status}`);
      found = await response.json();
    } catch {
      throw new ServiceUnavailableException('user-service est indisponible');
    }

    // S'il manque quelqu'un dans la réponse → il n'existe pas
    if (!Array.isArray(found) || found.length !== ids.length) {
      throw new BadRequestException('Utilisateur introuvable');
    }
  }
}
