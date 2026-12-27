import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from './entities/message.entity';
import { MessageStatus } from './entities/message-status.entity';
import { SendMessageDto } from './dto/send-message.dto';
import { RoomClient } from './room.client';
import { MessageGateway } from './gateway/message.gateway';
import { isOwnMediaUrl } from './utils/media-url';

// Service : contient la logique métier et parle à la base de données
@Injectable()
export class MessageService {
  // Début obligatoire de toute adresse de média (notre stockage)
  private readonly mediaBaseUrl: string;

  constructor(
    // 📘 Pattern — Repository : objet qui cache le SQL derrière des méthodes simples
    //    (find, save...). Un repository par table, ici "messages".
    @InjectRepository(Message)
    private messageRepository: Repository<Message>,

    // Table "message_status" : qui a reçu/lu quel message
    @InjectRepository(MessageStatus)
    private statusRepository: Repository<MessageStatus>,

    // Demande à room-service si l'utilisateur est membre de la room
    private roomClient: RoomClient,

    // Prévient les utilisateurs connectés (temps réel)
    private gateway: MessageGateway,

    config: ConfigService,
  ) {
    this.mediaBaseUrl = config.getOrThrow<string>('MEDIA_PUBLIC_URL');
  }

  // ─── ENVOYER UN MESSAGE ──────────────────────────────────────
  // senderId vient du token (fiable), dto vient du body (à ne jamais croire sur parole)
  async sendMessage(senderId: string, dto: SendMessageDto, authorization: string) {
    const type = dto.type || 'text';

    // Un message doit contenir quelque chose (trim → "   " compte comme vide)
    if (type === 'text' && !dto.content?.trim()) throw new BadRequestException('Le message est vide');
    if (type !== 'text' && !dto.media_url) throw new BadRequestException('media_url est obligatoire');

    // 🔒 Vérifié même pour un message texte : sinon il suffirait de changer le type pour contourner
    // ⚠️ On ne vérifie pas encore que le fichier existe ni à qui il est : à faire avec media-service
    if (dto.media_url && !isOwnMediaUrl(dto.media_url, this.mediaBaseUrl)) {
      throw new BadRequestException('media_url doit venir du stockage de Whispr');
    }

    // 🔒 Autorisation : erreur 403 si l'utilisateur n'est pas membre, et la suite ne s'exécute pas
    const memberIds = await this.roomClient.assertMember(dto.room_id, authorization);

    // On ne peut répondre qu'à un message de la MÊME room
    if (dto.reply_to_id) {
      const original = await this.messageRepository.findOne({
        where: { id: dto.reply_to_id, room_id: dto.room_id },
      });
      if (!original) throw new BadRequestException('Message d’origine introuvable dans cette room');
    }

    // create() prépare l'objet en mémoire, save() l'écrit en base
    const message = this.messageRepository.create({
      room_id: dto.room_id,
      sender_id: senderId,
      content: dto.content,
      type,
      media_url: dto.media_url,
      reply_to_id: dto.reply_to_id,
    });

    // 📘 Notion — async/await : la base met du temps à répondre ; "await" attend le résultat
    //    sans bloquer le serveur, qui traite d'autres requêtes pendant ce temps
    await this.messageRepository.save(message);

    // ⚠️ Toujours APRÈS save() : sinon Bob pourrait voir un message que la base a refusé.
    // La liste des membres vient d'être demandée : un ancien membre ne reçoit donc rien
    this.gateway.sendToUsers(memberIds, 'message_created', message);
    return message;
  }

  // ─── RÉCUPÉRER LES MESSAGES D'UNE ROOM ──────────────────────
  async getRoomMessages(roomId: string, page: number, authorization: string) {
    // 🔒 Seuls les membres peuvent lire
    await this.roomClient.assertMember(roomId, authorization);

    // 📘 Notion — Pagination : envoyer par morceaux au lieu de tout charger.
    //    Ici "offset" (sauter N lignes) : simple, mais si un message arrive entre 2 pages,
    //    tout se décale. Pour un chat, "cursor" (les messages avant tel message) est mieux.
    const limit = 50; // 50 messages par page
    const skip = (page - 1) * limit; // Pagination: page 1 = 0, page 2 = 50, etc.

    const messages = await this.messageRepository.find({
      where: { room_id: roomId },
      order: { created_at: 'DESC' }, // Plus récents en premier
      take: limit,
      skip,
    });

    return messages;
  }

  // ─── MARQUER UN MESSAGE COMME LU ────────────────────────────
  async markAsRead(userId: string, messageId: string, authorization: string) {
    const message = await this.checkMessageAccess(messageId, authorization);

    // "Lu" veut dire "lu par quelqu'un d'AUTRE" : sinon l'expéditeur aurait ses ✅✅ tout seul
    if (message.sender_id === userId) {
      throw new BadRequestException('Impossible de marquer son propre message comme lu');
    }

    // 📘 Notion — Race condition : si on cherche PUIS on crée, 2 requêtes simultanées peuvent
    //    toutes deux ne rien trouver et créer un doublon.
    // 📘 Notion — Upsert : "modifier si ça existe, sinon créer" en UNE seule opération.
    //    La base s'appuie sur la contrainte UNIQUE (message_id, user_id) : pas de doublon.
    const key = { message_id: messageId, user_id: userId };
    await this.statusRepository.upsert({ ...key, status: 'read' }, ['message_id', 'user_id']);

    // Seul l'expéditeur affiche "Lu", donc on ne prévient que lui
    this.gateway.sendToUsers([message.sender_id], 'message_read', { ...key, room_id: message.room_id });

    return this.statusRepository.findOneByOrFail(key);
  }

  // ─── RÉCUPÉRER LE STATUS D'UN MESSAGE ───────────────────────
  // Retourne une ligne par user (utile en groupe : qui a lu ?)
  async getMessageStatus(messageId: string, authorization: string) {
    await this.checkMessageAccess(messageId, authorization);

    return this.statusRepository.find({
      where: { message_id: messageId },
    });
  }

  // ─── VÉRIFIER L'ACCÈS À UN MESSAGE (méthode privée) ─────────
  // 🔒 On retrouve la room du message, puis on vérifie que l'utilisateur en est membre.
  //    Retourne le message pour éviter de le relire en base ensuite
  private async checkMessageAccess(messageId: string, authorization: string) {
    const message = await this.messageRepository.findOne({
      where: { id: messageId },
    });
    if (!message) throw new NotFoundException('Message introuvable');

    await this.roomClient.assertMember(message.room_id, authorization);
    return message;
  }
}