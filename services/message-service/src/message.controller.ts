import { Controller, Post, Get, Put, Delete, Body, Headers, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { MessageService } from './message.service';
import { SendMessageDto } from './dto/send-message.dto';
import { EditMessageDto } from './dto/edit-message.dto';
import { PageDto } from './dto/page.dto';
import { JwtAuthGuard } from './guards/jwt.guard';
import { CurrentUser } from './decorators/current-user.decorator';
import type { AuthUser } from './types/auth-user';

// Controller : reçoit la requête HTTP et délègue le travail au service
//
// 📘 Pattern — Architecture en couches : Controller (HTTP) → Service (logique) → Repository (base).
//    Chaque couche a un seul rôle, donc on peut en modifier une sans casser les autres.
// 📘 Notion — REST : l'URL désigne une ressource (/messages), le verbe désigne l'action
//    (GET = lire, POST = créer, PUT = modifier, DELETE = supprimer).
// 📘 Notion — Décorateur (@Get, @Body...) : étiquette qui ajoute un comportement
//    à une classe, une méthode ou un paramètre.
@Controller('messages') // Toutes les routes commencent par /messages
export class MessageController {
  // 📘 Pattern — Injection de dépendances : on ne fait pas "new MessageService()",
  //    on le demande et NestJS le fournit. En test, on peut donc donner un faux service.
  constructor(private messageService: MessageService) {}

  // POST /messages — envoyer un message
  // @UseGuards → token obligatoire | @CurrentUser → user du token | @Body → données envoyées
  // @Headers('authorization') → le token, à transmettre à room-service pour vérifier les droits
  @Post()
  @UseGuards(JwtAuthGuard)
  async sendMessage(
    @CurrentUser() user: AuthUser,
    @Body() dto: SendMessageDto,
    @Headers('authorization') authorization: string,
  ) {
    return this.messageService.sendMessage(user.id, dto, authorization);
  }

  // GET /messages/room/:roomId — récupérer les messages d'une room
  // ?page=1 pour la pagination
  // ParseUUIDPipe → erreur 400 si l'ID n'a pas le format UUID
  @Get('room/:roomId')
  @UseGuards(JwtAuthGuard)
  async getRoomMessages(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Headers('authorization') authorization: string,
    @Query() query: PageDto,
  ) {
    return this.messageService.getRoomMessages(roomId, query.page, authorization);
  }

  // PUT /messages/:id — modifier le texte de son message
  @Put(':id')
  @UseGuards(JwtAuthGuard)
  async editMessage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) messageId: string,
    @Body() dto: EditMessageDto,
    @Headers('authorization') authorization: string,
  ) {
    return this.messageService.editMessage(user.id, messageId, dto.content, authorization);
  }

  // DELETE /messages/:id — supprimer son message, pour tout le monde
  // 📘 Notion — Idempotent : supprimer 2 fois donne le même résultat que 1 fois, sans erreur.
  //    Utile si le client renvoie la requête après une coupure réseau
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  async deleteMessage(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) messageId: string,
    @Headers('authorization') authorization: string,
  ) {
    return this.messageService.deleteMessage(user.id, messageId, authorization);
  }

  // POST /messages/:id/read — marquer un message comme lu
  @Post(':id/read')
  @UseGuards(JwtAuthGuard)
  async markAsRead(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) messageId: string,
    @Headers('authorization') authorization: string,
  ) {
    return this.messageService.markAsRead(user.id, messageId, authorization);
  }

  // GET /messages/:id/status — voir le status d'un message
  @Get(':id/status')
  @UseGuards(JwtAuthGuard)
  async getMessageStatus(
    @Param('id', ParseUUIDPipe) messageId: string,
    @Headers('authorization') authorization: string,
  ) {
    return this.messageService.getMessageStatus(messageId, authorization);
  }
}