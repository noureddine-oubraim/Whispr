import { MigrationInterface, QueryRunner } from 'typeorm';

// Ajoute la date de suppression d'un message (null = pas supprimé).
// Colonne nullable → ajout instantané, et les messages existants n'ont rien à changer
export class MessageDeletedAt1798766809303 implements MigrationInterface {
    name = 'MessageDeletedAt1798766809303'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "messages" ADD "deleted_at" TIMESTAMP');
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('ALTER TABLE "messages" DROP COLUMN "deleted_at"');
    }
}
