import { MigrationInterface, QueryRunner } from 'typeorm';

// Point de départ : les tables telles qu'elles étaient quand on a quitté "synchronize: true"
export class Init1798766074022 implements MigrationInterface {
    name = 'Init1798766074022'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Base créée avant les migrations (par "synchronize") : les tables existent déjà, rien à faire
        if (await queryRunner.hasTable('messages')) return;

        // Fournit uuid_generate_v4(), qui fabrique les ids
        await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
        await queryRunner.query(`
            CREATE TYPE "public"."messages_type_enum" AS ENUM('text', 'image', 'file', 'audio')
        `);
        await queryRunner.query(`
            CREATE TABLE "messages" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "room_id" uuid NOT NULL,
                "sender_id" uuid NOT NULL,
                "content" character varying,
                "type" "public"."messages_type_enum" NOT NULL DEFAULT 'text',
                "media_url" character varying,
                "reply_to_id" uuid,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                "edited_at" TIMESTAMP,
                CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE INDEX "IDX_9567685b5f7232c895fc29375e" ON "messages" ("room_id", "created_at")
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."message_status_status_enum" AS ENUM('delivered', 'read')
        `);
        await queryRunner.query(`
            CREATE TABLE "message_status" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "message_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "status" "public"."message_status_status_enum" NOT NULL DEFAULT 'delivered',
                "timestamp" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_758651259f9427ebf95e063c0f1" UNIQUE ("message_id", "user_id"),
                CONSTRAINT "PK_fd8b82470959145fdf427784046" PRIMARY KEY ("id")
            )
        `);
    }

    // 🔒 Annuler la toute première migration supprimerait les tables et TOUTES les données : on l'interdit
    public down(): Promise<void> {
        return Promise.reject(new Error('La migration de départ ne peut pas être annulée'));
    }

}
