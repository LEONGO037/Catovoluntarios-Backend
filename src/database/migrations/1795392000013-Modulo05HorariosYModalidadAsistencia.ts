import { MigrationInterface, QueryRunner } from 'typeorm';

export class Modulo05HorariosYModalidadAsistencia1795392000013 implements MigrationInterface {
  name = 'Modulo05HorariosYModalidadAsistencia1795392000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'modalidad_asistencia_enum') THEN
          CREATE TYPE "modalidad_asistencia_enum" AS ENUM ('DIGITAL', 'MANUAL');
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "proyectos_receptores"
      ADD COLUMN IF NOT EXISTS "horarios_disponibles" jsonb NOT NULL DEFAULT '[]'::jsonb
    `);

    await queryRunner.query(`
      ALTER TABLE "proyectos_receptores"
      ADD COLUMN IF NOT EXISTS "modalidad_asistencia" "modalidad_asistencia_enum" NOT NULL DEFAULT 'DIGITAL'
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'asignaciones_ubicacion_estado_enum') THEN
          ALTER TYPE "asignaciones_ubicacion_estado_enum" ADD VALUE IF NOT EXISTS 'Abandono';
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      ADD COLUMN IF NOT EXISTS "motivo_baja" text
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      ADD COLUMN IF NOT EXISTS "observaciones_baja" text
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      ADD COLUMN IF NOT EXISTS "fecha_baja" TIMESTAMP WITH TIME ZONE
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      ADD COLUMN IF NOT EXISTS "baja_registrada_por_id" integer REFERENCES "usuarios"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      DROP COLUMN IF EXISTS "baja_registrada_por_id"
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      DROP COLUMN IF EXISTS "fecha_baja"
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      DROP COLUMN IF EXISTS "observaciones_baja"
    `);

    await queryRunner.query(`
      ALTER TABLE "asignaciones_ubicacion"
      DROP COLUMN IF EXISTS "motivo_baja"
    `);

    await queryRunner.query(`
      ALTER TABLE "proyectos_receptores"
      DROP COLUMN IF EXISTS "modalidad_asistencia"
    `);

    await queryRunner.query(`
      ALTER TABLE "proyectos_receptores"
      DROP COLUMN IF EXISTS "horarios_disponibles"
    `);

    await queryRunner.query(`
      DROP TYPE IF EXISTS "modalidad_asistencia_enum"
    `);
  }
}
