import { MigrationInterface, QueryRunner } from 'typeorm';

/** Tablas con `semestre DEFAULT '2/2026'`: sin default, el código debe indicar la gestión. */
const TABLAS_CON_SEMESTRE = [
  'postulaciones',
  'asignaciones_ubicacion',
  'proyectos_receptores',
  'documentos_voluntario',
  'sesiones_induccion',
  'actividades_emergentes',
  'conciliaciones_mensuales_supervisor',
  'certificados_fundacion',
  'evaluaciones_proyectos_receptores',
  'premios_historicos',
  'historial_reasignaciones',
  'notificaciones_movimiento',
];

/** Columnas con datos de relleno ficticios: pasan a NULL sin default. [tabla, columna, default anterior, era NOT NULL] */
const COLUMNAS_RELLENO: [string, string, string, boolean][] = [
  ['instituciones', 'macrodistrito_zona', 'Centro', true],
  ['instituciones', 'nombre_supervisor_centro', 'Supervisor Asignado', true],
  ['instituciones', 'telefono_contacto', '70000000', true],
  ['instituciones', 'correo', 'centro@pastoral.ucb.edu.bo', false],
  ['proyectos_receptores', 'macrodistrito_zona', 'Centro', true],
  ['proyectos_receptores', 'supervisor_nombre', 'Supervisor Asignado', true],
  ['proyectos_receptores', 'supervisor_telefono', '70000000', true],
  ['proyectos_receptores', 'correo', 'centro@pastoral.ucb.edu.bo', false],
  ['proyectos_receptores', 'poblacion_objetivo', 'General', true],
  [
    'proyectos_receptores',
    'actividades_semestre_actual',
    'Apoyo y acompañamiento',
    true,
  ],
];

/**
 * Preparación para reemplazar funciones mockeadas (auditoría 2026-12-11):
 *  1. certificados_fundacion.calificacion_institucion (1–5): evaluación de la institución
 *     al voluntario, usada por el ranking de Base Madre (antes fija en 0).
 *  2. parametros_sistema: configuración editable (firmante del certificado, carta para
 *     menores, WhatsApp, contacto, meta semanal), antes fija en el código.
 *  3. Elimina defaults ficticios ('2/2026', 'Centro', 'Supervisor Asignado', '70000000'…).
 * Ya incluida en src/database/final-design/DatabaseFinalDesign.sql.
 */
export class ParametrosYCalificacionInstitucion1795392000018 implements MigrationInterface {
  name = 'ParametrosYCalificacionInstitucion1795392000018';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "certificados_fundacion" ADD COLUMN "calificacion_institucion" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "certificados_fundacion" ADD CONSTRAINT "chk_certificado_calificacion_institucion" CHECK (calificacion_institucion BETWEEN 1 AND 5)`,
    );

    await queryRunner.query(
      `CREATE TABLE "parametros_sistema" ("clave" character varying(80) NOT NULL, "valor" text NOT NULL, "descripcion" character varying(255), "actualizado_por_id" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_9cd9a22e7d21f6f4de0f6b3c812" PRIMARY KEY ("clave"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "parametros_sistema" ADD CONSTRAINT "FK_44696a50f2a91112f57e891b49c" FOREIGN KEY ("actualizado_por_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    for (const tabla of TABLAS_CON_SEMESTRE) {
      await queryRunner.query(
        `ALTER TABLE "${tabla}" ALTER COLUMN "semestre" DROP DEFAULT`,
      );
    }
    for (const [tabla, columna] of COLUMNAS_RELLENO) {
      await queryRunner.query(
        `ALTER TABLE "${tabla}" ALTER COLUMN "${columna}" DROP DEFAULT, ALTER COLUMN "${columna}" DROP NOT NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [tabla, columna, valor, noNulo] of COLUMNAS_RELLENO) {
      await queryRunner.query(
        `ALTER TABLE "${tabla}" ALTER COLUMN "${columna}" SET DEFAULT '${valor}'`,
      );
      if (noNulo) {
        await queryRunner.query(
          `UPDATE "${tabla}" SET "${columna}" = '${valor}' WHERE "${columna}" IS NULL`,
        );
        await queryRunner.query(
          `ALTER TABLE "${tabla}" ALTER COLUMN "${columna}" SET NOT NULL`,
        );
      }
    }
    for (const tabla of TABLAS_CON_SEMESTRE) {
      await queryRunner.query(
        `ALTER TABLE "${tabla}" ALTER COLUMN "semestre" SET DEFAULT '2/2026'`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "parametros_sistema" DROP CONSTRAINT "FK_44696a50f2a91112f57e891b49c"`,
    );
    await queryRunner.query(`DROP TABLE "parametros_sistema"`);
    await queryRunner.query(
      `ALTER TABLE "certificados_fundacion" DROP CONSTRAINT "chk_certificado_calificacion_institucion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "certificados_fundacion" DROP COLUMN "calificacion_institucion"`,
    );
  }
}
