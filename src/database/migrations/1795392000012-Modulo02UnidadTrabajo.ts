import { MigrationInterface, QueryRunner } from 'typeorm';

export class Modulo02UnidadTrabajo1795392000012 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE postulaciones
        ADD COLUMN IF NOT EXISTS unidad_trabajo VARCHAR(150)
    `);

    await queryRunner.query(`
      ALTER TABLE postulaciones
        ALTER COLUMN carrera DROP NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE postulaciones
        DROP COLUMN IF EXISTS unidad_trabajo
    `);
  }
}
