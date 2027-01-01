import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';
import { Message } from './entities/message.entity';
import { MessageStatus } from './entities/message-status.entity';
import { MessageService } from './message.service';
import { RoomClient } from './room.client';
import { MessageGateway } from './gateway/message.gateway';

// 📘 Notion — Test unitaire : on teste une classe SEULE. Ses dépendances (base, room-service)
//    sont remplacées par des mocks : de faux objets dont on choisit les réponses.
// 📘 Pattern — AAA : Arrange (préparer), Act (exécuter), Assert (vérifier).
describe('MessageService', () => {
  let service: MessageService;
  const messages = { findOne: jest.fn(), find: jest.fn(), create: jest.fn((data: unknown) => data), save: jest.fn(), update: jest.fn() };
  const statuses = { find: jest.fn(), upsert: jest.fn(), findOneByOrFail: jest.fn() };
  const roomClient = { assertMember: jest.fn() };
  const gateway = { sendToUsers: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    roomClient.assertMember.mockResolvedValue(['alice', 'bob']); // Par défaut : l'utilisateur est membre
    const module = await Test.createTestingModule({
      providers: [
        MessageService,
        { provide: getRepositoryToken(Message), useValue: messages },
        { provide: getRepositoryToken(MessageStatus), useValue: statuses },
        { provide: RoomClient, useValue: roomClient },
        { provide: MessageGateway, useValue: gateway },
        { provide: ConfigService, useValue: { getOrThrow: () => 'http://localhost:9000/whispr-media/' } },
      ],
    }).compile();
    service = module.get(MessageService);
  });

  it('un membre peut envoyer un message', async () => {
    // Act
    const message = await service.sendMessage('alice', { room_id: 'r1', content: 'salut' }, 'Bearer x');
    // Assert
    expect(roomClient.assertMember).toHaveBeenCalledWith('r1', 'Bearer x');
    expect(messages.save).toHaveBeenCalled();
    expect(message).toMatchObject({ sender_id: 'alice', content: 'salut', type: 'text' });
  });

  it('prévient les membres de la room, seulement après l’enregistrement', async () => {
    const message = await service.sendMessage('alice', { room_id: 'r1', content: 'salut' }, 'Bearer x');
    expect(gateway.sendToUsers).toHaveBeenCalledWith(['alice', 'bob'], 'message_created', message);

    gateway.sendToUsers.mockClear();
    messages.save.mockRejectedValueOnce(new Error('base en panne'));
    await expect(service.sendMessage('alice', { room_id: 'r1', content: 'x' }, 'Bearer x')).rejects.toThrow('base en panne');
    expect(gateway.sendToUsers).not.toHaveBeenCalled();
  });

  it.each([undefined, '', '   '])('refuse un message texte vide (%p)', async (content) => {
    await expect(service.sendMessage('alice', { room_id: 'r1', content }, 'Bearer x')).rejects.toThrow(BadRequestException);
    expect(messages.save).not.toHaveBeenCalled();
  });

  it('refuse une réponse à un message qui n’est pas dans la room', async () => {
    messages.findOne.mockResolvedValue(null);
    const dto = { room_id: 'r1', content: 'ok', reply_to_id: 'm9' };

    await expect(service.sendMessage('alice', dto, 'Bearer x')).rejects.toThrow(BadRequestException);
    expect(messages.findOne).toHaveBeenCalledWith({ where: { id: 'm9', room_id: 'r1', deleted_at: IsNull() } });
  });

  it('accepte une image de notre stockage', async () => {
    const dto = { room_id: 'r1', type: 'image' as const, media_url: 'http://localhost:9000/whispr-media/a.png' };
    await expect(service.sendMessage('alice', dto, 'Bearer x')).resolves.toMatchObject(dto);
  });

  it.each(['image', 'text'] as const)('refuse un media_url externe (type %s)', async (type) => {
    const dto = { room_id: 'r1', type, content: 'x', media_url: 'https://pirate.com/a.png' };
    await expect(service.sendMessage('alice', dto, 'Bearer x')).rejects.toThrow(BadRequestException);
    expect(messages.save).not.toHaveBeenCalled();
  });

  it('l’expéditeur ne peut pas marquer son propre message comme lu', async () => {
    messages.findOne.mockResolvedValue({ id: 'm1', room_id: 'r1', sender_id: 'alice' });
    await expect(service.markAsRead('alice', 'm1', 'Bearer x')).rejects.toThrow(BadRequestException);
    expect(statuses.upsert).not.toHaveBeenCalled();
  });

  it('un autre membre peut marquer le message comme lu', async () => {
    messages.findOne.mockResolvedValue({ id: 'm1', room_id: 'r1', sender_id: 'alice' });
    await service.markAsRead('bob', 'm1', 'Bearer x');
    expect(statuses.upsert).toHaveBeenCalledWith({ message_id: 'm1', user_id: 'bob', status: 'read' }, ['message_id', 'user_id']);
    // Seule Alice, l'expéditrice, est prévenue
    const read = { message_id: 'm1', room_id: 'r1', user_id: 'bob' };
    expect(gateway.sendToUsers).toHaveBeenCalledWith(['alice'], 'message_read', read);
  });

  describe('modifier et supprimer', () => {
    const original = { id: 'm1', room_id: 'r1', sender_id: 'alice', type: 'text', content: 'avant', deleted_at: null };
    beforeEach(() => {
      messages.findOne.mockResolvedValue(original);
      messages.update.mockResolvedValue({ affected: 1 });
    });

    it('l’auteur modifie, et les membres sont prévenus', async () => {
      const message = await service.editMessage('alice', 'm1', 'après', 'Bearer x');
      expect(message).toMatchObject({ content: 'après', edited_at: expect.any(Date) as Date });
      // La condition deleted_at doit rester DANS la requête (race condition)
      expect(messages.update).toHaveBeenCalledWith({ id: 'm1', deleted_at: IsNull() }, expect.anything());
      expect(gateway.sendToUsers).toHaveBeenCalledWith(['alice', 'bob'], 'message_updated', message);
    });

    it('erreur 409 si le message vient d’être supprimé', async () => {
      messages.update.mockResolvedValue({ affected: 0 });
      await expect(service.editMessage('alice', 'm1', 'après', 'Bearer x')).rejects.toThrow(ConflictException);
      expect(gateway.sendToUsers).not.toHaveBeenCalled();
    });

    it('refuse un texte vide', async () => {
      await expect(service.editMessage('alice', 'm1', '  ', 'Bearer x')).rejects.toThrow(BadRequestException);
    });

    it('supprimer efface vraiment le contenu', async () => {
      const message = await service.deleteMessage('alice', 'm1', 'Bearer x');
      const changes = { content: null, media_url: null, deleted_at: expect.any(Date) as Date };
      expect(messages.update).toHaveBeenCalledWith({ id: 'm1' }, changes);
      expect(gateway.sendToUsers).toHaveBeenCalledWith(['alice', 'bob'], 'message_updated', message);
    });

    it('supprimer 2 fois ne change rien', async () => {
      messages.findOne.mockResolvedValue({ ...original, deleted_at: new Date() });
      await service.deleteMessage('alice', 'm1', 'Bearer x');
      expect(messages.update).not.toHaveBeenCalled();
    });

    it('un autre membre est refusé', async () => {
      await expect(service.editMessage('bob', 'm1', 'x', 'Bearer x')).rejects.toThrow(ForbiddenException);
      await expect(service.deleteMessage('bob', 'm1', 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.update).not.toHaveBeenCalled();
    });

    it('un auteur qui n’est plus dans la room est refusé', async () => {
      roomClient.assertMember.mockRejectedValue(new ForbiddenException());
      await expect(service.editMessage('alice', 'm1', 'x', 'Bearer x')).rejects.toThrow(ForbiddenException);
      await expect(service.deleteMessage('alice', 'm1', 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.update).not.toHaveBeenCalled();
    });
  });

  // 🔒 Ces tests empêchent la faille de revenir si quelqu'un modifie le code plus tard
  describe('un non-membre est refusé', () => {
    beforeEach(() => {
      roomClient.assertMember.mockRejectedValue(new ForbiddenException());
      messages.findOne.mockResolvedValue({ id: 'm1', room_id: 'r1' });
    });

    it('envoyer', async () => {
      await expect(service.sendMessage('eve', { room_id: 'r1', content: 'x' }, 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.save).not.toHaveBeenCalled();
      expect(gateway.sendToUsers).not.toHaveBeenCalled();
    });

    it('lire', async () => {
      await expect(service.getRoomMessages('r1', 1, 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.find).not.toHaveBeenCalled();
    });

    it('marquer comme lu', async () => {
      await expect(service.markAsRead('eve', 'm1', 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(statuses.upsert).not.toHaveBeenCalled();
    });

    it('voir le statut', async () => {
      await expect(service.getMessageStatus('m1', 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(statuses.find).not.toHaveBeenCalled();
    });
  });

  it('page 2 = on saute les 50 premiers messages', async () => {
    messages.find.mockResolvedValue([]);
    await service.getRoomMessages('r1', 2, 'Bearer x');
    expect(messages.find).toHaveBeenCalledWith(expect.objectContaining({ take: 50, skip: 50 }));
  });

  it('erreur 404 si le message n\'existe pas', async () => {
    messages.findOne.mockResolvedValue(null);
    await expect(service.markAsRead('alice', 'm1', 'Bearer x')).rejects.toThrow(NotFoundException);
  });
});
