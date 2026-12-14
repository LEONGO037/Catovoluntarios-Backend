/**
 * PRUEBA DE INTEGRACIÓN — estructura añadida para reemplazar funciones mockeadas
 * (auditoría 2026-12-11). Solo SQL sobre la BD desechable; cada caso corre en una
 * transacción con ROLLBACK, así no deja datos para la otra suite.
 */
import { psql } from './pg-local';

/** Ejecuta las sentencias dentro de BEGIN … ROLLBACK y devuelve la salida. */
const enTransaccion = (sql: string): string =>
  psql({ sql: `BEGIN;\n${sql}\nROLLBACK;` }).trim();
const falla = (sql: string): string => {
  try {
    enTransaccion(sql);
  } catch (e) {
    return String((e as { stderr?: Buffer }).stderr ?? e);
  }
  throw new Error(`Se esperaba un error de la BD y la sentencia pasó:\n${sql}`);
};

const USUARIO = `INSERT INTO usuarios (ci, email, password_hash, nombres, primer_apellido, rol) VALUES ('9990001', 'diseno@prueba.local', 'x', 'D', 'P', 'ADMIN_PASTORAL') RETURNING id`;

describe('Diseño de BD: parámetros, calificación institucional y defaults ficticios', () => {
  describe('parametros_sistema', () => {
    it('guarda, actualiza (upsert) y lee un parámetro', () => {
      const salida = enTransaccion(`
        INSERT INTO parametros_sistema (clave, valor) VALUES ('certificado.firmante_nombre', 'Uno');
        INSERT INTO parametros_sistema (clave, valor) VALUES ('certificado.firmante_nombre', 'Pbro. Prueba')
          ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = now();
        SELECT valor FROM parametros_sistema WHERE clave = 'certificado.firmante_nombre';`);
      expect(salida).toBe('Pbro. Prueba');
    });

    it('la clave es única y el valor obligatorio', () => {
      expect(
        falla(
          `INSERT INTO parametros_sistema (clave, valor) VALUES ('a', '1'), ('a', '2');`,
        ),
      ).toMatch(/duplicate key|llave duplicada/);
      expect(
        falla(`INSERT INTO parametros_sistema (clave) VALUES ('b');`),
      ).toMatch(/null value|valor nulo/);
    });

    it('si se borra el usuario que lo actualizó, el parámetro queda (ON DELETE SET NULL)', () => {
      const salida = enTransaccion(`
        WITH u AS (${USUARIO})
        INSERT INTO parametros_sistema (clave, valor, actualizado_por_id) SELECT 'asistencia.meta_semanal_horas', '4', id FROM u;
        DELETE FROM usuarios WHERE email = 'diseno@prueba.local';
        SELECT coalesce(actualizado_por_id::text, 'null') FROM parametros_sistema WHERE clave = 'asistencia.meta_semanal_horas';`);
      expect(salida).toBe('null');
    });
  });

  describe('certificados_fundacion.calificacion_institucion', () => {
    const certificado = (nota: string) => `
      WITH u AS (${USUARIO}),
           p AS (INSERT INTO proyectos_receptores (semestre, nombre_proyecto, monto_pasaje_por_dia) VALUES ('2/2026', 'P diseño', 10) RETURNING id)
      INSERT INTO certificados_fundacion (id_proyecto, id_usuario, semestre, url_pdf, nombre_archivo, calificacion_institucion)
      SELECT p.id, u.id, '2/2026', 'memoria://c.pdf', 'c.pdf', ${nota} FROM u, p RETURNING coalesce(calificacion_institucion::text, 'null');`;

    it.each(['1', '5', 'NULL'])('acepta %s', (nota) => {
      expect(enTransaccion(certificado(nota))).toBe(
        nota === 'NULL' ? 'null' : nota,
      );
    });

    it.each(['0', '6'])('rechaza %s (CHECK 1–5)', (nota) => {
      expect(falla(certificado(nota))).toMatch(
        /chk_certificado_calificacion_institucion/,
      );
    });
  });

  describe('sin defaults ficticios', () => {
    it('un proyecto sin semestre se rechaza (ya no cae en 2/2026)', () => {
      expect(
        falla(
          `INSERT INTO proyectos_receptores (nombre_proyecto, monto_pasaje_por_dia) VALUES ('Sin gestión', 10);`,
        ),
      ).toMatch(/semestre/);
    });

    it('sin datos de contacto quedan en NULL, no "Supervisor Asignado" / "70000000"', () => {
      const salida = enTransaccion(`
        INSERT INTO instituciones (nombre) VALUES ('Inst. diseño');
        INSERT INTO proyectos_receptores (semestre, nombre_proyecto, monto_pasaje_por_dia) VALUES ('2/2026', 'P diseño', 10);
        SELECT concat_ws('|', coalesce(nombre_supervisor_centro, 'null'), coalesce(telefono_contacto, 'null'), coalesce(correo, 'null'), coalesce(macrodistrito_zona, 'null')) FROM instituciones WHERE nombre = 'Inst. diseño';
        SELECT concat_ws('|', coalesce(supervisor_nombre, 'null'), coalesce(supervisor_telefono, 'null'), coalesce(poblacion_objetivo, 'null'), coalesce(actividades_semestre_actual, 'null')) FROM proyectos_receptores WHERE nombre_proyecto = 'P diseño';`);
      expect(salida.split('\n')).toEqual([
        'null|null|null|null',
        'null|null|null|null',
      ]);
    });

    it("ninguna columna del esquema conserva el default '2/2026'", () => {
      expect(
        psql({
          sql: `SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND column_default LIKE '%2/2026%';`,
        }).trim(),
      ).toBe('0');
    });
  });
});
