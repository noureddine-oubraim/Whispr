import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Emitter } from '@socket.io/redis-emitter';
import Redis from 'ioredis';

// Prévient en direct les membres d'un groupe quand il change.
//
// room-service n'a aucune connexion WebSocket : c'est message-service qui les tient. Il publie donc
// l'événement dans Redis (Pub/Sub, comme une radio), et message-service le transmet aux navigateurs.
// 📘 Notion — Couplage faible : les 2 services ne s'appellent pas. Si message-service est éteint,
//    créer un groupe fonctionne quand même.
@Injectable()
export class RoomNotifier {
  private readonly emitter: Emitter;

  constructor(config: ConfigService) {
    // maxRetriesPerRequest: null → si Redis tombe, on attend son retour au lieu de planter
    const redis = new Redis(config.getOrThrow<string>('REDIS_URL'), { maxRetriesPerRequest: null });
    redis.on('error', (error) => console.error('Redis (temps réel) :', error.message));
    this.emitter = new Emitter(redis);
  }

  roomUpdated(roomId: string, userIds: string[]) {
    // 🔒 Avec une liste vide, l'événement partirait à TOUT LE MONDE
    if (userIds.length === 0) return;
    // ⚠️ "user:<id>" → même nom de groupe que userGroup() dans message.gateway.ts
    this.emitter.to(userIds.map((id) => `user:${id}`)).emit('room_updated', { room_id: roomId });
  }
}
