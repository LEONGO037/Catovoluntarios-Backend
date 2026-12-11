import { MigrationInterface, QueryRunner } from 'typeorm';

export class Modulo07CierreSemestral1795392000014 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE TABLE IF NOT EXISTS solicitudes_certificados (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    semestre VARCHAR(20) NOT NULL,
    proyecto_id INT NOT NULL REFERENCES proyectos_receptores(id) ON DELETE RESTRICT,
    estado VARCHAR(12) NOT NULL DEFAULT 'SOLICITADO',
    certificado_pdf_url VARCHAR(1000),
    fecha_solicitud TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_emision TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_solicitud_certificado_estado CHECK (
        (estado = 'SOLICITADO' AND certificado_pdf_url IS NULL AND fecha_emision IS NULL)
        OR (estado = 'EMITIDO' AND certificado_pdf_url IS NOT NULL AND fecha_emision IS NOT NULL)
    ),
    CONSTRAINT uq_solicitud_certificado UNIQUE (usuario_id, semestre, proyecto_id)
);
CREATE INDEX IF NOT EXISTS idx_solicitudes_certificados_gestion ON solicitudes_certificados (semestre, estado);
    `);
    await queryRunner.query(`
      ALTER TABLE evaluaciones_proyectos_receptores
        ALTER COLUMN calificacion_grupo DROP NOT NULL,
        ALTER COLUMN calificacion_grupo DROP DEFAULT,
        ALTER COLUMN calificacion_catolider DROP NOT NULL,
        ALTER COLUMN calificacion_catolider DROP DEFAULT;
      CREATE INDEX IF NOT EXISTS idx_evaluaciones_proyecto_gestion
        ON evaluaciones_proyectos_receptores (proyecto_id, semestre);
    `);
    if (await queryRunner.hasColumn('evaluaciones_proyectos_receptores', 'semestre_id')) {
      await queryRunner.query(`
        UPDATE evaluaciones_proyectos_receptores evaluacion
        SET semestre = gestion.codigo
        FROM semestres gestion
        WHERE evaluacion.semestre_id = gestion.id
          AND gestion.codigo IS NOT NULL;
      `);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_evaluaciones_proyecto_gestion;
      ALTER TABLE evaluaciones_proyectos_receptores
        ALTER COLUMN calificacion_grupo SET DEFAULT 5,
        ALTER COLUMN calificacion_catolider SET DEFAULT 5;
      DROP TABLE IF EXISTS solicitudes_certificados;
    `);
  }
}
