import { MigrationInterface, QueryRunner } from 'typeorm';

// Point de départ : les tables telles qu'elles étaient quand on a quitté "synchronize: true"
export class Init1798766067716 implements MigrationInterface {
    name = 'Init1798766067716'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Base créée avant les migrations (par "synchronize") : les tables existent déjà, rien à faire
        if (await queryRunner.hasTable('rooms')) return;

        // Fournit uuid_generate_v4(), qui fabrique les ids
        await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
        await queryRunner.query(`
            CREATE TYPE "public"."room_members_role_enum" AS ENUM('admin', 'member')
        `);
        await queryRunner.query(`
            CREATE TABLE "room_members" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "room_id" uuid NOT NULL,
                "user_id" uuid NOT NULL,
                "role" "public"."room_members_role_enum" NOT NULL DEFAULT 'member',
                "joined_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_d4ea360161fd5ff21a94ae9d8a6" UNIQUE ("room_id", "user_id"),
                CONSTRAINT "PK_4493fab0433f741b7cf842e6038" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            CREATE TYPE "public"."rooms_type_enum" AS ENUM('private', 'group')
        `);
        await queryRunner.query(`
            CREATE TABLE "rooms" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "type" "public"."rooms_type_enum" NOT NULL,
                "name" character varying,
                "avatar_url" character varying,
                "private_key" character varying,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_bc4321d42721a82a239b3ea06ba" UNIQUE ("private_key"),
                CONSTRAINT "PK_0368a2d7c215f2d0458a54933f2" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "room_members"
            ADD CONSTRAINT "FK_e6cf45f179a524427ddf8bacd8e" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    }

    // 🔒 Annuler la toute première migration supprimerait les tables et TOUTES les données : on l'interdit
    public down(): Promise<void> {
        return Promise.reject(new Error('La migration de départ ne peut pas être annulée'));
    }

}
