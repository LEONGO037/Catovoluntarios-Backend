/**
 * Datos mínimos para arrancar el flujo, insertados ANTES de levantar la app
 * (así UsersService.seedDatosIniciales no crea sus 8 usuarios: ya hay un Catolíder).
 * Viven solo en el PostgreSQL desechable y se borran con él.
 */
import * as bcrypt from 'bcryptjs';
import { psql } from './pg-local';

/** Contraseña común de las cuentas de prueba. Solo existe en la BD desechable. */
export const PASSWORD_PRUEBA = 'Prueba-Integracion-2026';
export const GESTION = '2/2026';

export const CUENTAS = {
  admin: 'admin.it@prueba.local',
  catolider: 'catolider.it@prueba.local',
  receptor: 'receptor.it@prueba.local',
};

export interface DatosBase {
  semestreId: number;
  proyecto1: number;
  proyecto2: number;
  adminId: number;
  catoliderId: number;
  receptorId: number;
}

const uno = (sql: string): number =>
  Number(psql({ sql }).trim().split('\n')[0]);

export function cargarDatosBase(): DatosBase {
  const hash = bcrypt.hashSync(PASSWORD_PRUEBA, 10);
  const usuario = (
    email: string,
    rol: string,
    ci: string,
    nombres: string,
    extra = '',
  ) =>
    uno(`INSERT INTO usuarios (ci, email, password_hash, nombres, primer_apellido, rol, activo, debe_cambiar_password, credenciales_enviadas_en, semestre_ingreso${extra ? ', es_catolider_vigente, semestre_liderazgo' : ''})
         VALUES ('${ci}', '${email}', '${hash}', '${nombres}', 'Prueba', '${rol}', TRUE, FALSE, now(), '${GESTION}'${extra}) RETURNING id`);

  const semestreId =
    uno(`INSERT INTO semestres (codigo, nombre, fecha_inicio, fecha_fin, fecha_inicio_convocatoria, fecha_fin_convocatoria, convocatoria_activa, activo)
    VALUES ('${GESTION}', 'Gestión ${GESTION}', '2026-01-01', '2027-12-31', '2026-01-01', '2027-12-31', TRUE, TRUE) RETURNING id`);
  const adminId = usuario(CUENTAS.admin, 'ADMIN_PASTORAL', 'IT00001', 'Admin');
  const catoliderId = usuario(
    CUENTAS.catolider,
    'CATOLIDER',
    'IT00002',
    'Catolider',
    `, TRUE, '${GESTION}'`,
  );
  const receptorId = usuario(
    CUENTAS.receptor,
    'ENCARGADO_RECEPTOR',
    'IT00003',
    'Receptor',
  );

  const inst = uno(
    `INSERT INTO instituciones (nombre) VALUES ('Institución de prueba') RETURNING id`,
  );
  const proyecto = (
    nombre: string,
    tarifa: number,
    extra: string,
    valores: string,
  ) =>
    uno(`INSERT INTO proyectos_receptores (id_institucion, semestre, nombre_proyecto, direccion_exacta, supervisor_nombre, supervisor_telefono, poblacion_objetivo,
           actividades_semestre_actual, monto_pasaje_por_dia, cupo_maximo, horarios_disponibles${extra})
         VALUES (${inst}, '${GESTION}', '${nombre}', 'Calle Prueba 1', 'Receptor Prueba', '70000000', 'Adultos mayores', 'Acompañamiento', ${tarifa}, 10,
           '[{"dia":"Sábado","horaInicio":"09:00","horaFin":"13:00"}]'::jsonb${valores}) RETURNING id`);
  const proyecto1 = proyecto(
    'Proyecto IT 1',
    10,
    ', catolider_titular_id, usuario_supervisor_id',
    `, ${catoliderId}, ${receptorId}`,
  );
  const proyecto2 = proyecto('Proyecto IT 2', 15, '', '');

  psql({
    sql: `UPDATE usuarios SET proyecto_receptor_asignado_id = ${proyecto1} WHERE id IN (${catoliderId}, ${receptorId})`,
  });
  psql({
    sql: `INSERT INTO catolideres_semestre (user_id, semestre_id, proyecto_id) VALUES (${catoliderId}, ${semestreId}, ${proyecto1})`,
  });

  return { semestreId, proyecto1, proyecto2, adminId, catoliderId, receptorId };
}
