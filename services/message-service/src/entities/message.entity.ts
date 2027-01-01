import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

// 📘 Notion — Entity : classe qui représente une table (1 propriété = 1 colonne).
//    À ne pas confondre avec le DTO : Entity = ce qu'on STOCKE, DTO = ce qu'on REÇOIT.
@Entity('messages')
// 📘 Notion — Index : comme l'index d'un livre, la base va droit aux bonnes lignes au lieu de lire
//    toute la table. Celui-ci sert à l'historique : "messages de CETTE room, triés par date".
//    Prix à payer : chaque écriture est un peu plus lente, donc on n'indexe pas tout.
@Index(['room_id', 'created_at'])
export class Message {
  // 📘 Notion — UUID : identifiant aléatoire, très difficile à deviner (contrairement à 1, 2, 3...).
  //    Mais ce n'est PAS une protection : il faut quand même vérifier les droits.
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // ID de la room où le message a été envoyé
  // 📘 Notion — Clé étrangère : lien vérifié par la base entre 2 tables. Ici il n'y en a pas,
  //    car les rooms appartiennent à room-service : c'est au code de vérifier que la room existe.
  // Type uuid : 16 octets au lieu de 36 en texte, et la base refuse un id mal formé
  @Column('uuid')
  room_id: string;

  // ID du user qui a envoyé le message
  @Column('uuid')
  sender_id: string;

  // Contenu texte du message (null si c'est une image/fichier)
  @Column({ type: 'varchar', nullable: true })
  content: string | null;

  // Type du message: texte, image, fichier, audio
  @Column({ type: 'enum', enum: ['text', 'image', 'file', 'audio'], default: 'text' })
  type: 'text' | 'image' | 'file' | 'audio';

  // URL du média si type != text
  @Column({ type: 'varchar', nullable: true })
  media_url: string | null;

  // ID du message auquel on répond (reply feature)
  @Column({ type: 'uuid', nullable: true })
  reply_to_id: string;

  @CreateDateColumn()
  created_at: Date;

  // Date de modification : null tant que le message n'a jamais été modifié
  @Column({ type: 'timestamp', nullable: true })
  edited_at: Date | null;

  // 📘 Notion — Soft delete : on garde la ligne et on note QUAND elle a été supprimée, au lieu de faire
  //    DELETE. Ainsi les réponses à ce message ne pointent pas vers rien.
  // null = pas supprimé. À la suppression, content et media_url sont vraiment effacés
  @Column({ type: 'timestamp', nullable: true })
  deleted_at: Date | null;
}