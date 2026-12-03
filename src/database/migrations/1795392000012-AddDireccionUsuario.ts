import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDireccionUsuario1795392000012 implements MigrationInterface {
  name = 'AddDireccionUsuario1795392000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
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
  }
}
