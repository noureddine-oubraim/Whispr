import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { Room } from './room.entity';

@Entity('room_members')
@Unique(['room_id', 'user_id']) // Un user ne peut être qu'une seule fois dans une room
export class RoomMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Référence vers la room
  @ManyToOne(() => Room, room => room.members)
  @JoinColumn({ name: 'room_id' })
  room: Room;

  @Column()
  room_id: string;

  // ID du user membre (vient de la table users)
  @Column('uuid')
  user_id: string;

  // Rôle dans le groupe: admin ou membre simple
  @Column({ type: 'enum', enum: ['admin', 'member'], default: 'member' })
  role: 'admin' | 'member';

  @CreateDateColumn()
  joined_at: Date;
}