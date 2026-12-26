import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Message } from './entities/message.entity';
import { MessageStatus } from './entities/message-status.entity';
import { MessageService } from './message.service';
import { RoomClient } from './room.client';

// 📘 Notion — Test unitaire : on teste une classe SEULE. Ses dépendances (base, room-service)
//    sont remplacées par des mocks : de faux objets dont on choisit les réponses.
// 📘 Pattern — AAA : Arrange (préparer), Act (exécuter), Assert (vérifier).
describe('MessageService', () => {
  let service: MessageService;
  const messages = { findOne: jest.fn(), find: jest.fn(), create: jest.fn((data: unknown) => data), save: jest.fn() };
  const statuses = { findOne: jest.fn(), find: jest.fn(), create: jest.fn((data: unknown) => data), save: jest.fn() };
  const roomClient = { assertMember: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    roomClient.assertMember.mockResolvedValue(undefined); // Par défaut : l'utilisateur est membre
    const module = await Test.createTestingModule({
      providers: [
        MessageService,
        { provide: getRepositoryToken(Message), useValue: messages },
        { provide: getRepositoryToken(MessageStatus), useValue: statuses },
        { provide: RoomClient, useValue: roomClient },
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

  // 🔒 Ces tests empêchent la faille de revenir si quelqu'un modifie le code plus tard
  describe('un non-membre est refusé', () => {
    beforeEach(() => {
      roomClient.assertMember.mockRejectedValue(new ForbiddenException());
      messages.findOne.mockResolvedValue({ id: 'm1', room_id: 'r1' });
    });

    it('envoyer', async () => {
      await expect(service.sendMessage('eve', { room_id: 'r1' }, 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.save).not.toHaveBeenCalled();
    });

    it('lire', async () => {
      await expect(service.getRoomMessages('r1', 1, 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(messages.find).not.toHaveBeenCalled();
    });

    it('marquer comme lu', async () => {
      await expect(service.markAsRead('eve', 'm1', 'Bearer x')).rejects.toThrow(ForbiddenException);
      expect(statuses.save).not.toHaveBeenCalled();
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
