import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { JwtPayload } from '../types/auth-user';
import type { Message } from '../entities/message.entity';
import { RoomClient } from '../room.client';

// Événements envoyés au frontend : nom → données
export interface ServerEvents {
  message_created: (message: Message) => void;
  message_updated: (message: Message) => void; // Modifié ou supprimé
  message_read: (read: { message_id: string; room_id: string; user_id: string }) => void;
  typing: (typing: { room_id: string; user_id: string }) => void;
}
// Un autre événement, room_updated, est envoyé par room-service (voir room.notifier.ts)

// Ce qu'on retient pour chaque connexion
interface SocketData {
  userId: string;
  token: string; // Pour demander à room-service si le user est membre
  lastTyping: number;
  expiresAt: number; // En millisecondes
}

type WhisprServer = Server<DefaultEventsMap, ServerEvents, DefaultEventsMap, SocketData>;
type WhisprSocket = Socket<DefaultEventsMap, ServerEvents, DefaultEventsMap, SocketData>;

// Groupe Socket.io personnel : contient toutes les connexions d'un user (PC, téléphone, 2 onglets...)
const userGroup = (userId: string) => `user:${userId}`;

// 📘 Notion — Gateway : comme un controller, mais pour les connexions qui restent ouvertes.
//    HTTP = une lettre par question. WebSocket = un appel téléphonique : le serveur peut parler
//    en premier.
// 📘 Pattern — Observer : les navigateurs s'abonnent en se connectant, et le serveur les prévient
//    quand il se passe quelque chose.
// Les messages passent toujours par HTTP (POST /messages), où les droits et les données sont déjà
// vérifiés. Le client n'envoie ici qu'un signal sans importance : "je suis en train d'écrire".
// Plusieurs copies de message-service se parlent grâce à Redis (voir redis-io.adapter.ts).
@WebSocketGateway({ transports: ['websocket'] })
export class MessageGateway implements OnGatewayInit<WhisprServer>, OnGatewayConnection<WhisprSocket> {
  @WebSocketServer()
  private readonly server: WhisprServer;

  constructor(
    private jwtService: JwtService,
    private roomClient: RoomClient,
  ) {}

  // 📘 Notion — Middleware : code exécuté AVANT d'accepter la connexion
  // 🔒 Sans token valide, la connexion est refusée
  afterInit(server: WhisprServer) {
    server.use((socket, next) => {
      try {
        const token = String(socket.handshake.auth.token);
        const payload = this.jwtService.verify<JwtPayload & { exp: number }>(token);
        socket.data.userId = payload.sub;
        socket.data.token = token;
        socket.data.lastTyping = 0;
        socket.data.expiresAt = payload.exp * 1000;
        next();
      } catch {
        next(new Error('unauthorized')); // Le frontend renouvelle son token puis réessaie
      }
    });
  }

  handleConnection(socket: WhisprSocket) {
    void socket.join(userGroup(socket.data.userId));

    // 🔒 Le token dure 15 min mais une connexion peut durer des heures : on la coupe à l'expiration.
    //    Le frontend revient aussitôt avec un token neuf.
    const timer = setTimeout(() => socket.disconnect(true), socket.data.expiresAt - Date.now());
    socket.on('disconnect', () => clearTimeout(timer));
  }

  // ─── « ALICE ÉCRIT… » ───────────────────────────────────────
  // 📘 Notion — @SubscribeMessage : l'équivalent de @Post(), mais pour un événement WebSocket
  // Rien n'est enregistré : cette information ne vaut plus rien quelques secondes après
  @SubscribeMessage('typing')
  async handleTyping(@ConnectedSocket() socket: WhisprSocket, @MessageBody() roomId: unknown): Promise<void> {
    if (!isUUID(roomId)) return; // 🔒 Ne jamais faire confiance à ce qui vient du client

    // 📘 Notion — Throttle : au plus 1 signal par seconde et par connexion, le reste est ignoré.
    // 🔒 Le frontend se limite déjà, mais un pirate peut envoyer ce qu'il veut
    const now = Date.now();
    if (now - socket.data.lastTyping < 1000) return;
    socket.data.lastTyping = now;

    const { userId, token } = socket.data;
    try {
      // 🔒 Même vérification que pour un message : Eve ne peut pas "écrire" chez Alice et Bob
      const memberIds = await this.roomClient.assertMember(roomId as string, `Bearer ${token}`);
      const others = memberIds.filter((id) => id !== userId);
      this.sendToUsers(others, 'typing', { room_id: roomId as string, user_id: userId });
    } catch {
      // Pas membre, ou room-service en panne : on ignore, ce signal n'est pas important
    }
  }

  // Prévient des utilisateurs précis. Ceux qui ne sont pas connectés ne reçoivent rien :
  // ils liront le message dans la base à leur prochaine ouverture
  sendToUsers<E extends keyof ServerEvents>(userIds: string[], event: E, ...data: Parameters<ServerEvents[E]>) {
    // 🔒 Avec une liste vide, Socket.io enverrait à TOUT LE MONDE
    if (userIds.length === 0) return;
    this.server.to(userIds.map(userGroup)).emit(event, ...data);
  }
}
