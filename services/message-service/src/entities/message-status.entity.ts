import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Unique } from 'typeorm';

// 📘 Notion — Relation plusieurs-à-plusieurs : un message est lu par plusieurs users, et un user
//    lit plusieurs messages. On utilise donc une table séparée (1 ligne = 1 user + 1 message).
@Entity('message_status')
@Unique(['message_id', 'user_id']) // Un seul statut par user et par message
export class MessageStatus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // ID du message concerné
  @Column('uuid')
  message_id: string;

  // ID du user qui a reçu/lu le message
  @Column('uuid')
  user_id: string;

  // Status: delivered (✅) ou read (✅✅)
  @Column({ type: 'enum', enum: ['delivered', 'read'], default: 'delivered' })
  status: 'delivered' | 'read';

  @CreateDateColumn()
  timestamp: Date;
}