import { MigrationInterface, QueryRunner } from 'typeorm';

export class BorradorYJustificacionInformeProyecto1795392000020 implements MigrationInterface {
  name = 'BorradorYJustificacionInformeProyecto1795392000020';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ADD COLUMN IF NOT EXISTS "estado" character varying(20) NOT NULL DEFAULT 'SIN_ENVIAR'`,
    );
    await queryRunner.query(
      `UPDATE "evaluaciones_proyectos_receptores" SET "estado" = 'ENVIADO' WHERE "estado" = 'SIN_ENVIAR'`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ADD COLUMN IF NOT EXISTS "justificacion_continuidad" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ALTER COLUMN "cupos_solicitados_proximo_semestre" DROP DEFAULT, ALTER COLUMN "cupos_solicitados_proximo_semestre" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ALTER COLUMN "bloque4_observaciones_sugerencias_libres" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "evaluaciones_proyectos_receptores" SET "bloque4_observaciones_sugerencias_libres" = '' WHERE "bloque4_observaciones_sugerencias_libres" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ALTER COLUMN "bloque4_observaciones_sugerencias_libres" SET NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE "evaluaciones_proyectos_receptores" SET "cupos_solicitados_proximo_semestre" = 0 WHERE "cupos_solicitados_proximo_semestre" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" ALTER COLUMN "cupos_solicitados_proximo_semestre" SET DEFAULT 20, ALTER COLUMN "cupos_solicitados_proximo_semestre" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" DROP COLUMN IF EXISTS "justificacion_continuidad"`,
    );
    await queryRunner.query(
      `ALTER TABLE "evaluaciones_proyectos_receptores" DROP COLUMN IF EXISTS "estado"`,
    );
  }
}
