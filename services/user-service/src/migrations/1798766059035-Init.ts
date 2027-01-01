import { MigrationInterface, QueryRunner } from 'typeorm';

// Point de départ : les tables telles qu'elles étaient quand on a quitté "synchronize: true"
export class Init1798766059035 implements MigrationInterface {
    name = 'Init1798766059035'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Base créée avant les migrations (par "synchronize") : les tables existent déjà, rien à faire
        if (await queryRunner.hasTable('users')) return;

        // Fournit uuid_generate_v4(), qui fabrique les ids
        await queryRunner.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
        await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "username" character varying NOT NULL,
                "email" character varying NOT NULL,
                "password_hash" character varying NOT NULL,
                "avatar_url" character varying,
                "display_name" character varying(50),
                "bio" character varying(150),
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_fe0bb3f6520ee0469504521e710" UNIQUE ("username"),
                CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"),
                CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
            )
        `);
    }

    // 🔒 Annuler la toute première migration supprimerait les tables et TOUTES les données : on l'interdit
    public down(): Promise<void> {
        return Promise.reject(new Error('La migration de départ ne peut pas être annulée'));
    }

}
