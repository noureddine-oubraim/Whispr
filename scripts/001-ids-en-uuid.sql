-- 📘 Notion — Migration : script qui fait évoluer la structure de la base SANS perdre les données.
-- ⚠️ Avec "synchronize: true", TypeORM ne convertit pas une colonne : il la SUPPRIME puis la recrée.
--    On convertit donc nous-mêmes, AVANT de redémarrer les services.
--
-- 📘 Notion — Transaction : tout réussit, ou rien n'est modifié (ex : si un id n'est pas un uuid).
-- Relancer ce script est sans danger. "IF EXISTS" : ne fait rien si la table n'existe pas encore.
BEGIN;

ALTER TABLE IF EXISTS room_members
  ALTER COLUMN user_id TYPE uuid USING user_id::uuid;

ALTER TABLE IF EXISTS messages
  ALTER COLUMN room_id     TYPE uuid USING room_id::uuid,
  ALTER COLUMN sender_id   TYPE uuid USING sender_id::uuid,
  ALTER COLUMN reply_to_id TYPE uuid USING reply_to_id::uuid;

ALTER TABLE IF EXISTS message_status
  ALTER COLUMN message_id TYPE uuid USING message_id::uuid,
  ALTER COLUMN user_id    TYPE uuid USING user_id::uuid;

COMMIT;
