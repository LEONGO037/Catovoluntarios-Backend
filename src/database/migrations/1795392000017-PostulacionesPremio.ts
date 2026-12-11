import { MigrationInterface, QueryRunner } from 'typeorm';

export class PostulacionesPremio1795392000017 implements MigrationInterface {
  name = 'PostulacionesPremio1795392000017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "postulaciones_premio" (
        "id" SERIAL PRIMARY KEY,
        "id_usuario" INT NOT NULL REFERENCES "usuarios"("id") ON DELETE CASCADE,
        "proyecto_id" INT NOT NULL REFERENCES "proyectos_receptores"("id") ON DELETE CASCADE,
        "semestre" VARCHAR(20) NOT NULL,
        "postulado_por_id" INT NOT NULL REFERENCES "usuarios"("id") ON DELETE CASCADE,
        "estado" VARCHAR(20) NOT NULL DEFAULT 'POSTULADO',
        "observacion" TEXT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_postulaciones_premio_usuario_semestre" UNIQUE ("id_usuario", "semestre")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "postulaciones_premio"`);
  }
}
