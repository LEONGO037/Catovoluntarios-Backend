import { MigrationInterface, QueryRunner } from 'typeorm';

export class Modulo01GestionesYConvocatoria1795392000009 implements MigrationInterface {
  name = 'Modulo01GestionesYConvocatoria1795392000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "semestres" (
        "id" SERIAL NOT NULL,
        "codigo" character varying(20),
        "nombre" character varying(100) NOT NULL,
        "fecha_inicio" date NOT NULL,
        "fecha_fin" date NOT NULL,
        "fecha_inicio_convocatoria" date,
        "fecha_fin_convocatoria" date,
        "convocatoria_activa" boolean NOT NULL DEFAULT false,
        "activo" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_semestres" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "codigo" character varying(20)`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "fecha_inicio_convocatoria" date`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "fecha_fin_convocatoria" date`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "convocatoria_activa" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);
    await queryRunner.query(`ALTER TABLE "semestres" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);

    await queryRunner.query(`
      UPDATE "semestres"
      SET "codigo" = COALESCE(
        SUBSTRING("nombre" FROM '([12]/[0-9]{4})'),
        CONCAT('1/', EXTRACT(YEAR FROM "fecha_inicio")::int)
      )
      WHERE "codigo" IS NULL
    `);

    await queryRunner.query(`ALTER TABLE "semestres" ALTER COLUMN "codigo" SET NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_semestres_codigo" ON "semestres" ("codigo")`);

    await queryRunner.query(`
      INSERT INTO "semestres" (
        "codigo",
        "nombre",
        "fecha_inicio",
        "fecha_fin",
        "fecha_inicio_convocatoria",
        "fecha_fin_convocatoria",
        "convocatoria_activa",
        "activo"
      )
      SELECT
        '2/2026',
        'Gestión Semestre 2/2026',
        '2026-08-01',
        '2026-12-20',
        '2026-07-15',
        '2026-12-15',
        TRUE,
        TRUE
      WHERE NOT EXISTS (
        SELECT 1 FROM "semestres" WHERE "codigo" = '2/2026'
      )
    `);

    await queryRunner.query(`
      UPDATE "semestres"
      SET
        "fecha_inicio_convocatoria" = COALESCE("fecha_inicio_convocatoria", '2026-07-15'),
        "fecha_fin_convocatoria" = COALESCE("fecha_fin_convocatoria", '2026-12-15'),
        "convocatoria_activa" = TRUE,
        "activo" = TRUE
      WHERE "codigo" = '2/2026'
        AND "fecha_inicio_convocatoria" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_semestres_codigo"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "updated_at"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "created_at"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "convocatoria_activa"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "fecha_fin_convocatoria"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "fecha_inicio_convocatoria"`);
    await queryRunner.query(`ALTER TABLE "semestres" DROP COLUMN IF EXISTS "codigo"`);
  }
}
