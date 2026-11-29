import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * M03 (P-07) — Alinea los estados de cita con el documento de especificaciones:
 * PROGRAMADA, ASISTIO, NO_ASISTIO y REPROGRAMADA.
 *
 * 1. Renombra FALTO → NO_ASISTIO (las filas existentes conservan su estado).
 * 2. Retira CANCELADA, que ningún endpoint asigna. Si existiera alguna fila en
 *    CANCELADA la migración se detiene, para no convertir datos en silencio.
 * 3. Índice para las consultas de agenda por fecha y estado.
 *
 * Solo toca estado_cita_entrevista_enum y la tabla entrevistas (ambas de M03).
 * Idempotente: sobre una base creada con el init.sql actualizado no hace nada.
 */
export class M03EstadosCitaNoAsistio1795392000010 implements MigrationInterface {
  name = 'M03EstadosCitaNoAsistio1795392000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
           WHERE t.typname = 'estado_cita_entrevista_enum' AND e.enumlabel = 'FALTO'
        ) THEN
          ALTER TYPE estado_cita_entrevista_enum RENAME VALUE 'FALTO' TO 'NO_ASISTIO';
        END IF;
      END $$
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
           WHERE t.typname = 'estado_cita_entrevista_enum' AND e.enumlabel = 'CANCELADA'
        ) THEN
          IF EXISTS (SELECT 1 FROM entrevistas WHERE estado::text = 'CANCELADA') THEN
            RAISE EXCEPTION 'M03: existen entrevistas en estado CANCELADA. Revísalas antes de retirar ese estado.';
          END IF;
          ALTER TABLE entrevistas ALTER COLUMN estado DROP DEFAULT;
          ALTER TYPE estado_cita_entrevista_enum RENAME TO estado_cita_entrevista_enum_anterior;
          CREATE TYPE estado_cita_entrevista_enum AS ENUM ('PROGRAMADA', 'ASISTIO', 'NO_ASISTIO', 'REPROGRAMADA');
          ALTER TABLE entrevistas
            ALTER COLUMN estado TYPE estado_cita_entrevista_enum
            USING estado::text::estado_cita_entrevista_enum;
          ALTER TABLE entrevistas ALTER COLUMN estado SET DEFAULT 'PROGRAMADA';
          DROP TYPE estado_cita_entrevista_enum_anterior;
        END IF;
      END $$
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_entrevistas_fecha_estado
        ON entrevistas (fecha_hora_programada, estado)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_entrevistas_fecha_estado`);
    await queryRunner.query(`ALTER TYPE estado_cita_entrevista_enum ADD VALUE IF NOT EXISTS 'CANCELADA'`);
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
           WHERE t.typname = 'estado_cita_entrevista_enum' AND e.enumlabel = 'NO_ASISTIO'
        ) THEN
          ALTER TYPE estado_cita_entrevista_enum RENAME VALUE 'NO_ASISTIO' TO 'FALTO';
        END IF;
      END $$
    `);
  }
}
