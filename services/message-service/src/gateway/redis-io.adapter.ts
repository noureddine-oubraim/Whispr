import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';

// Relie toutes les copies de message-service entre elles.
//
// Sans lui, chaque copie connaît seulement SES connexions : si Alice est sur la copie 1 et Bob
// sur la copie 2, Bob ne reçoit rien.
// 📘 Notion — Redis Pub/Sub : une radio. Une copie publie ("préviens Bob"), toutes les autres
//    écoutent, et celle qui tient la ligne de Bob le prévient. Rien n'est enregistré.
// 📘 Pattern — Adapter : Socket.io parle à "un adaptateur" sans savoir s'il travaille en mémoire
//    ou avec Redis. On change donc de méthode sans toucher au gateway.
export class RedisIoAdapter extends IoAdapter {
  private readonly pub: Redis;
  private readonly sub: Redis;

  constructor(app: INestApplicationContext, redisUrl: string) {
    super(app);
    // maxRetriesPerRequest: null → si Redis tombe, on attend son retour au lieu de planter.
    // Les utilisateurs de la même copie continuent de recevoir leurs messages
    // ⚠️ Pour les AUTRES copies, une annonce faite pendant la panne est perdue (le message, lui, est en base :
    //    il s'affichera à la prochaine ouverture)
    this.pub = new Redis(redisUrl, { maxRetriesPerRequest: null });
    this.sub = this.pub.duplicate(); // Une connexion qui écoute ne peut rien faire d'autre
    for (const client of [this.pub, this.sub]) {
      client.on('error', (error) => console.error('Redis (temps réel) :', error.message));
    }
  }

  createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, options) as Server;
    server.adapter(createAdapter(this.pub, this.sub));
    return server;
  }
}
