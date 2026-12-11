import { MigrationInterface, QueryRunner } from 'typeorm';

export class InsigniasPerladasPremios1795392000018 implements MigrationInterface {
  name = 'InsigniasPerladasPremios1795392000018';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "premios_historicos"
        ADD COLUMN IF NOT EXISTS "puesto" SMALLINT NULL,
        ADD COLUMN IF NOT EXISTS "insignia_codigo" VARCHAR(30) NOT NULL DEFAULT 'DISTINCION',
        ADD COLUMN IF NOT EXISTS "insignia_version" SMALLINT NOT NULL DEFAULT 1;

      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'ck_premios_historicos_puesto'
        ) THEN
          ALTER TABLE "premios_historicos"
            ADD CONSTRAINT "ck_premios_historicos_puesto"
            CHECK ("puesto" IS NULL OR "puesto" BETWEEN 1 AND 3);
        END IF;
      END $$;

      CREATE INDEX IF NOT EXISTS "idx_premios_historicos_usuario_semestre"
        ON "premios_historicos" ("id_usuario", "semestre");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "idx_premios_historicos_usuario_semestre";
      ALTER TABLE "premios_historicos"
        DROP CONSTRAINT IF EXISTS "ck_premios_historicos_puesto",
        DROP COLUMN IF EXISTS "puesto",
        DROP COLUMN IF EXISTS "insignia_codigo",
        DROP COLUMN IF EXISTS "insignia_version";
    `);
  }
}
