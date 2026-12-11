import { MigrationInterface, QueryRunner } from 'typeorm';

export class CredencialesEnviadasUsuario1795392000015
  implements MigrationInterface
{
  name = 'CredencialesEnviadasUsuario1795392000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usuarios"
      ADD COLUMN IF NOT EXISTS "credenciales_enviadas_en" TIMESTAMP WITH TIME ZONE NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usuarios"
      DROP COLUMN IF EXISTS "credenciales_enviadas_en"
    `);
  }
}
