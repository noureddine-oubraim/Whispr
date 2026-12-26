import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

// 📘 Notion — Entity : classe qui représente une table (1 propriété = 1 colonne).
//    À ne pas confondre avec le DTO : Entity = ce qu'on STOCKE, DTO = ce qu'on REÇOIT.
@Entity('messages')
export class Message {
  // 📘 Notion — UUID : identifiant aléatoire, très difficile à deviner (contrairement à 1, 2, 3...).
  //    Mais ce n'est PAS une protection : il faut quand même vérifier les droits.
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // ID de la room où le message a été envoyé
  // 📘 Notion — Clé étrangère : lien vérifié par la base entre 2 tables. Ici il n'y en a pas,
  //    car les rooms appartiennent à room-service : c'est au code de vérifier que la room existe.
  @Column()
  room_id: string;

  // ID du user qui a envoyé le message
  @Column()
  sender_id: string;

  // Contenu texte du message (null si c'est une image/fichier)
  @Column({ nullable: true })
  content: string;

  // Type du message: texte, image, fichier, audio
  @Column({ type: 'enum', enum: ['text', 'image', 'file', 'audio'], default: 'text' })
  type: 'text' | 'image' | 'file' | 'audio';

  // URL du média si type != text
  @Column({ nullable: true })
  media_url: string;

  // ID du message auquel on répond (reply feature)
  @Column({ nullable: true })
  reply_to_id: string;

  @CreateDateColumn()
  created_at: Date;

  // Date de modification : null tant que le message n'a jamais été modifié
  @Column({ type: 'timestamp', nullable: true })
  edited_at: Date | null;
}