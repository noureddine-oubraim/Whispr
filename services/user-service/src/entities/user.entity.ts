import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  username: string;

  @Column({ unique: true })
  email: string;

  @Column()
  password_hash: string;

  @Column({ nullable: true })
  avatar_url: string;

  // ⚠️ Garder cette entité IDENTIQUE à celle de auth-service : les deux services utilisent
  //    la même table, et "synchronize" supprime les colonnes absentes de l'entité.
  // nullable → les comptes déjà créés n'ont pas encore de valeur
  // length → même limite que dans UpdateProfileDto
  @Column({ nullable: true, length: 50 })
  display_name: string;

  @Column({ nullable: true, length: 150 })
  bio: string;

  @CreateDateColumn()
  created_at: Date;
}