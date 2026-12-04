import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * M03 — Entrevista inicial sin Catolíder fijo y nueva evaluación psicológica.
 *
 * - entrevistas: `ficha_finalizada_en` (borrador + "Finalizar Entrevista"). Las
 *   fichas que ya tenían dictamen quedan finalizadas.
 * - evaluaciones_psicologicas: se retira la exigencia E-SRE de poblaciones (sin
 *   borrar columnas ni datos) y se agregan metadatos del informe Word/PDF y del alta.
 * - dias_psicologia: los 2 días psicológicos de cada gestión.
 * - citas_psicologia: postulante Apto asignado a uno de esos días.
 *
 * No se renombran columnas ni valores de enum: Ubicación (P-14) los lee tal cual.
 * Idempotente (IF NOT EXISTS), como las migraciones M03 anteriores.
 */
export class M03EntrevistaSinCatoliderYPsicologia1795392000014 implements MigrationInterface {
  name = 'M03EntrevistaSinCatoliderYPsicologia1795392000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ---- entrevistas ----
    await queryRunner.query(`
      ALTER TABLE "entrevistas"
      ADD COLUMN IF NOT EXISTS "ficha_finalizada_en" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      UPDATE "entrevistas"
         SET "ficha_finalizada_en" = now()
       WHERE "dictamen" IS NOT NULL AND "ficha_finalizada_en" IS NULL
    `);

    // ---- evaluaciones_psicologicas ----
    await queryRunner.query(`
      ALTER TABLE "evaluaciones_psicologicas"
      DROP CONSTRAINT IF EXISTS "chk_eval_poblaciones_minimo"
    `);
    await queryRunner.query(`
      ALTER TABLE "evaluaciones_psicologicas"
      ALTER COLUMN "poblaciones_sugeridas" SET DEFAULT '{}'
    `);
    await queryRunner.query(`
      ALTER TABLE "evaluaciones_psicologicas"
        ADD COLUMN IF NOT EXISTS "informe_nombre_original" VARCHAR(255),
        ADD COLUMN IF NOT EXISTS "informe_mime" VARCHAR(100),
        ADD COLUMN IF NOT EXISTS "dictaminado_en" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN IF NOT EXISTS "alta_notificada_en" TIMESTAMP WITH TIME ZONE
    `);
    await queryRunner.query(`
      UPDATE "evaluaciones_psicologicas"
         SET "informe_mime" = 'application/pdf'
       WHERE "informe_mime" IS NULL
    `);
    // Quienes ya fueron habilitados con el flujo anterior no deben recibir otra clave temporal.
    await queryRunner.query(`
      UPDATE "evaluaciones_psicologicas" ep
         SET "alta_notificada_en" = now()
        FROM "postulaciones" p, "usuarios" u
       WHERE p.id = ep.postulacion_id
         AND u.id = p.user_id
         AND u.rol::text = 'VOLUNTARIO'
         AND ep.dictamen::text IN ('APROBADO', 'OBSERVADO')
         AND ep.alta_notificada_en IS NULL
    `);

    // ---- dias_psicologia ----
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "dias_psicologia" (
        "id" SERIAL PRIMARY KEY,
        "gestion" VARCHAR(20) NOT NULL REFERENCES "semestres"("codigo") ON UPDATE CASCADE,
        "numero" SMALLINT NOT NULL CHECK ("numero" IN (1, 2)),
        "fecha" DATE NOT NULL,
        "hora_inicio" TIME NOT NULL,
        "hora_fin" TIME NOT NULL,
        "creado_por" INT REFERENCES "usuarios"("id") ON DELETE SET NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "uq_dias_psicologia_gestion_numero" UNIQUE ("gestion", "numero"),
        CONSTRAINT "uq_dias_psicologia_gestion_fecha" UNIQUE ("gestion", "fecha"),
        CONSTRAINT "chk_dias_psicologia_horario" CHECK ("hora_fin" > "hora_inicio")
      )
    `);

    // ---- citas_psicologia ----
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "citas_psicologia" (
        "id" SERIAL PRIMARY KEY,
        "postulacion_id" INT UNIQUE NOT NULL REFERENCES "postulaciones"("id") ON DELETE CASCADE,
        "dia_psicologia_id" INT NOT NULL REFERENCES "dias_psicologia"("id") ON DELETE RESTRICT,
        "asignado_por" INT REFERENCES "usuarios"("id") ON DELETE SET NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_citas_psicologia_dia" ON "citas_psicologia" ("dia_psicologia_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_citas_psicologia_dia"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "citas_psicologia"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "dias_psicologia"`);

    await queryRunner.query(`
      ALTER TABLE "evaluaciones_psicologicas"
        DROP COLUMN IF EXISTS "alta_notificada_en",
        DROP COLUMN IF EXISTS "dictaminado_en",
        DROP COLUMN IF EXISTS "informe_mime",
        DROP COLUMN IF EXISTS "informe_nombre_original"
    `);
    await queryRunner.query(`
      ALTER TABLE "evaluaciones_psicologicas"
      ALTER COLUMN "poblaciones_sugeridas" DROP DEFAULT
    `);
    // NOT VALID: las evaluaciones nuevas pueden no tener poblaciones; no se inventan datos.
    await queryRunner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_eval_poblaciones_minimo') THEN
          ALTER TABLE "evaluaciones_psicologicas"
            ADD CONSTRAINT "chk_eval_poblaciones_minimo"
            CHECK (cardinality("poblaciones_sugeridas") >= 1) NOT VALID;
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "entrevistas" DROP COLUMN IF EXISTS "ficha_finalizada_en"
    `);
  }
}
