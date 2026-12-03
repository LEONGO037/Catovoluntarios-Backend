import { MigrationInterface, QueryRunner } from 'typeorm';

export class Modulo01UbicacionYPasswordInicial1795392000011 implements MigrationInterface {
  name = 'Modulo01UbicacionYPasswordInicial1795392000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "semestres"
      ADD COLUMN IF NOT EXISTS "ubicacion_finalizada" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "usuarios"
      ADD COLUMN IF NOT EXISTS "debe_cambiar_password" boolean NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "usuarios"
      ADD COLUMN IF NOT EXISTS "direccion" character varying(255)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usuarios"
      DROP COLUMN IF EXISTS "direccion"
    `);

    await queryRunner.query(`
      ALTER TABLE "usuarios"
      DROP COLUMN IF EXISTS "debe_cambiar_password"
    `);

    await queryRunner.query(`
      ALTER TABLE "semestres"
      DROP COLUMN IF EXISTS "ubicacion_finalizada"
    `);
  }
}
