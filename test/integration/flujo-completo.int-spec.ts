/**
 * PRUEBA DE INTEGRACIÓN — flujo completo de un Catovoluntario, con escrituras reales.
 *
 * App NestJS real + PostgreSQL desechable creado desde DatabaseFinalDesign.sql.
 * Los pasos dependen unos de otros y se ejecutan en orden: si uno falla, los
 * siguientes muestran en qué punto se rompió el flujo.
 *
 * Al terminar, global-teardown detiene el servidor y borra su carpeta: no queda
 * ningún dato (ni en esta máquina ni en Supabase).
 *
 * Ejecutar:  npm run test:integration
 */
import { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { App } from 'supertest/types';
import {
  crearApp,
  cliente,
  login,
  AlmacenEnMemoria,
  InformesEnMemoria,
} from './app-pruebas';
import {
  cargarDatosBase,
  CUENTAS,
  DatosBase,
  GESTION,
  PASSWORD_PRUEBA,
} from './datos-base';
import { psql } from './pg-local';

/** Próximo día hábil (lun-vie) a las 12:00 hora de Bolivia, al menos mañana. */
function proximaFranja(): string {
  const d = new Date(Date.now() - 4 * 3600_000); // "ahora" en -04:00
  do d.setUTCDate(d.getUTCDate() + 1);
  while ([0, 6].includes(d.getUTCDay()));
  return `${d.toISOString().slice(0, 10)}T12:00:00-04:00`;
}

const valor = (sql: string): string => psql({ sql }).trim();

/** Fecha de hoy en Bolivia (YYYY-MM-DD). */
const hoy = (): string =>
  new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);

describe('Flujo completo de un Catovoluntario (integración)', () => {
  let app: INestApplication<App>;
  let almacen: AlmacenEnMemoria;
  let informes: InformesEnMemoria;
  let base: DatosBase;
  const tokens: Record<string, string> = {};
  const estado: {
    postulacionId?: number;
    usuarioId?: number;
    entrevistaId?: number;
    asignacionId?: number;
  } = {};

  beforeAll(async () => {
    base = cargarDatosBase();
    ({ app, almacen, informes } = await crearApp());
    for (const [clave, email] of Object.entries(CUENTAS))
      tokens[clave] = await login(app, email, PASSWORD_PRUEBA);
  });

  afterAll(async () => {
    await app?.close();
  });

  const como = (clave: string) => cliente(app, tokens[clave]);

  // ---------------------------------------------------------------------------
  describe('1. Postulación pública', () => {
    it('un estudiante se postula desde el formulario público', async () => {
      const r = await cliente(app)
        .post('/postulaciones')
        .send({
          tipoRelacionUcb: 'Estudiante Regular',
          nombres: 'Lucía',
          primerApellido: 'Integración',
          tipoDocumento: 'CI',
          ci: '7770001',
          fechaNacimiento: '2004-05-10',
          edad: 22,
          celular: '70077701',
          correoElectronico: 'lucia.integracion@prueba.local',
          carrera: 'Psicología',
          zonaResidencia: 'Sopocachi',
          numeroMaterias: 5,
          actividadesExtracurriculares: 1,
          experienciaVoluntariadoPrevia: false,
          habilidadesDestacadas: ['Música'],
          conocimientoComputacion: true,
          tresPalabrasPersonalidad: ['Empática', 'Puntual', 'Alegre'],
          poblacionesInteres: ['Adultos mayores'],
          compromisoAceptado: true,
        });
      expect([200, 201]).toContain(r.status);
      const id = Number(
        valor(`SELECT id FROM postulaciones WHERE ci = '7770001'`),
      );
      expect(id).toBeGreaterThan(0);
      estado.postulacionId = id;
      estado.usuarioId = Number(
        valor(`SELECT user_id FROM postulaciones WHERE id = ${id}`),
      );
      expect(
        valor(`SELECT estado_postulacion FROM postulaciones WHERE id = ${id}`),
      ).toBe('PENDIENTE');
      expect(valor(`SELECT semestre FROM postulaciones WHERE id = ${id}`)).toBe(
        GESTION,
      );
    });

    it('la misma persona no puede postularse dos veces en la gestión', async () => {
      const r = await cliente(app)
        .post('/postulaciones')
        .send({
          tipoRelacionUcb: 'Estudiante Regular',
          nombres: 'Lucía',
          primerApellido: 'Integración',
          ci: '7770001',
          fechaNacimiento: '2004-05-10',
          edad: 22,
          celular: '70077701',
          correoElectronico: 'lucia.integracion@prueba.local',
          carrera: 'Psicología',
          zonaResidencia: 'Sopocachi',
          numeroMaterias: 5,
          actividadesExtracurriculares: 1,
          experienciaVoluntariadoPrevia: false,
          habilidadesDestacadas: [],
          conocimientoComputacion: true,
          tresPalabrasPersonalidad: ['a', 'b', 'c'],
          poblacionesInteres: ['Adultos mayores'],
          compromisoAceptado: true,
        });
      expect(r.status).toBe(409);
      expect(
        valor(`SELECT count(*) FROM postulaciones WHERE ci = '7770001'`),
      ).toBe('1');
    });

    it('Pastoral la habilita para entrevista', async () => {
      const r = await como('admin')
        .patch(`/postulaciones/${estado.postulacionId}/estado`)
        .send({ estado: 'APTO_ENTREVISTA' });
      expect(r.status).toBe(200);
      expect(
        valor(
          `SELECT estado_postulacion FROM postulaciones WHERE id = ${estado.postulacionId}`,
        ),
      ).toBe('APTO_ENTREVISTA');
    });
  });

  // ---------------------------------------------------------------------------
  describe('2. Entrevista (M03, tablas definidas por SQL)', () => {
    it('rechaza agendar en el pasado', async () => {
      const r = await como('catolider').post('/entrevistas/agendar').send({
        fechaHora: '2026-01-05T12:00:00-04:00',
        postulacionId: estado.postulacionId,
      });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toMatch(/pas[oó]/i);
      expect(
        valor(
          `SELECT count(*) FROM entrevistas WHERE postulacion_id = ${estado.postulacionId}`,
        ),
      ).toBe('0');
    });

    it('el Catolíder agenda la entrevista en una franja futura', async () => {
      const r = await como('catolider').post('/entrevistas/agendar').send({
        fechaHora: proximaFranja(),
        postulacionId: estado.postulacionId,
      });
      expect(r.status).toBe(201);
      estado.entrevistaId = Number(
        valor(
          `SELECT id FROM entrevistas WHERE postulacion_id = ${estado.postulacionId}`,
        ),
      );
      expect(
        valor(
          `SELECT estado FROM entrevistas WHERE id = ${estado.entrevistaId}`,
        ),
      ).toBe('PROGRAMADA');
    });

    it('agendar deja el aviso CITA_AGENDADA en la campana de la postulante', () => {
      expect(
        valor(
          `SELECT count(*) FROM notificaciones_sistema n
             JOIN postulaciones p ON p.user_id = n.user_id
            WHERE p.id = ${estado.postulacionId} AND n.tipo = 'CITA_AGENDADA'
              AND n.enlace_destino = '/entrevistas' AND n.semestre = '${GESTION}'`,
        ),
      ).toBe('1');
    });

    it('el Catolíder abre la ficha, la llena y la finaliza con dictamen RECOMENDADO', async () => {
      const abrir = await como('catolider').post(
        `/entrevistas/${estado.entrevistaId}/entrevistar`,
      );
      expect(abrir.status).toBe(200);
      const fin = await como('catolider')
        .post(`/entrevistas/${estado.entrevistaId}/finalizar`)
        .send({
          aperturaReligiosaEscala: 8,
          proyectoReceptorSugeridoId: base.proyecto1,
          dictamen: 'RECOMENDADO',
          observacionesMotivacion: 'Muy motivada',
          observacionesCompromiso: 'Disponible los sábados',
          observacionesTrabajoEquipo: 'Colaborativa',
          observacionesRecomendaciones: 'Adultos mayores',
          manejoTransporte: 'Minibús',
          tiempoSemanal: '4 horas',
          horariosDisponibles: [
            { dia: 'SABADO', horaInicio: '09:00', horaFin: '13:00' },
          ],
        });
      expect(fin.status).toBe(200);
      expect(
        valor(
          `SELECT dictamen FROM entrevistas WHERE id = ${estado.entrevistaId}`,
        ),
      ).toBe('RECOMENDADO');
      expect(
        valor(
          `SELECT ficha_finalizada_en IS NOT NULL FROM entrevistas WHERE id = ${estado.entrevistaId}`,
        ),
      ).toBe('t');
    });

    it('una ficha finalizada ya no se puede modificar', async () => {
      const r = await como('catolider')
        .post(`/entrevistas/${estado.entrevistaId}/ficha`)
        .send({ observacionesMotivacion: 'cambio' });
      expect(r.status).toBe(409);
    });
  });

  it('el almacén en memoria no recibió nada todavía', () => {
    expect(almacen.archivos.size).toBe(0);
  });

  // ---------------------------------------------------------------------------
  describe('3. Evaluación psicológica y alta como Catovoluntario', () => {
    let diaId = 0;

    it('Pastoral programa el día psicológico 1', async () => {
      const r = await como('admin')
        .put('/psicologia/dias/1')
        .send({
          fecha: proximaFranja().slice(0, 10),
          horaInicio: '08:30',
          horaFin: '12:30',
        });
      expect(r.status).toBe(200);
      diaId = Number(
        valor(
          `SELECT id FROM dias_psicologia WHERE gestion = '${GESTION}' AND numero = 1`,
        ),
      );
      expect(diaId).toBeGreaterThan(0);
    });

    it('rechaza un día con hora de fin anterior al inicio', async () => {
      const r = await como('admin')
        .put('/psicologia/dias/2')
        .send({ fecha: '2026-12-30', horaInicio: '12:00', horaFin: '09:00' });
      expect(r.status).toBe(400);
    });

    it('cita a la postulante Apta', async () => {
      const r = await como('catolider')
        .post(`/psicologia/dias/${diaId}/citas`)
        .send({ postulacionId: estado.postulacionId });
      expect(r.status).toBe(200);
      expect(
        valor(
          `SELECT dia_psicologia_id FROM citas_psicologia WHERE postulacion_id = ${estado.postulacionId}`,
        ),
      ).toBe(String(diaId));
    });

    it('sin informe adjunto no se puede registrar el primer dictamen', async () => {
      const r = await como('admin')
        .put(`/psicologia/evaluacion/${estado.postulacionId}`)
        .field('dictamen', 'APROBADO');
      expect(r.status).toBe(400);
    });

    it('con informe PDF y dictamen APROBADO la cuenta pasa a VOLUNTARIO', async () => {
      const pdf = Buffer.from(
        '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n',
      );
      const r = await como('admin')
        .put(`/psicologia/evaluacion/${estado.postulacionId}`)
        .field('dictamen', 'APROBADO')
        .attach('informe', pdf, {
          filename: 'informe.pdf',
          contentType: 'application/pdf',
        });
      expect(r.status).toBe(200);
      expect(
        valor(
          `SELECT dictamen FROM evaluaciones_psicologicas WHERE postulacion_id = ${estado.postulacionId}`,
        ),
      ).toBe('APROBADO');
      expect(
        valor(`SELECT rol FROM usuarios WHERE id = ${estado.usuarioId}`),
      ).toBe('VOLUNTARIO');
      expect(
        valor(
          `SELECT debe_cambiar_password FROM usuarios WHERE id = ${estado.usuarioId}`,
        ),
      ).toBe('t');
      expect(informes.archivos.size).toBe(1); // el informe quedó en memoria, no en ./uploads-private
    });
  });

  // ---------------------------------------------------------------------------
  describe('4. Primer ingreso: cambio obligatorio de contraseña', () => {
    const temporal = 'Temporal-Prueba-2026';
    const definitiva = 'Definitiva#Prueba2026';

    beforeAll(async () => {
      // La clave temporal real solo viaja por correo (simulado): se fija una conocida.
      const hash = await bcrypt.hash(temporal, 4);
      psql({
        sql: `UPDATE usuarios SET password_hash = '${hash}' WHERE id = ${estado.usuarioId}`,
      });
      tokens.voluntario = await login(
        app,
        'lucia.integracion@prueba.local',
        temporal,
      );
    });

    it('rechaza una contraseña nueva que no cumple la política', async () => {
      const r = await como('voluntario')
        .post('/auth/cambiar-password-inicial')
        .send({ passwordActual: temporal, nuevaPassword: 'corta1' });
      expect(r.status).toBe(400);
      expect(
        valor(
          `SELECT debe_cambiar_password FROM usuarios WHERE id = ${estado.usuarioId}`,
        ),
      ).toBe('t');
    });

    it('acepta una contraseña robusta y apaga la bandera', async () => {
      const r = await como('voluntario')
        .post('/auth/cambiar-password-inicial')
        .send({ passwordActual: temporal, nuevaPassword: definitiva });
      expect([200, 201]).toContain(r.status);
      expect(
        valor(
          `SELECT debe_cambiar_password FROM usuarios WHERE id = ${estado.usuarioId}`,
        ),
      ).toBe('f');
      await expect(
        login(app, 'lucia.integracion@prueba.local', temporal),
      ).rejects.toThrow();
      tokens.voluntario = await login(
        app,
        'lucia.integracion@prueba.local',
        definitiva,
      );
    });
  });

  // ---------------------------------------------------------------------------
  describe('5. Ubicación en proyecto receptor', () => {
    it('RF-07: rechaza póliza o inducción enviadas por el cliente (antes habilitaba campo sin requisitos)', async () => {
      const r = await como('admin').post('/ubicacion/asignar').send({
        id_usuario: estado.usuarioId,
        id_proyecto: base.proyecto1,
        semestre: GESTION,
        condicion: 'NUEVO',
        horario_comprometido: 'Sábados 09:00-13:00',
        poliza_validada: true,
        induccion_completada: true,
      });
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toMatch(
        /poliza_validada|induccion_completada/,
      );
      expect(
        valor(
          `SELECT count(*) FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId}`,
        ),
      ).toBe('0');
    });

    it('Pastoral asigna a la voluntaria al proyecto 1', async () => {
      const r = await como('admin').post('/ubicacion/asignar').send({
        id_usuario: estado.usuarioId,
        id_proyecto: base.proyecto1,
        semestre: GESTION,
        condicion: 'NUEVO',
        horario_comprometido: 'Sábados 09:00-13:00',
      });
      expect([200, 201]).toContain(r.status);
      estado.asignacionId = Number(
        valor(
          `SELECT id FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId} AND activo`,
        ),
      );
      expect(estado.asignacionId).toBeGreaterThan(0);
      expect(
        valor(
          `SELECT habilitado_campo FROM asignaciones_ubicacion WHERE id = ${estado.asignacionId}`,
        ),
      ).toBe('f');
    });

    it('RF-07: sin póliza ni inducción no puede registrar asistencia', async () => {
      const r = await como('voluntario').post('/asistencia/marcar').send({
        fecha: hoy(),
        horaIngreso: '09:00',
        horaSalida: '12:00',
        tareasRealizadas: 'Acompañamiento',
      });
      expect(r.status).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
      expect(
        valor(
          `SELECT count(*) FROM registros_asistencia WHERE id_asignacion = ${estado.asignacionId}`,
        ),
      ).toBe('0');
    });
  });

  // ---------------------------------------------------------------------------
  describe('6. Póliza e inducción → habilitación de campo', () => {
    let documentoId = 0;

    it('la voluntaria sube su póliza APC-7083 y la envía a revisión', async () => {
      const up = await como('voluntario')
        .post('/documentos/upload')
        .field('tipoDocumento', 'POLIZA_ACCIDENTES_APC7083')
        .field('numeroPoliza', 'APC-7083-0001')
        .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
          filename: 'poliza.pdf',
          contentType: 'application/pdf',
        });
      expect([200, 201]).toContain(up.status);
      documentoId = Number(
        valor(
          `SELECT id FROM documentos_voluntario WHERE user_id = ${estado.usuarioId} ORDER BY id DESC LIMIT 1`,
        ),
      );
      const env = await como('voluntario')
        .post('/documentos/enviar-revision')
        .send({ documentoIds: [documentoId] });
      expect([200, 201]).toContain(env.status);
      expect(
        valor(
          `SELECT enviado_revision_en IS NOT NULL FROM documentos_voluntario WHERE id = ${documentoId}`,
        ),
      ).toBe('t');
    });

    it('Pastoral aprueba la póliza: poliza_validada = true, aún sin habilitación', async () => {
      const r = await como('admin')
        .patch(`/documentos/${documentoId}/validar`)
        .send({ estado: 'APROBADO' });
      expect(r.status).toBe(200);
      expect(
        valor(
          `SELECT poliza_validada || '/' || habilitado_campo FROM asignaciones_ubicacion WHERE id = ${estado.asignacionId}`,
        ),
      ).toBe('true/false');
    });

    it('asistencia a la inducción completa la habilitación (trigger)', async () => {
      const ses = await como('admin')
        .post('/documentos/induccion/sesiones')
        .send({
          titulo: 'Inducción general',
          fechaHora: '2026-02-10T15:00:00-04:00',
          modalidad: 'PRESENCIAL',
          lugarEnlace: 'Auditorio',
        });
      expect([200, 201]).toContain(ses.status);
      const sesionId = Number(valor(`SELECT max(id) FROM sesiones_induccion`));
      const asis = await como('admin')
        .post('/documentos/induccion/asistencia')
        .send({
          userId: estado.usuarioId,
          asistencias: [{ sesionId, asistio: true }],
        });
      expect([200, 201]).toContain(asis.status);
      expect(
        valor(
          `SELECT induccion_completada || '/' || habilitado_campo FROM asignaciones_ubicacion WHERE id = ${estado.asignacionId}`,
        ),
      ).toBe('true/true');
    });
  });

  // ---------------------------------------------------------------------------
  describe('7. Asistencia, aprobación y pasajes (RF-17)', () => {
    let registroId = 0;

    it('rechaza registrar una fecha futura', async () => {
      const r = await como('voluntario').post('/asistencia/marcar').send({
        fecha: '2027-06-01',
        horaIngreso: '09:00',
        horaSalida: '12:00',
        tareasRealizadas: 'x',
      });
      expect(r.status).toBe(400);
    });

    it('la voluntaria habilitada registra su jornada', async () => {
      const r = await como('voluntario').post('/asistencia/marcar').send({
        fecha: hoy(),
        horaIngreso: '09:00',
        horaSalida: '12:00',
        tareasRealizadas: 'Acompañamiento a adultos mayores',
      });
      expect([200, 201]).toContain(r.status);
      registroId = Number(
        valor(
          `SELECT id FROM registros_asistencia WHERE id_asignacion = ${estado.asignacionId}`,
        ),
      );
      expect(
        Number(
          valor(
            `SELECT horas_calculadas FROM registros_asistencia WHERE id = ${registroId}`,
          ),
        ),
      ).toBe(3);
    });

    it('rechazar sin observaciones no se permite', async () => {
      const r = await como('receptor')
        .patch(`/asistencia/${registroId}/aprobar`)
        .send({ aprobado: false });
      expect(r.status).toBe(400);
    });

    it('el Encargado Receptor aprueba la jornada', async () => {
      const r = await como('receptor')
        .patch(`/asistencia/${registroId}/aprobar`)
        .send({ aprobado: true });
      expect(r.status).toBe(200);
      expect(
        valor(
          `SELECT aprobado_por_catolider_id FROM registros_asistencia WHERE id = ${registroId}`,
        ),
      ).toBe(String(base.receptorId));
    });

    it('la conciliación mensual liquida días × tarifa fija del proyecto', async () => {
      const [anio, mes] = hoy().split('-').map(Number);
      const r = await como('admin')
        .post('/asistencia/conciliar')
        .send({ proyectoId: base.proyecto1, mes, anio });
      expect([200, 201]).toContain(r.status);
      const fila = valor(
        `SELECT dias_presenciales_asistidos || '|' || tarifa_diaria_aplicada || '|' || monto_total_reponer FROM liquidaciones_pasajes WHERE id_asignacion = ${estado.asignacionId}`,
      );
      const [dias, tarifa, monto] = fila.split('|').map(Number);
      expect(dias).toBe(1);
      expect(tarifa).toBe(10);
      expect(monto).toBe(dias * tarifa);
      expect(
        valor(
          `SELECT estado_aprobacion FROM registros_asistencia WHERE id = ${registroId}`,
        ),
      ).toBe('CONCILIADO_PASTORAL');
    });
  });

  // ---------------------------------------------------------------------------
  describe('8. Semáforo y certificado de cierre', () => {
    it('el Catolíder registra el semáforo mensual', async () => {
      const r = await como('catolider')
        .post('/semaforos/reporte-mensual')
        .send({
          idAsignacion: estado.asignacionId,
          mes: 'Diciembre',
          anio: 2026,
          colorSemaforo: 'Verde',
          observacionesDesempeno: 'Puntual y comprometida',
        });
      expect([200, 201]).toContain(r.status);
      expect(
        valor(
          `SELECT color_semaforo FROM reportes_semaforo WHERE id_asignacion = ${estado.asignacionId}`,
        ),
      ).toMatch(/verde/i);
    });

    it('la voluntaria solicita su certificado y Pastoral sube el PDF firmado', async () => {
      const sol = await como('voluntario')
        .post('/semaforos/mis-certificados/solicitar')
        .send({});
      expect([200, 201]).toContain(sol.status);
      const solicitudId = Number(
        valor(
          `SELECT id FROM solicitudes_certificados WHERE usuario_id = ${estado.usuarioId}`,
        ),
      );
      const sub = await como('admin')
        .post(`/semaforos/certificados/${solicitudId}/subir-pdf`)
        .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n'), {
          filename: 'certificado.pdf',
          contentType: 'application/pdf',
        });
      expect([200, 201]).toContain(sub.status);
      expect(
        valor(
          `SELECT certificado_pdf_url IS NOT NULL FROM solicitudes_certificados WHERE id = ${solicitudId}`,
        ),
      ).toBe('t');
    });
  });

  // ---------------------------------------------------------------------------
  describe('9. Traslado entre proyectos (RF-13)', () => {
    const traslado = (excepcional: boolean) => ({
      id_asignacion_origen: estado.asignacionId,
      id_proyecto_destino: base.proyecto2,
      motivo_traslado: 'CRUCE_MATERIAS_UNIVERSITARIAS',
      fecha_efectiva: new Date().toISOString(),
      observaciones: 'Cambio de horario universitario',
      ...(excepcional ? { traslado_excepcional: true } : {}),
    });

    it('pasadas las primeras 4 semanas del semestre, un traslado normal se rechaza', async () => {
      const r = await como('admin')
        .post('/ubicacion/reasignar')
        .send(traslado(false));
      expect(r.status).toBe(400);
      expect(JSON.stringify(r.body)).toMatch(/RF-13/);
      expect(
        valor(
          `SELECT count(*) FROM historial_reasignaciones WHERE id_usuario = ${estado.usuarioId}`,
        ),
      ).toBe('0');
    });

    it('un traslado excepcional procede y queda en el historial', async () => {
      const r = await como('admin')
        .post('/ubicacion/reasignar')
        .send(traslado(true));
      expect([200, 201]).toContain(r.status);
      expect(
        valor(
          `SELECT id_proyecto_origen || '>' || id_proyecto_destino FROM historial_reasignaciones WHERE id_usuario = ${estado.usuarioId}`,
        ),
      ).toBe(`${base.proyecto1}>${base.proyecto2}`);
      expect(
        valor(
          `SELECT observaciones FROM historial_reasignaciones WHERE id_usuario = ${estado.usuarioId}`,
        ),
      ).toMatch(/Traslado excepcional/);
      expect(
        valor(
          `SELECT id_proyecto FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId} AND activo`,
        ),
      ).toBe(String(base.proyecto2));
    });
  });

  // ---------------------------------------------------------------------------
  describe('10. Base Madre con datos reales (RF-20, RF-21)', () => {
    interface ItemBaseMadre {
      id: number;
      carrera: string;
      horasTotalesHistoricas: number;
      nivelCalculado: string;
      estado: string;
      semestresActivos: string;
    }
    interface RespuestaBaseMadre {
      kpis: {
        gestionActiva: string;
        periodo: string | null;
        proyectosEnConvenio: number;
      };
      voluntarios: ItemBaseMadre[];
    }
    const baseMadre = async () =>
      (await como('admin').get('/base-madre')).body as RespuestaBaseMadre;
    const asignacionActiva = () =>
      valor(
        `SELECT id FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId} AND activo`,
      );

    it('lista solo voluntarios y Catolíderes, con sus horas validadas reales', async () => {
      const r = await baseMadre();
      const ids = r.voluntarios.map((v) => v.id);
      expect(ids).toContain(estado.usuarioId);
      expect(ids).not.toContain(base.adminId);
      expect(ids).not.toContain(base.receptorId);
      const lucia = r.voluntarios.find((v) => v.id === estado.usuarioId)!;
      expect(lucia.horasTotalesHistoricas).toBe(3); // la jornada de 09:00 a 12:00, conciliada
      expect(lucia.nivelCalculado).toBe('JUNIOR');
      expect(lucia.carrera).toBe('Psicología');
      expect(lucia.estado).toBe(`Activo ${GESTION}`);
      expect(lucia.semestresActivos).toBe(GESTION);
    });

    it('los KPI salen de la BD: gestión activa, periodo y proyectos en convenio', async () => {
      const { kpis } = await baseMadre();
      expect(kpis.gestionActiva).toBe(GESTION);
      expect(kpis.periodo).toBe(GESTION);
      expect(kpis.proyectosEnConvenio).toBe(
        Number(
          valor(
            `SELECT count(*) FROM proyectos_receptores WHERE activo AND semestre = '${GESTION}'`,
          ),
        ),
      );
    });

    it('una jornada sin aprobar no suma horas', async () => {
      psql({
        sql: `INSERT INTO registros_asistencia (id_asignacion, fecha, hora_ingreso, hora_salida, horas_calculadas, estado_aprobacion)
              VALUES (${asignacionActiva()}, CURRENT_DATE - 1, '09:00', '19:00', 10, 'REGISTRADO')`,
      });
      const lucia = (await baseMadre()).voluntarios.find(
        (v) => v.id === estado.usuarioId,
      )!;
      expect(lucia.horasTotalesHistoricas).toBe(3);
    });

    it('"Recalcular niveles" guarda horas y nivel en perfiles_voluntario y reporta los cambios', async () => {
      const primero = await como('admin').post(
        '/base-madre/recalcular-niveles',
      );
      expect(primero.status).toBe(201);
      const resumen = primero.body as { nuevos: number; cambiosNivel: number };
      expect(resumen.nuevos).toBeGreaterThanOrEqual(1);
      expect(resumen.cambiosNivel).toBe(0);
      expect(
        valor(
          `SELECT horas_totales_historicas || '/' || nivel FROM perfiles_voluntario WHERE user_id = ${estado.usuarioId}`,
        ),
      ).toBe('3.00/JUNIOR');

      // 40 horas aprobadas más: debe subir a PRO (trigger tr_set_nivel_voluntario).
      psql({
        sql: `INSERT INTO registros_asistencia (id_asignacion, fecha, hora_ingreso, hora_salida, horas_calculadas, estado_aprobacion)
              VALUES (${asignacionActiva()}, CURRENT_DATE - 2, '08:00', '12:00', 40, 'APROBADO_CATOLIDER')`,
      });
      const segundo = await como('admin').post(
        '/base-madre/recalcular-niveles',
      );
      expect(segundo.body).toMatchObject({ cambiosNivel: 1, nuevos: 0 });
      expect(
        valor(
          `SELECT nivel FROM perfiles_voluntario WHERE user_id = ${estado.usuarioId}`,
        ),
      ).toBe('PRO');
      const lucia = (await baseMadre()).voluntarios.find(
        (v) => v.id === estado.usuarioId,
      )!;
      expect(lucia.nivelCalculado).toBe('PRO');
    });

    it('solo Administración Pastoral puede recalcular', async () => {
      expect(
        (await como('catolider').post('/base-madre/recalcular-niveles')).status,
      ).toBe(403);
    });

    it('la calificación de la institución (1–5) llega al ranking; fuera de rango se rechaza', async () => {
      const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
      const subir = (nota: string) =>
        como('receptor')
          .post('/certificados/fundacion/upload')
          .field('proyectoId', String(base.proyecto1))
          .field('usuarioId', String(estado.usuarioId))
          .field('semestre', GESTION)
          .field('calificacionInstitucion', nota)
          .attach('file', pdf, {
            filename: 'fundacion.pdf',
            contentType: 'application/pdf',
          });

      expect((await subir('7')).status).toBe(400);
      expect([200, 201]).toContain((await subir('4')).status);
      expect(
        valor(
          `SELECT calificacion_institucion FROM certificados_fundacion WHERE id_usuario = ${estado.usuarioId}`,
        ),
      ).toBe('4');

      // El ranking incluye a quien tiene semáforo Morado en la gestión.
      const morado = await como('catolider')
        .post('/semaforos/reporte-mensual')
        .send({
          idAsignacion: Number(asignacionActiva()),
          mes: 'Noviembre',
          anio: 2026,
          colorSemaforo: 'Morado',
          observacionesDesempeno: 'Desempeño destacado',
        });
      expect([200, 201]).toContain(morado.status);
      const ranking = await como('admin').get(
        `/base-madre/ranking?semestre=${encodeURIComponent(GESTION)}`,
      );
      const item = (
        ranking.body as {
          rankingCompleto: {
            idUsuario: number;
            evaluacionInstitucion: number | null;
          }[];
        }
      ).rankingCompleto.find((c) => c.idUsuario === estado.usuarioId);
      expect(item?.evaluacionInstitucion).toBe(4);
    });
  });

  // ---------------------------------------------------------------------------
  describe('11. Alertas urgentes del dashboard', () => {
    interface Alerta {
      id: string;
      tipo: string;
      prioridad: string;
      enlace: string;
      descripcion: string;
    }
    const MESES = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const hoy = new Date();
    const alertas = async (clave = 'admin') => {
      const r = await como(clave).get('/dashboard/notificaciones-urgentes');
      expect(r.status).toBe(200);
      return r.body as Alerta[];
    };
    const asignacion = () =>
      valor(
        `SELECT id FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId} AND activo`,
      );

    it('un semáforo VERDE del mes no genera alerta; uno ROJO sí, con prioridad ALTA', async () => {
      const verde = valor(
        `INSERT INTO reportes_semaforo (id_asignacion, mes, anio, color_semaforo)
         VALUES (${asignacion()}, '${MESES[hoy.getMonth()]}', ${hoy.getFullYear()}, 'VERDE') RETURNING id`,
      );
      expect((await alertas()).map((a) => a.id)).not.toContain(
        `semaforo-${verde}`,
      );

      const rojo = valor(
        `INSERT INTO reportes_semaforo (id_asignacion, mes, anio, color_semaforo)
         VALUES (${asignacion()}, '${MESES[hoy.getMonth()].toUpperCase()}', ${hoy.getFullYear()}, 'ROJO') RETURNING id`,
      );
      const alerta = (await alertas()).find((a) => a.id === `semaforo-${rojo}`);
      expect(alerta?.tipo).toBe('SEMAFORO_RIESGO');
      expect(alerta?.prioridad).toBe('ALTA');
      expect(alerta?.enlace).toBe('/semaforos');
    });

    it('una póliza pendiente hace más de 3 días hábiles genera alerta; una reciente no', async () => {
      const insertar = (dias: number) =>
        valor(
          `INSERT INTO documentos_voluntario (user_id, semestre, tipo_documento, archivo_url, estado, enviado_revision_en)
           VALUES (${estado.usuarioId}, '${GESTION}', 'POLIZA_ACCIDENTES_APC7083', 'it/poliza-${dias}.pdf', 'PENDIENTE', now() - interval '${dias} days') RETURNING id`,
        );
      const vieja = insertar(10);
      const reciente = insertar(1);
      const ids = (await alertas()).map((a) => a.id);
      expect(ids).toContain(`poliza-${vieja}`);
      expect(ids).not.toContain(`poliza-${reciente}`);
    });

    it('asistencias sin aprobar hace más de 7 días se agrupan por proyecto', async () => {
      const proyecto = valor(
        `SELECT id_proyecto FROM asignaciones_ubicacion WHERE id = ${asignacion()}`,
      );
      expect((await alertas()).map((a) => a.id)).not.toContain(
        `asistencias-${proyecto}`,
      );

      psql({
        sql: `UPDATE registros_asistencia SET created_at = now() - interval '8 days'
               WHERE id_asignacion = ${asignacion()} AND estado_aprobacion = 'REGISTRADO'`,
      });
      const alerta = (await alertas()).find(
        (a) => a.id === `asistencias-${proyecto}`,
      );
      expect(alerta?.prioridad).toBe('MEDIA');
      expect(alerta?.enlace).toBe('/asistencias');
      expect(alerta?.descripcion).toMatch(/1 registro espera/);
    });

    it('Catolíder también las ve; un voluntario no', async () => {
      expect((await alertas('catolider')).length).toBeGreaterThan(0);
      const r = await como('receptor').get(
        '/dashboard/notificaciones-urgentes',
      );
      expect(r.status).toBe(403);
    });
  });

  // ---------------------------------------------------------------------------
  describe('12. Dashboard por gestión y mes (antes: fechas fijas y horas sin filtrar)', () => {
    interface Metricas {
      semestre: string;
      periodo: string;
      kpis: { horasTotalesMes: { value: number } };
    }
    interface Semaforo {
      mes: string;
      totalEvaluados: number;
      distribucion: Record<
        'morado' | 'verde' | 'amarillo' | 'rojo',
        { count: number }
      >;
    }
    const MESES = [
      'Enero',
      'Febrero',
      'Marzo',
      'Abril',
      'Mayo',
      'Junio',
      'Julio',
      'Agosto',
      'Septiembre',
      'Octubre',
      'Noviembre',
      'Diciembre',
    ];
    const hoy = new Date();
    const asignacion = () =>
      valor(
        `SELECT id FROM asignaciones_ubicacion WHERE id_usuario = ${estado.usuarioId} AND activo`,
      );

    it('sin parámetros usa la gestión activa y el mes en curso', async () => {
      const r = await como('admin').get('/dashboard/metrics');
      expect(r.status).toBe(200);
      const m = r.body as Metricas;
      expect(m.semestre).toBe(GESTION);
      expect(m.periodo).toBe(`${MESES[hoy.getMonth()]} ${hoy.getFullYear()}`);
    });

    it('las horas del mes cuentan solo jornadas aprobadas o conciliadas de ese mes', async () => {
      psql({
        sql: `INSERT INTO registros_asistencia (id_asignacion, fecha, hora_ingreso, hora_salida, horas_calculadas, estado_aprobacion)
              VALUES (${asignacion()}, '2026-03-10', '08:00', '13:00', 5, 'APROBADO_CATOLIDER'),
                     (${asignacion()}, '2026-03-11', '08:00', '15:00', 7, 'REGISTRADO'),
                     (${asignacion()}, '2026-03-12', '08:00', '10:00', 2, 'CONCILIADO_PASTORAL')`,
      });
      const horas = async (mes: number) =>
        (
          (
            await como('admin').get(
              `/dashboard/metrics?semestre=${encodeURIComponent(GESTION)}&mes=${mes}&anio=2026`,
            )
          ).body as Metricas
        ).kpis.horasTotalesMes.value;
      expect(await horas(3)).toBe(7); // 5 + 2; las 7 h sin aprobar no cuentan
      expect(await horas(4)).toBe(0);
    });

    it('los filtros inválidos responden 400', async () => {
      expect(
        (await como('admin').get('/dashboard/metrics?semestre=abc')).status,
      ).toBe(400);
      expect(
        (await como('admin').get('/dashboard/metrics?mes=13')).status,
      ).toBe(400);
      expect(
        (await como('admin').get('/dashboard/semaforo-operativo?anio=hola'))
          .status,
      ).toBe(400);
    });

    it('los cupos son solo de proyectos activos de la gestión pedida', async () => {
      const r = await como('admin').get(
        `/dashboard/cupos-proyectos?semestre=${encodeURIComponent(GESTION)}`,
      );
      const ids = (r.body as { proyectos: { id: number }[] }).proyectos
        .map((p) => p.id)
        .sort((a, b) => a - b);
      const esperados = valor(
        `SELECT coalesce(string_agg(id::text, ',' ORDER BY id), '') FROM proyectos_receptores WHERE activo AND semestre = '${GESTION}'`,
      );
      expect(ids.join(',')).toBe(esperados);
      expect(ids.length).toBeGreaterThan(0);
      const otra = await como('admin').get(
        '/dashboard/cupos-proyectos?semestre=1/2020',
      );
      expect((otra.body as { proyectos: unknown[] }).proyectos).toHaveLength(0);
    });

    it('el semáforo filtra por mes y año y reconoce colores guardados en mayúsculas', async () => {
      const contar = (mes: string, anio: number, color: string) =>
        Number(
          valor(
            `SELECT count(*) FROM reportes_semaforo WHERE lower(mes) = lower('${mes}') AND anio = ${anio} AND upper(color_semaforo) = '${color}'`,
          ),
        );
      const nov = (
        await como('admin').get(
          '/dashboard/semaforo-operativo?mes=11&anio=2026',
        )
      ).body as Semaforo;
      expect(nov.mes).toBe('Noviembre 2026');
      expect(nov.distribucion.morado.count).toBeGreaterThan(0); // el reporte Morado del bloque 10
      expect(nov.distribucion.morado.count).toBe(
        contar('Noviembre', 2026, 'MORADO'),
      );

      const actual = (await como('admin').get('/dashboard/semaforo-operativo'))
        .body as Semaforo;
      const mes = MESES[hoy.getMonth()];
      expect(actual.mes).toBe(`${mes} ${hoy.getFullYear()}`);
      expect(actual.distribucion.rojo.count).toBe(
        contar(mes, hoy.getFullYear(), 'ROJO'),
      );
      expect(actual.distribucion.rojo.count).toBeGreaterThan(0); // el ROJO del bloque 11
    });
  });

  // ---------------------------------------------------------------------------
  describe('13. Portal público: proyectos de la gestión activa', () => {
    interface ProyectoPublico {
      id: number;
      nombre: string;
      pasajePorDia: number;
      cuposDisponibles: number;
      convenioVigente: boolean;
    }

    it('responde sin sesión con los proyectos activos de la gestión activa', async () => {
      const r = await cliente(app).get('/proyectos/publicos');
      expect(r.status).toBe(200);
      const body = r.body as { semestre: string; proyectos: ProyectoPublico[] };
      expect(body.semestre).toBe(GESTION);
      const esperados = valor(
        `SELECT coalesce(string_agg(id::text, ',' ORDER BY id), '') FROM proyectos_receptores WHERE activo AND semestre = '${GESTION}'`,
      );
      expect(
        body.proyectos
          .map((p) => p.id)
          .sort((a, b) => a - b)
          .join(','),
      ).toBe(esperados);
      for (const p of body.proyectos) {
        expect(typeof p.pasajePorDia).toBe('number');
        expect(p.cuposDisponibles).toBeGreaterThanOrEqual(0);
      }
    });

    it('no expone datos de contacto del supervisor ni del encargado', async () => {
      const r = await cliente(app).get('/proyectos/publicos');
      const texto = JSON.stringify(r.body);
      expect(texto).not.toMatch(/supervisor|telefono|correo|email/i);
    });

    it('marca el convenio vencido', async () => {
      const id = valor(
        `SELECT id FROM proyectos_receptores WHERE activo AND semestre = '${GESTION}' ORDER BY id LIMIT 1`,
      );
      psql({
        sql: `UPDATE proyectos_receptores SET fecha_fin_convenio = CURRENT_DATE - 1 WHERE id = ${id}`,
      });
      const r = await cliente(app).get('/proyectos/publicos');
      const p = (r.body as { proyectos: ProyectoPublico[] }).proyectos.find(
        (x) => x.id === Number(id),
      );
      expect(p?.convenioVigente).toBe(false);
      psql({
        sql: `UPDATE proyectos_receptores SET fecha_fin_convenio = NULL WHERE id = ${id}`,
      });
    });
  });
});
