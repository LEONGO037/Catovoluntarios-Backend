import { MigrationInterface, QueryRunner } from 'typeorm';

export class CargoUsuario1795392000016 implements MigrationInterface {
  name = 'CargoUsuario1795392000016';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usuarios"
      ADD COLUMN IF NOT EXISTS "cargo" VARCHAR(100) NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usuarios"
      DROP COLUMN IF EXISTS "cargo"
    `);
  }
}
