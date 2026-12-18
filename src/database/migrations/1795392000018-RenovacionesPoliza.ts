import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenovacionesPoliza1795392000018 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE documentos_voluntario DROP CONSTRAINT IF EXISTS uq_doc_usuario_semestre_tipo');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn('documentos_voluntario', 'semestre_id')) {
      await queryRunner.query(`ALTER TABLE documentos_voluntario
        ADD CONSTRAINT uq_doc_usuario_semestre_tipo UNIQUE (user_id, semestre_id, tipo_documento)`);
    }
  }
}
