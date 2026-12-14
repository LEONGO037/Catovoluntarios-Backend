import { MigrationInterface, QueryRunner } from 'typeorm';

export class GuiaEntrevistaYMultiProyectos1795392000019 implements MigrationInterface {
  name = 'GuiaEntrevistaYMultiProyectos1795392000019';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "entrevistas" ADD COLUMN IF NOT EXISTS "respuestas_guia" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrevistas" ADD COLUMN IF NOT EXISTS "religion" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrevistas" ADD COLUMN IF NOT EXISTS "proyectos_sugeridos_ids" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
    await queryRunner.query(
      `UPDATE "entrevistas"
          SET "proyectos_sugeridos_ids" = jsonb_build_array("proyecto_receptor_sugerido_id")
        WHERE "proyecto_receptor_sugerido_id" IS NOT NULL
          AND "proyectos_sugeridos_ids" = '[]'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "entrevistas" DROP COLUMN IF EXISTS "proyectos_sugeridos_ids"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrevistas" DROP COLUMN IF EXISTS "religion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "entrevistas" DROP COLUMN IF EXISTS "respuestas_guia"`,
    );
  }
}
