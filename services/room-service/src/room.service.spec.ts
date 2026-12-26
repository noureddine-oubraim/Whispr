import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { RoomService } from './room.service';

describe('RoomService', () => {
  let service: RoomService;
  // Faux repositories : un par table
  const rooms = { findOne: jest.fn(), create: jest.fn(), save: jest.fn() };
  const members = { findOne: jest.fn(), find: jest.fn(), save: jest.fn() };
  const group = { id: 'r1', type: 'group', members: [{ user_id: 'alice' }, { user_id: 'bob' }] };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RoomService,
        { provide: getRepositoryToken(Room), useValue: rooms },
        { provide: getRepositoryToken(RoomMember), useValue: members },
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

  it('erreur 404 si la room n\'existe pas', async () => {
    rooms.findOne.mockResolvedValue(null);
    await expect(service.getRoomById('r1', 'alice')).rejects.toThrow(NotFoundException);
  });

  it('ne crée pas une 2e conversation privée entre les mêmes users', async () => {
    const existing = { ...group, type: 'private' };
    members.find.mockResolvedValue([{ room_id: 'r1' }]);
    rooms.findOne.mockResolvedValue(existing);

    await expect(service.createRoom('alice', { type: 'private', members: ['bob'] })).resolves.toBe(existing);
    expect(rooms.save).not.toHaveBeenCalled();
  });

  it('un groupe doit avoir un nom', async () => {
    await expect(service.createRoom('alice', { type: 'group', members: ['bob'] })).rejects.toThrow(BadRequestException);
  });

  it('seul un admin peut ajouter un membre', async () => {
    rooms.findOne.mockResolvedValue(group);
    members.findOne.mockResolvedValue({ role: 'member' });

    await expect(service.addMember('r1', 'bob', { user_id: 'eve' })).rejects.toThrow(ForbiddenException);
    expect(members.save).not.toHaveBeenCalled();
  });
});
