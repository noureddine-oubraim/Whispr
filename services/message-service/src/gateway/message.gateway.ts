import { OnGatewayConnection, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { JwtPayload } from '../types/auth-user';
import type { Message } from '../entities/message.entity';

// Événements envoyés au frontend : nom → données
export interface ServerEvents {
  message_created: (message: Message) => void;
  message_read: (read: { message_id: string; room_id: string; user_id: string }) => void;
}

// Ce qu'on retient pour chaque connexion
interface SocketData {
  userId: string;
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
// Le client n'envoie rien ici : il écrit toujours par HTTP (POST /messages), où les droits et les
// données sont déjà vérifiés. Le WebSocket sert uniquement à PRÉVENIR.
// ⚠️ Avec plusieurs copies de message-service, il faudra l'adaptateur Redis de Socket.io.
@WebSocketGateway({ transports: ['websocket'] })
export class MessageGateway implements OnGatewayInit<WhisprServer>, OnGatewayConnection<WhisprSocket> {
  @WebSocketServer()
  private readonly server: WhisprServer;

  constructor(private jwtService: JwtService) {}

  // 📘 Notion — Middleware : code exécuté AVANT d'accepter la connexion
  // 🔒 Sans token valide, la connexion est refusée
  afterInit(server: WhisprServer) {
    server.use((socket, next) => {
      try {
        const token: unknown = socket.handshake.auth.token;
        const payload = this.jwtService.verify<JwtPayload & { exp: number }>(String(token));
        socket.data.userId = payload.sub;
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

  // Prévient des utilisateurs précis. Ceux qui ne sont pas connectés ne reçoivent rien :
  // ils liront le message dans la base à leur prochaine ouverture
  sendToUsers<E extends keyof ServerEvents>(userIds: string[], event: E, ...data: Parameters<ServerEvents[E]>) {
    // 🔒 Avec une liste vide, Socket.io enverrait à TOUT LE MONDE
    if (userIds.length === 0) return;
    this.server.to(userIds.map(userGroup)).emit(event, ...data);
  }
}
