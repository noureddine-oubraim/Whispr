import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { CreateRoomDto } from './dto/create-room.dto';
import { AddMemberDto } from './dto/add-member.dto';
import { UserClient } from './user.client';
import { RoomNotifier } from './room.notifier';
import { isUniqueViolation } from './utils/unique-violation';

@Injectable()
export class RoomService {
  constructor(
    @InjectRepository(Room)
    private roomRepository: Repository<Room>,

    @InjectRepository(RoomMember)
    private memberRepository: Repository<RoomMember>,

    // Demande à user-service si les utilisateurs existent
    private userClient: UserClient,

    // Prévient les membres en direct (temps réel)
    private notifier: RoomNotifier,
  ) {}

  // ─── CRÉER UNE ROOM ─────────────────────────────────────────
  async createRoom(userId: string, dto: CreateRoomDto, authorization: string) {
    return dto.type === 'private'
      ? this.createPrivateRoom(userId, dto, authorization)
      : this.createGroup(userId, dto, authorization);
  }

  // ─── CHAT PRIVÉ ─────────────────────────────────────────────
  private async createPrivateRoom(userId: string, dto: CreateRoomDto, authorization: string) {
    if (dto.members.length !== 1) {
      throw new BadRequestException('Un chat privé nécessite exactement 1 autre membre');
    }
    const otherId = dto.members[0];

    // Sans ce contrôle, la recherche ci-dessous renvoyait une conversation avec quelqu'un d'autre
    if (otherId === userId) {
      throw new BadRequestException('Impossible de créer un chat privé avec soi-même');
    }

    // Évite de créer 2 fois la même conversation
    const existing = await this.findPrivateRoom(userId, otherId);
    if (existing) return existing;

    await this.userClient.assertUsersExist([otherId], authorization);

    // Clé identique pour (Alice, Bob) et (Bob, Alice), grâce au tri
    const private_key = [userId, otherId].sort().join(':');

    try {
      // Chat privé → pas d'admin
      const roomId = await this.saveRoom({ type: 'private', private_key }, [
        { user_id: userId, role: 'member' },
        { user_id: otherId, role: 'member' },
      ]);
      return await this.getRoomById(roomId, userId);
    } catch (error) {
      // Race condition : l'autre requête a créé la room juste avant → on renvoie la sienne
      if (!isUniqueViolation(error)) throw error;
      const created = await this.findPrivateRoom(userId, otherId);
      if (!created) throw error;
      return created;
    }
  }

  // ─── GROUPE ─────────────────────────────────────────────────
  private async createGroup(userId: string, dto: CreateRoomDto, authorization: string) {
    if (!dto.name) throw new BadRequestException('Un groupe doit avoir un nom');

    // Le créateur est ajouté comme admin : on l'enlève de la liste s'il s'y trouve
    const others = dto.members.filter((id) => id !== userId);
    await this.userClient.assertUsersExist(others, authorization);

    const roomId = await this.saveRoom({ type: 'group', name: dto.name }, [
      { user_id: userId, role: 'admin' },
      ...others.map((id) => ({ user_id: id, role: 'member' as const })),
    ]);
    this.notifier.roomUpdated(roomId, [userId, ...others]); // Le groupe apparaît chez eux sans F5
    return this.getRoomById(roomId, userId);
  }

  // ─── ENREGISTRER LA ROOM ET SES MEMBRES ─────────────────────
  // 📘 Notion — Transaction : tout réussit ou tout est annulé.
  //    Sans elle, une panne au milieu laisserait une room sans membres.
  private async saveRoom(
    data: Pick<Room, 'type'> & Partial<Pick<Room, 'name' | 'private_key'>>,
    members: Pick<RoomMember, 'user_id' | 'role'>[],
  ): Promise<string> {
    return this.roomRepository.manager.transaction(async (manager) => {
      const room = await manager.save(manager.create(Room, data));
      await manager.save(members.map((m) => manager.create(RoomMember, { ...m, room_id: room.id })));
      return room.id;
    });
  }

  // ─── RÉCUPÉRER TOUTES LES ROOMS D'UN USER ───────────────────
  async getUserRooms(userId: string) {
    // Cherche toutes les rooms où le user est membre
    const memberships = await this.memberRepository.find({
      where: { user_id: userId },
      relations: { room: { members: true } },
    });

    return memberships.map((m) => m.room);
  }

  // ─── RÉCUPÉRER UNE ROOM PAR ID ──────────────────────────────
  async getRoomById(roomId: string, userId: string) {
    const room = await this.roomRepository.findOne({
      where: { id: roomId },
      relations: { members: true },
    });

    if (!room) throw new NotFoundException('Room introuvable');

    // Vérifie que le user est bien membre de cette room
    const isMember = room.members.some((m) => m.user_id === userId);
    if (!isMember) throw new ForbiddenException('Accès refusé');

    return room;
  }

  // ─── AJOUTER UN MEMBRE À UN GROUPE ──────────────────────────
  async addMember(roomId: string, userId: string, dto: AddMemberDto, authorization: string) {
    const room = await this.getRoomById(roomId, userId);

    // Seuls les groupes acceptent de nouveaux membres
    if (room.type === 'private') {
      throw new BadRequestException("Impossible d'ajouter un membre à un chat privé");
    }

    // Vérifie que le user est admin du groupe
    const me = room.members.find((m) => m.user_id === userId);
    if (me?.role !== 'admin') throw new ForbiddenException('Seul un admin peut ajouter des membres');

    await this.userClient.assertUsersExist([dto.user_id], authorization);

    try {
      await this.memberRepository.save({
        room_id: roomId,
        user_id: dto.user_id,
        role: 'member',
      });
    } catch (error) {
      // La contrainte UNIQUE de la base refuse les doublons
      if (isUniqueViolation(error)) throw new ConflictException('Déjà membre du groupe');
      throw error;
    }

    // Les anciens membres voient le nouveau, et le nouveau voit le groupe
    this.notifier.roomUpdated(roomId, [...room.members.map((m) => m.user_id), dto.user_id]);

    return { message: 'Membre ajouté avec succès' };
  }

  // ─── TROUVER UN CHAT PRIVÉ EXISTANT ─────────────────────────
  private async findPrivateRoom(userId1: string, userId2: string) {
    // Cherche une room privée où les 2 users sont membres
    const member1Rooms = await this.memberRepository.find({
      where: { user_id: userId1 },
    });

    for (const m of member1Rooms) {
      const room = await this.roomRepository.findOne({
        where: { id: m.room_id, type: 'private' },
        relations: { members: true },
      });
      if (room && room.members.some((m) => m.user_id === userId2)) {
        return room;
      }
    }
    return null;
  }
}
