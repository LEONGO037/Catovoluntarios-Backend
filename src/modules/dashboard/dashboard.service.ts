import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import { PostulacionEntity } from '../postulaciones/entities/postulacion.entity';
import { AsignacionUbicacionEntity, EstadoAsignacion } from '../ubicacion/entities/asignacion-ubicacion.entity';
import { consultarHabilitacion } from '../documentos/habilitacion-campo';
import { RegistroAsistenciaEntity } from '../asistencia/entities/registro-asistencia.entity';
import { ReporteSemaforoEntity } from '../semaforos/entities/reporte-semaforo.entity';
import { MESES } from '../asistencia/utils/calculos.util';
import { ESTADOS_VALIDADOS } from '../asistencia/asistencia.service';
import { GestionesService } from '../gestiones/gestiones.service';
import { diasHabilesEntre, tiempoTranscurrido } from './alertas.util';

export interface NotificacionUrgente {
  id: string;
  tipo: 'SEMAFORO_RIESGO' | 'ALERTA_DOCUMENTAL' | 'ASISTENCIA_PENDIENTE';
  prioridad: 'ALTA' | 'MEDIA' | 'INFORMATIVA';
  titulo: string;
  descripcion: string;
  accion: string;
  /** Ruta del frontend donde se resuelve la alerta. */
  enlace: string;
  tiempo: string;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(ProyectoReceptorEntity)
    private readonly proyectosRepo: Repository<ProyectoReceptorEntity>,
    @InjectRepository(PostulacionEntity)
    private readonly postulacionesRepo: Repository<PostulacionEntity>,
    @InjectRepository(AsignacionUbicacionEntity)
    private readonly asignacionesRepo: Repository<AsignacionUbicacionEntity>,
    @InjectRepository(RegistroAsistenciaEntity)
    private readonly asistenciasRepo: Repository<RegistroAsistenciaEntity>,
    @InjectRepository(ReporteSemaforoEntity)
    private readonly semaforosRepo: Repository<ReporteSemaforoEntity>,
    private readonly gestiones: GestionesService,
  ) {}

  private async resolverGestion(semestre?: string): Promise<string> {
    const activa = semestre ?? (await this.gestiones.obtenerOpciones()).activa;
    if (!activa) {
      throw new BadRequestException('No hay una gestión activa configurada.');
    }
    return activa;
  }

  private resolverMes(filtro: { mes?: number; anio?: number }) {
    const hoy = new Date();
    const mes = filtro.mes ?? hoy.getMonth() + 1;
    const anio = filtro.anio ?? hoy.getFullYear();
    return { mes, anio, nombre: MESES[mes - 1] };
  }

  async getExecutiveMetrics(
    filtro: { semestre?: string; mes?: number; anio?: number } = {},
  ) {
    const semestre = await this.resolverGestion(filtro.semestre);
    const { mes, anio, nombre } = this.resolverMes(filtro);

    const [countPostulantes, asignaciones] = await Promise.all([
      this.postulacionesRepo.count({ where: { semestre } }),
      this.asignacionesRepo.find({
        where: { semestre, activo: true, estado: EstadoAsignacion.ACTIVO },
        select: { idUsuario: true, idProyecto: true, semestre: true },
      }),
    ]);
    const requisitos = [
      ...(await consultarHabilitacion(this.asignacionesRepo.manager, asignaciones)).values(),
    ];
    const countActivos = requisitos.filter((a) => a.habilitadoCampo).length;
    const countPolizas = requisitos.filter((a) => a.polizaValidada).length;

    // Horas del mes: solo jornadas aprobadas o conciliadas de asignaciones de la gestión.
    const desde = `${anio}-${String(mes).padStart(2, '0')}-01`;
    const filas: Array<{ total: string | null }> =
      await this.asistenciasRepo.manager.query(
        `SELECT sum(ra.horas_calculadas) AS total
         FROM registros_asistencia ra
         JOIN asignaciones_ubicacion a ON a.id = ra.id_asignacion
        WHERE a.semestre = $1
          AND ra.estado_aprobacion = ANY($2::estado_asistencia_enum[])
          AND ra.fecha >= $3::date
          AND ra.fecha < ($3::date + interval '1 month')`,
        [semestre, ESTADOS_VALIDADOS, desde],
      );
    const totalHoras = Number(filas[0]?.total ?? 0);
    const periodo = `${nombre} ${anio}`;

    return {
      semestre,
      periodo,
      kpis: {
        totalPostulantes: {
          value: countPostulantes,
          label: 'Total Postulantes Semestre',
          tendencia:
            countPostulantes > 0
              ? `${countPostulantes} registrados`
              : 'Sin registros aún',
          descripcion: `Postulaciones de la gestión ${semestre}`,
        },
        voluntariosActivos: {
          value: countActivos,
          label: 'Voluntarios Activos en Campo',
          tendencia:
            countActivos > 0
              ? `${countActivos} habilitados`
              : 'Sin voluntarios habilitados',
          descripcion: 'Asignados con póliza e inducción completas',
        },
        polizasValidadas: {
          value: countPolizas,
          label: 'Pólizas de Seguro Validadas',
          tendencia:
            countPolizas > 0
              ? `${countPolizas} validadas`
              : 'Pendientes de validación',
          descripcion: 'Habilitados legalmente ante Pastoral',
        },
        horasTotalesMes: {
          value: totalHoras,
          label: 'Horas Totales del Mes',
          tendencia: `${totalHoras} hrs en ${periodo}`,
          descripcion: 'Horas aprobadas o conciliadas del mes',
        },
      },
    };
  }

  async getCuposProyectos(semestreFiltro?: string) {
    const semestre = await this.resolverGestion(semestreFiltro);
    const proyectos = await this.proyectosRepo.find({
      where: { activo: true, semestre },
      order: { cupoOcupado: 'DESC' },
    });

    const totalCupos = proyectos.reduce(
      (acc, p) => acc + (p.cupoMaximo || 0),
      0,
    );
    const totalOcupados = proyectos.reduce(
      (acc, p) => acc + (p.cupoOcupado || 0),
      0,
    );

    const items = proyectos.map((p, index) => {
      const porcentaje = Math.round(
        ((p.cupoOcupado || 0) / (p.cupoMaximo || 1)) * 100,
      );
      const colores = [
        '#004077',
        '#FFCC00',
        '#10B981',
        '#8B5CF6',
        '#EF4444',
        '#0EA5E9',
        '#F97316',
      ];
      return {
        id: p.id,
        nombre: p.nombreProyecto,
        cupoMaximo: p.cupoMaximo || 0,
        cupoOcupado: p.cupoOcupado || 0,
        porcentaje,
        poblacion: p.poblacionObjetivo || 'General',
        montoPasajeFijo: Number(p.montoPasajePorDia) || 0,
        color: colores[index % colores.length],
      };
    });

    return {
      semestre,
      totalCupos,
      totalOcupados,
      porcentajeGlobal:
        totalCupos > 0 ? Math.round((totalOcupados / totalCupos) * 100) : 0,
      proyectos: items,
    };
  }

  /** Distribución de colores del mes. El color y el mes se comparan sin distinguir mayúsculas. */
  async getSemaforoOperativo(filtro: { mes?: number; anio?: number } = {}) {
    const { anio, nombre } = this.resolverMes(filtro);
    const filas: Array<{ color: string; total: string }> =
      await this.semaforosRepo.manager.query(
        `SELECT upper(color_semaforo) AS color, count(*) AS total
         FROM reportes_semaforo
        WHERE lower(mes) = lower($1) AND anio = $2
        GROUP BY upper(color_semaforo)`,
        [nombre, anio],
      );
    const conteo = (color: string) =>
      Number(filas.find((f) => f.color === color)?.total ?? 0);
    const morado = conteo('MORADO');
    const verde = conteo('VERDE');
    const amarillo = conteo('AMARILLO');
    const rojo = conteo('ROJO');
    const total = morado + verde + amarillo + rojo;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    return {
      mes: `${nombre} ${anio}`,
      totalEvaluados: total,
      distribucion: {
        morado: {
          count: morado,
          porcentaje: pct(morado),
          label: 'Excelente / Destacado',
        },
        verde: {
          count: verde,
          porcentaje: pct(verde),
          label: 'Normal / Buen Cumplimiento',
        },
        amarillo: {
          count: amarillo,
          porcentaje: pct(amarillo),
          label: 'Alerta / Atrasos Observados',
        },
        rojo: {
          count: rojo,
          porcentaje: pct(rojo),
          label: 'Riesgo / Abandono Notificado',
        },
      },
    };
  }

  /**
   * Alertas operativas reales, de mayor a menor prioridad:
   * 1. Semáforos ROJO o con abandono notificado en el mes en curso (ALTA).
   * 2. Pólizas APC7083 pendientes de revisión hace más de 3 días hábiles (ALTA).
   * 3. Asistencias sin aprobar hace más de 7 días, agrupadas por proyecto (MEDIA).
   */
  async getNotificacionesUrgentes(
    ahora: Date = new Date(),
  ): Promise<NotificacionUrgente[]> {
    const manager = this.semaforosRepo.manager;
    const alertas: NotificacionUrgente[] = [];

    const semaforos: Array<{
      id: number;
      nombre: string;
      proyecto: string;
      color: string;
      abandono: boolean;
      fecha: Date;
    }> = await manager.query(
      `SELECT r.id,
              concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre,
              p.nombre_proyecto AS proyecto,
              upper(r.color_semaforo) AS color,
              r.notificar_abandono AS abandono,
              r.created_at AS fecha
         FROM reportes_semaforo r
         JOIN asignaciones_ubicacion a ON a.id = r.id_asignacion
         JOIN usuarios u ON u.id = a.id_usuario
         JOIN proyectos_receptores p ON p.id = a.id_proyecto
        WHERE lower(r.mes) = lower($1) AND r.anio = $2
          AND (upper(r.color_semaforo) = 'ROJO' OR r.notificar_abandono)
        ORDER BY r.created_at DESC`,
      [MESES[ahora.getMonth()], ahora.getFullYear()],
    );
    for (const s of semaforos) {
      alertas.push({
        id: `semaforo-${s.id}`,
        tipo: 'SEMAFORO_RIESGO',
        prioridad: 'ALTA',
        titulo: s.abandono
          ? 'Abandono notificado'
          : 'Voluntario en semáforo rojo',
        descripcion: `${s.nombre} (${s.proyecto}) ${s.abandono ? 'tiene un aviso de abandono' : 'está en rojo'} en el reporte de ${MESES[ahora.getMonth()]}.`,
        accion: 'Revisar semáforo',
        enlace: '/semaforos',
        tiempo: tiempoTranscurrido(new Date(s.fecha), ahora),
      });
    }

    const polizas: Array<{ id: number; nombre: string; enviado: Date }> =
      await manager.query(
        `SELECT d.id,
              concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre,
              coalesce(d.enviado_revision_en, d.created_at) AS enviado
         FROM documentos_voluntario d
         JOIN usuarios u ON u.id = d.user_id
        WHERE d.tipo_documento = 'POLIZA_ACCIDENTES_APC7083'
          AND d.estado = 'PENDIENTE'
          AND coalesce(d.enviado_revision_en, d.created_at) < $1
        ORDER BY enviado ASC`,
        [new Date(ahora.getTime() - 3 * 24 * 3600 * 1000)],
      );
    for (const d of polizas) {
      const enviado = new Date(d.enviado);
      const dias = diasHabilesEntre(enviado, ahora);
      if (dias <= 3) continue;
      alertas.push({
        id: `poliza-${d.id}`,
        tipo: 'ALERTA_DOCUMENTAL',
        prioridad: 'ALTA',
        titulo: 'Póliza sin revisar',
        descripcion: `La póliza APC7083 de ${d.nombre} espera revisión hace ${dias} días hábiles.`,
        accion: 'Validar póliza',
        enlace: '/validacion-documental',
        tiempo: tiempoTranscurrido(enviado, ahora),
      });
    }

    const asistencias: Array<{
      id: number;
      proyecto: string;
      total: string;
      mas_antigua: Date;
    }> = await manager.query(
      `SELECT p.id, p.nombre_proyecto AS proyecto, count(*) AS total, min(ra.created_at) AS mas_antigua
           FROM registros_asistencia ra
           JOIN asignaciones_ubicacion a ON a.id = ra.id_asignacion
           JOIN proyectos_receptores p ON p.id = a.id_proyecto
          WHERE ra.estado_aprobacion = 'REGISTRADO' AND ra.created_at < $1
          GROUP BY p.id, p.nombre_proyecto
          ORDER BY mas_antigua ASC`,
      [new Date(ahora.getTime() - 7 * 24 * 3600 * 1000)],
    );
    for (const a of asistencias) {
      const total = Number(a.total);
      alertas.push({
        id: `asistencias-${a.id}`,
        tipo: 'ASISTENCIA_PENDIENTE',
        prioridad: 'MEDIA',
        titulo: 'Asistencias sin aprobar',
        descripcion: `${a.proyecto}: ${total} ${total === 1 ? 'registro espera' : 'registros esperan'} aprobación hace más de 7 días.`,
        accion: 'Aprobar asistencias',
        enlace: '/asistencias',
        tiempo: tiempoTranscurrido(new Date(a.mas_antigua), ahora),
      });
    }

    return alertas;
  }
}
