import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { RoomService } from './room.service';
import { UserClient } from './user.client';
import { RoomNotifier } from './room.notifier';

describe('RoomService', () => {
  let service: RoomService;
  // Faux repositories : un par table
  const transaction = jest.fn();
  const rooms = { findOne: jest.fn(), manager: { transaction } };
  const members = { find: jest.fn(), save: jest.fn() };
  const userClient = { assertUsersExist: jest.fn() };
  const notifier = { roomUpdated: jest.fn() };

  const group = {
    id: 'r1',
    type: 'group',
    members: [
      { user_id: 'alice', role: 'admin' },
      { user_id: 'bob', role: 'member' },
    ],
  };
  const privateRoom = { ...group, type: 'private' };
  // Erreur que PostgreSQL renvoie quand une contrainte UNIQUE est violée
  const duplicate = new QueryFailedError('INSERT', [], Object.assign(new Error(), { code: '23505' }));

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RoomService,
        { provide: getRepositoryToken(Room), useValue: rooms },
        { provide: getRepositoryToken(RoomMember), useValue: members },
        { provide: UserClient, useValue: userClient },
        { provide: RoomNotifier, useValue: notifier },
      ],
    }).compile();
    service = module.get(RoomService);
  });

  // message-service compte sur ces 3 réponses (200, 403, 404) pour protéger les messages
  it('un membre peut voir la room', async () => {
    rooms.findOne.mockResolvedValue(group);
    await expect(service.getRoomById('r1', 'alice')).resolves.toBe(group);
  });

  it('un non-membre est refusé', async () => {
    rooms.findOne.mockResolvedValue(group);
    await expect(service.getRoomById('r1', 'eve')).rejects.toThrow(ForbiddenException);
  });

  it("erreur 404 si la room n'existe pas", async () => {
    rooms.findOne.mockResolvedValue(null);
    await expect(service.getRoomById('r1', 'alice')).rejects.toThrow(NotFoundException);
  });

  it('ajouter un membre prévient tout le groupe, nouveau compris', async () => {
    rooms.findOne.mockResolvedValue(group);
    await service.addMember('r1', 'alice', { user_id: 'eve' }, 'Bearer x');
    expect(notifier.roomUpdated).toHaveBeenCalledWith('r1', ['alice', 'bob', 'eve']);
  });

  it('un ajout refusé ne prévient personne', async () => {
    rooms.findOne.mockResolvedValue(group);
    await expect(service.addMember('r1', 'bob', { user_id: 'eve' }, 'Bearer x')).rejects.toThrow(ForbiddenException);
    expect(notifier.roomUpdated).not.toHaveBeenCalled();
  });

  describe('chat privé', () => {
    const create = (other: string) => service.createRoom('alice', { type: 'private', members: [other] }, 'Bearer x');

    it('renvoie la conversation existante au lieu d’en créer une 2e', async () => {
      members.find.mockResolvedValue([{ room_id: 'r1' }]);
      rooms.findOne.mockResolvedValue(privateRoom);

      await expect(create('bob')).resolves.toBe(privateRoom);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('refuse un chat avec soi-même', async () => {
      await expect(create('alice')).rejects.toThrow(BadRequestException);
      expect(members.find).not.toHaveBeenCalled();
    });

    it('refuse un utilisateur inexistant', async () => {
      members.find.mockResolvedValue([]);
      userClient.assertUsersExist.mockRejectedValue(new BadRequestException());

      await expect(create('fantome')).rejects.toThrow(BadRequestException);
      expect(transaction).not.toHaveBeenCalled();
    });

    it('2 créations simultanées → renvoie la room créée par l’autre requête', async () => {
      members.find
        .mockResolvedValueOnce([]) // 1re recherche : rien
        .mockResolvedValueOnce([{ room_id: 'r1' }]); // 2e recherche : l'autre requête l'a créée
      transaction.mockRejectedValue(duplicate);
      rooms.findOne.mockResolvedValue(privateRoom);

      await expect(create('bob')).resolves.toBe(privateRoom);
    });
  });

  it('un groupe doit avoir un nom', async () => {
    await expect(service.createRoom('alice', { type: 'group', members: ['bob'] }, 'Bearer x')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('seul un admin peut ajouter un membre', async () => {
    rooms.findOne.mockResolvedValue(group);

    await expect(service.addMember('r1', 'bob', { user_id: 'eve' }, 'Bearer x')).rejects.toThrow(ForbiddenException);
    expect(members.save).not.toHaveBeenCalled();
  });

  it('refuse un membre déjà présent', async () => {
    rooms.findOne.mockResolvedValue(group);
    members.save.mockRejectedValue(duplicate);

    await expect(service.addMember('r1', 'alice', { user_id: 'bob' }, 'Bearer x')).rejects.toThrow(ConflictException);
  });
});
