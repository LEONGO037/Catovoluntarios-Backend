import { CreatePlanillaSemaforoDto } from './dtos/create-planilla-semaforo.dto';
import { GestionesService } from '../gestiones/gestiones.service';
import { ParametrosService } from '../parametros/parametros.service';
import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  FindOptionsWhere,
  In,
  IsNull,
  Not,
  Repository,
} from 'typeorm';
import { FORMATO_GESTION } from './dtos/filtro-gestion.dto';

const PUNTOS_SEMAFORO = new Map([
  ['morado', 10],
  ['verde', 7],
  ['amarillo', 4],
  ['rojo', 1],
]);
const UMBRAL_MINIMO_POSTULACION_PREMIO = 8.5;
const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
import { ReporteSemaforoEntity } from './entities/reporte-semaforo.entity';
import { PremioHistoricoEntity } from './entities/premio-historico.entity';
import { PostulacionPremioEntity } from './entities/postulacion-premio.entity';
import { EvaluacionProyectoEntity } from './entities/evaluacion-proyecto.entity';
import { CertificadoFundacionEntity } from './entities/certificado-fundacion.entity';
import { UserEntity } from '../users/entities/user.entity';
import {
  AsignacionUbicacionEntity,
  EstadoAsignacion,
} from '../ubicacion/entities/asignacion-ubicacion.entity';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import { StorageService } from '../storage/storage.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { Role } from '../../common/enums/role.enum';
import { EstadoAsistencia } from '../asistencia/entities/registro-asistencia.entity';
import { CreateReporteSemaforoDto } from './dtos/create-reporte-semaforo.dto';
import { CreatePremioHistoricoDto } from './dtos/create-premio-historico.dto';
import { CreateFeedbackProyectoDto } from './dtos/create-feedback-proyecto.dto';
import { FilterBaseMadreDto } from './dtos/filter-base-madre.dto';
import {
  compararGestion,
  nivelPorHoras,
  rangoGestiones,
} from './utils/base-madre.util';

export interface VoluntarioBaseMadreItem {
  id: number;
  ci: string;
  nombres: string;
  primerApellido: string;
  segundoApellido?: string;
  nombreCompleto: string;
  carrera: string;
  email: string;
  telefono?: string;
  semestresActivos: string;
  proyectoReciente: string;
  horasTotalesHistoricas: number;
  nivelCalculado: 'JUNIOR' | 'PRO' | 'SUPER_PRO';
  estado: string;
  totalPremios: number;
  premios: PremioHistoricoEntity[];
}

export interface VoluntarioRankingItem {
  posicion: number;
  idUsuario: number;
  nombreCompleto: string;
  ci: string;
  carrera: string;
  proyecto: string;
  horasSemestre: number;
  semaforosMorados: number;
  /** Promedio (1–5) de las calificaciones de la institución receptora; null si no calificó. */
  evaluacionInstitucion: number | null;
  nivel: 'JUNIOR' | 'PRO' | 'SUPER_PRO';
  score: number;
  merito: string;
  aprobadoRetiro: boolean;
  historial: {
    mes: string;
    anio: number;
    color: string;
    justificacion: string;
  }[];
  premios: string[];
  proyectoId: number;
}

@Injectable()
export class SemaforosService {
  constructor(
    @InjectRepository(ReporteSemaforoEntity)
    private readonly semaforoRepo: Repository<ReporteSemaforoEntity>,

    @InjectRepository(PremioHistoricoEntity)
    private readonly premioRepo: Repository<PremioHistoricoEntity>,

    @InjectRepository(EvaluacionProyectoEntity)
    private readonly evaluacionRepo: Repository<EvaluacionProyectoEntity>,

    @InjectRepository(CertificadoFundacionEntity)
    private readonly certificadoFundacionRepo: Repository<CertificadoFundacionEntity>,

    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,

    @InjectRepository(AsignacionUbicacionEntity)
    private readonly asignacionRepo: Repository<AsignacionUbicacionEntity>,

    @InjectRepository(ProyectoReceptorEntity)
    private readonly proyectoRepo: Repository<ProyectoReceptorEntity>,

    private readonly storageService: StorageService,
    private readonly notificacionesService: NotificacionesService,
    private readonly gestiones: GestionesService,
    @Optional()
    @InjectRepository(PostulacionPremioEntity)
    private readonly postulacionPremioRepo?: Repository<PostulacionPremioEntity>,
    @Optional()
    private readonly parametrosService?: ParametrosService,
  ) {}

  // =========================================================================
  // 1. P-19: REPORTES MENSUALES Y SEMÁFOROS (RF-18, RF-19)
  // =========================================================================

  async guardarReporteSemaforo(
    dto: CreateReporteSemaforoDto,
    catoliderId?: number,
    manager?: EntityManager,
  ): Promise<ReporteSemaforoEntity> {
    if (
      !dto.observacionesDesempeno ||
      dto.observacionesDesempeno.trim().length === 0
    ) {
      throw new BadRequestException(
        'La justificación u observaciones de desempeño son obligatorias según requerimiento de Pastoral UCB',
      );
    }

    const asignacionRepo =
      manager?.getRepository(AsignacionUbicacionEntity) ?? this.asignacionRepo;
    const semaforoRepo =
      manager?.getRepository(ReporteSemaforoEntity) ?? this.semaforoRepo;
    const asignacion = await asignacionRepo.findOne({
      where: { id: dto.idAsignacion },
      relations: { usuario: true, proyecto: true },
    });

    if (!asignacion) {
      throw new NotFoundException(
        `Asignación de voluntario con ID ${dto.idAsignacion} no encontrada`,
      );
    }

    // Normalizar color a MAYÚSCULAS según el enum de PostgreSQL (VERDE, AMARILLO, ROJO, MORADO)
    const colorNormalizado = dto.colorSemaforo.trim().toUpperCase();

    const anio = dto.anio || 2026;

    let reporte = await semaforoRepo.findOne({
      where: {
        idAsignacion: dto.idAsignacion,
        mes: dto.mes,
        anio,
      },
    });

    const alertaYaEnviada =
      reporte?.notificarAbandono &&
      reporte.observacionesDesempeno === dto.observacionesDesempeno.trim();
    if (reporte) {
      reporte.colorSemaforo = colorNormalizado;
      reporte.observacionesDesempeno = dto.observacionesDesempeno.trim();
      reporte.notificarAbandono =
        dto.notificarAbandono || colorNormalizado.toLowerCase() === 'rojo';
      if (catoliderId) {
        reporte.catoliderEvaluadorId = catoliderId;
      }
    } else {
      reporte = semaforoRepo.create({
        idAsignacion: dto.idAsignacion,
        mes: dto.mes,
        anio,
        colorSemaforo: colorNormalizado,
        observacionesDesempeno: dto.observacionesDesempeno.trim(),
        notificarAbandono:
          dto.notificarAbandono || colorNormalizado.toLowerCase() === 'rojo',
        catoliderEvaluadorId: catoliderId || dto.catoliderEvaluadorId,
      });
    }

    const guardado = await semaforoRepo.save(reporte);

    // Disparar notificación a Admin Pastoral si es rojo o alerta de abandono
    if (
      !alertaYaEnviada &&
      (guardado.colorSemaforo.toLowerCase() === 'rojo' ||
        guardado.notificarAbandono)
    ) {
      const volNombre = asignacion.usuario
        ? `${asignacion.usuario.nombres} ${asignacion.usuario.primerApellido}`
        : 'Voluntario';
      const proyNombre =
        asignacion.proyecto?.nombreProyecto || 'Proyecto Receptor';
      try {
        await this.notificacionesService.alertaSemaforoRojo(
          {
            voluntarioNombre: volNombre,
            proyectoNombre: proyNombre,
            mes: guardado.mes,
            anio: guardado.anio,
            observaciones: guardado.observacionesDesempeno,
            semestre: asignacion.semestre || (await this.gestionActual()),
          },
          manager,
        );
      } catch (err) {
        if (manager) throw err;
        console.error('Error al emitir notificación de semáforo rojo:', err);
      }
    }

    return guardado;
  }

  async guardarPlanillaSemaforo(
    dto: CreatePlanillaSemaforoDto,
    evaluadorId: number,
  ) {
    const [periodo, anio] = dto.semestre.split('/').map(Number);
    const mes = dto.reportes[0].mes.toLowerCase();
    const indiceMes = MESES.indexOf(mes);
    const ids = new Set(dto.reportes.map(({ idAsignacion }) => idAsignacion));
    if (
      indiceMes < 0 ||
      (indiceMes < 6 ? 1 : 2) !== periodo ||
      ids.size !== dto.reportes.length ||
      dto.reportes.some(
        (r) =>
          r.mes.toLowerCase() !== mes ||
          r.anio !== anio ||
          !r.observacionesDesempeno.trim(),
      )
    ) {
      throw new BadRequestException(
        'Completa una evaluación justificada por voluntario para el mes y la gestión seleccionados.',
      );
    }
    return this.semaforoRepo.manager.transaction(async (manager) => {
      const proyecto = await manager.findOne(ProyectoReceptorEntity, {
        where: { id: dto.proyectoId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!proyecto)
        throw new NotFoundException('Proyecto receptor no encontrado.');
      const asignaciones = await manager.findBy(AsignacionUbicacionEntity, {
        idProyecto: dto.proyectoId,
        semestre: dto.semestre,
        activo: true,
      });
      if (
        asignaciones.length !== ids.size ||
        asignaciones.some(({ id }) => !ids.has(id))
      ) {
        throw new BadRequestException(
          'Los voluntarios del proyecto cambiaron. Actualiza la planilla e inténtalo de nuevo.',
        );
      }
      for (const reporte of dto.reportes) {
        await this.guardarReporteSemaforo(reporte, evaluadorId, manager);
      }
      return { guardados: ids.size };
    });
  }

  async obtenerReportesPorProyecto(
    proyectoId: number,
    mes?: string,
    anio: number = new Date().getFullYear(),
    semestre?: string,
  ) {
    const proyecto = await this.proyectoRepo.findOne({
      where: { id: proyectoId },
    });

    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto receptor con ID ${proyectoId} no encontrado`,
      );
    }

    const asignaciones = await this.asignacionRepo.find({
      where: {
        idProyecto: proyectoId,
        activo: true,
        ...(semestre ? { semestre } : {}),
      },
      relations: { usuario: true, semaforos: true, asistencias: true },
    });

    const mesBusqueda = mes || this.mesActualNombre();
    const indiceMes = MESES.indexOf(mesBusqueda.toLowerCase());

    const normalizarColorUi = (raw?: string | null): string => {
      if (!raw) return 'Verde';
      const lower = raw.trim().toLowerCase();
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    };

    const items = asignaciones.map((asig) => {
      const reporteMes = asig.semaforos?.find(
        (s) =>
          s.mes.toLowerCase() === mesBusqueda.toLowerCase() && s.anio === anio,
      );

      const horasMes = (asig.asistencias || [])
        .filter((ast) => {
          if (ast.estadoAprobacion === EstadoAsistencia.OBSERVADO_CATOLIDER)
            return false;
          if (!ast.fecha || indiceMes < 0) return false;
          const [y, m] = String(ast.fecha).slice(0, 10).split('-').map(Number);
          return y === anio && m === indiceMes + 1;
        })
        .reduce((acc, ast) => acc + (Number(ast.horasCalculadas) || 0), 0);

      return {
        idAsignacion: asig.id,
        idUsuario: asig.idUsuario,
        ci: asig.usuario?.ci || 'N/D',
        nombreCompleto: asig.usuario
          ? `${asig.usuario.nombres} ${asig.usuario.primerApellido} ${asig.usuario.segundoApellido || ''}`.trim()
          : 'Voluntario',
        carrera: asig.usuario?.carrera || 'Sin registrar',
        telefono: asig.usuario?.telefono || '',
        horarioComprometido: asig.horarioComprometido || 'Pendiente',
        horasMesEstimadas: Number(horasMes.toFixed(2)),
        colorSemaforo: normalizarColorUi(reporteMes?.colorSemaforo),
        observacionesDesempeno: reporteMes?.observacionesDesempeno || '',
        notificarAbandono: reporteMes?.notificarAbandono || false,
        reportado: !!reporteMes,
      };
    });

    // Contadores de resumen
    const total = items.length;
    const verdes = items.filter(
      (i) => i.colorSemaforo.toLowerCase() === 'verde',
    ).length;
    const amarillos = items.filter(
      (i) => i.colorSemaforo.toLowerCase() === 'amarillo',
    ).length;
    const rojos = items.filter(
      (i) => i.colorSemaforo.toLowerCase() === 'rojo',
    ).length;
    const morados = items.filter(
      (i) => i.colorSemaforo.toLowerCase() === 'morado',
    ).length;

    return {
      proyecto: {
        id: proyecto.id,
        nombre: proyecto.nombreProyecto,
        cupoMaximo: proyecto.cupoMaximo,
        cupoOcupado: proyecto.cupoOcupado,
        supervisor: proyecto.supervisorNombre,
      },
      periodo: { mes: mesBusqueda, anio },
      resumen: {
        total,
        verdes,
        amarillos,
        rojos,
        morados,
      },
      voluntarios: items,
    };
  }

  async obtenerResumenGeneralSemaforos(
    mes: string = this.mesActualNombre(),
    anio: number = new Date().getFullYear(),
  ) {
    const reportes = await this.semaforoRepo.find({
      where: { mes, anio },
      relations: {
        asignacion: {
          usuario: true,
          proyecto: true,
        },
      },
    });

    const total = reportes.length;
    const verdes = reportes.filter(
      (r) => r.colorSemaforo.toLowerCase() === 'verde',
    ).length;
    const amarillos = reportes.filter(
      (r) => r.colorSemaforo.toLowerCase() === 'amarillo',
    ).length;
    const rojos = reportes.filter(
      (r) => r.colorSemaforo.toLowerCase() === 'rojo',
    ).length;
    const morados = reportes.filter(
      (r) => r.colorSemaforo.toLowerCase() === 'morado',
    ).length;

    const alertasRojas = reportes
      .filter(
        (r) => r.colorSemaforo.toLowerCase() === 'rojo' || r.notificarAbandono,
      )
      .map((r) => ({
        idReporte: r.id,
        idAsignacion: r.idAsignacion,
        voluntario: r.asignacion?.usuario
          ? `${r.asignacion.usuario.nombres} ${r.asignacion.usuario.primerApellido}`
          : 'Voluntario',
        proyecto: r.asignacion?.proyecto?.nombreProyecto || 'Sin Proyecto',
        observaciones: r.observacionesDesempeno,
        notificarAbandono: r.notificarAbandono,
      }));

    return {
      mes,
      anio,
      total,
      verdes,
      amarillos,
      rojos,
      morados,
      alertasRojas,
    };
  }

  // =========================================================================
  // 2. P-20: BASE MADRE HISTÓRICA Y RECONOCIMIENTOS (RF-20, RF-21, RF-22)
  // =========================================================================

  async obtenerBaseMadre(filtros: FilterBaseMadreDto): Promise<{
    kpis: {
      totalHistoricos: number;
      horasSocialesCertificadas: number;
      totalSuperPro: number;
      activosSemestreActual: number;
      gestionActiva: string;
      periodo: string | null;
      proyectosEnConvenio: number;
    };
    totalRegistros: number;
    voluntarios: VoluntarioBaseMadreItem[];
  }> {
    const gestionActiva = await this.gestionActual();

    // Solo quienes hicieron voluntariado: Catovoluntarios y Catolíderes (no Pastoral, receptores ni postulantes).
    const usuarios = await this.userRepo.find({
      where: { rol: In([Role.VOLUNTARIO, Role.CATOLIDER]) },
      relations: { asignaciones: { proyecto: true, asistencias: true } },
      order: { id: 'DESC' },
    });

    const todosPremios = await this.premioRepo.find({
      relations: { proyecto: true },
    });

    let lista: VoluntarioBaseMadreItem[] = usuarios.map((user) => {
      const premiosUsuario = todosPremios.filter(
        (p) => p.idUsuario === user.id,
      );
      const asignaciones = [...(user.asignaciones ?? [])].sort(
        (a, b) => compararGestion(b.semestre, a.semestre) || b.id - a.id,
      );
      const asignacionReciente = asignaciones[0];
      const proyectoNombre =
        asignacionReciente?.proyecto?.nombreProyecto || 'Sin asignar';

      // RF-21: horas validadas (aprobadas por el receptor o conciliadas por Pastoral).
      const horas = asignaciones
        .flatMap((a) => this.asistenciasValidadas(a))
        .reduce((sum, ast) => sum + (Number(ast.horasCalculadas) || 0), 0);

      const activoEnGestion = asignaciones.some(
        (a) =>
          a.semestre === gestionActiva &&
          a.activo &&
          a.estado === EstadoAsignacion.ACTIVO,
      );
      const nombreCompleto =
        `${user.nombres} ${user.primerApellido} ${user.segundoApellido || ''}`.trim();

      return {
        id: user.id,
        ci: user.ci,
        nombres: user.nombres,
        primerApellido: user.primerApellido,
        segundoApellido: user.segundoApellido,
        nombreCompleto,
        carrera: user.carrera || 'Carrera no registrada',
        email: user.email,
        telefono: user.telefono,
        semestresActivos:
          rangoGestiones(asignaciones.map((a) => a.semestre)) ??
          'Sin asignaciones',
        proyectoReciente: proyectoNombre,
        horasTotalesHistoricas: horas,
        nivelCalculado: nivelPorHoras(horas),
        estado: activoEnGestion ? `Activo ${gestionActiva}` : 'Inactivo',
        totalPremios: premiosUsuario.length,
        premios: premiosUsuario,
      };
    });

    // Filtros
    if (filtros.busqueda && filtros.busqueda.trim() !== '') {
      const term = filtros.busqueda.toLowerCase();
      lista = lista.filter(
        (v) =>
          v.nombreCompleto.toLowerCase().includes(term) ||
          v.ci.toLowerCase().includes(term) ||
          v.carrera.toLowerCase().includes(term),
      );
    }

    if (
      filtros.nivel &&
      filtros.nivel.trim() !== '' &&
      filtros.nivel !== 'TODOS'
    ) {
      lista = lista.filter(
        (v) => v.nivelCalculado.toUpperCase() === filtros.nivel!.toUpperCase(),
      );
    }

    if (
      filtros.carrera &&
      filtros.carrera.trim() !== '' &&
      filtros.carrera !== 'TODAS'
    ) {
      lista = lista.filter((v) =>
        v.carrera.toLowerCase().includes(filtros.carrera!.toLowerCase()),
      );
    }

    if (
      filtros.estado &&
      filtros.estado.trim() !== '' &&
      filtros.estado !== 'TODOS'
    ) {
      lista = lista.filter((v) =>
        v.estado.toLowerCase().includes(filtros.estado!.toLowerCase()),
      );
    }

    const totalHistoricos = lista.length;
    const horasSocialesCertificadas = lista.reduce(
      (acc, v) => acc + (v.horasTotalesHistoricas || 0),
      0,
    );
    const totalSuperPro = lista.filter(
      (v) => v.nivelCalculado === 'SUPER_PRO',
    ).length;
    const activosSemestreActual = lista.filter((v) =>
      v.estado.startsWith('Activo'),
    ).length;

    // Periodo cubierto: de la primera a la última gestión con asignaciones (no un texto fijo).
    const periodo = rangoGestiones(
      usuarios.flatMap((u) => (u.asignaciones ?? []).map((a) => a.semestre)),
    );
    // Proyectos activos de la gestión activa con convenio vigente (o sin fecha de fin).
    const [{ total: proyectosEnConvenio }] = await this.proyectoRepo.query<
      { total: number }[]
    >(
      `SELECT count(*)::int AS total
         FROM proyectos_receptores
        WHERE activo AND semestre = $1
          AND (fecha_fin_convenio IS NULL OR fecha_fin_convenio >= CURRENT_DATE)`,
      [gestionActiva],
    );

    return {
      kpis: {
        totalHistoricos,
        horasSocialesCertificadas,
        totalSuperPro,
        activosSemestreActual,
        gestionActiva,
        periodo,
        proyectosEnConvenio,
      },
      totalRegistros: lista.length,
      voluntarios: lista,
    };
  }

  /**
   * RF-21: guarda las horas validadas de cada Catovoluntario/Catolíder en perfiles_voluntario.
   * El trigger tr_set_nivel_voluntario fija el nivel (Junior/Pro/Super Pro). La fila exige
   * fecha de nacimiento: se toma de su última postulación; quien no tiene ninguna se omite.
   */
  async recalcularNiveles(): Promise<{
    voluntarios: number;
    actualizados: number;
    nuevos: number;
    cambiosNivel: number;
    omitidosSinFechaNacimiento: number;
  }> {
    const [r] = await this.userRepo.query<
      {
        voluntarios: number;
        actualizados: number;
        nuevos: number;
        cambios_nivel: number;
      }[]
    >(
      `WITH horas AS (
         SELECT u.id AS user_id,
                COALESCE(SUM(ra.horas_calculadas) FILTER (
                  WHERE ra.estado_aprobacion::text IN ('APROBADO_CATOLIDER', 'CONCILIADO_PASTORAL', 'APROBADO_SUPERVISOR')
                ), 0) AS horas
           FROM usuarios u
           LEFT JOIN asignaciones_ubicacion au ON au.id_usuario = u.id
           LEFT JOIN registros_asistencia ra ON ra.id_asignacion = au.id
          WHERE u.rol::text IN ('VOLUNTARIO', 'CATOLIDER')
          GROUP BY u.id
       ),
       nacimiento AS (
         SELECT DISTINCT ON (user_id) user_id, fecha_nacimiento
           FROM postulaciones
          WHERE fecha_nacimiento IS NOT NULL
          ORDER BY user_id, id DESC
       ),
       previo AS (SELECT user_id, nivel FROM perfiles_voluntario),
       guardado AS (
         INSERT INTO perfiles_voluntario (user_id, fecha_nacimiento, horas_totales_historicas)
         SELECT h.user_id, COALESCE(pv.fecha_nacimiento, n.fecha_nacimiento), h.horas
           FROM horas h
           LEFT JOIN perfiles_voluntario pv ON pv.user_id = h.user_id
           LEFT JOIN nacimiento n ON n.user_id = h.user_id
          WHERE COALESCE(pv.fecha_nacimiento, n.fecha_nacimiento) IS NOT NULL
         ON CONFLICT (user_id) DO UPDATE SET horas_totales_historicas = EXCLUDED.horas_totales_historicas
         RETURNING user_id, nivel
       )
       SELECT (SELECT count(*) FROM horas)::int AS voluntarios,
              (SELECT count(*) FROM guardado g JOIN previo p USING (user_id))::int AS actualizados,
              (SELECT count(*) FROM guardado g LEFT JOIN previo p USING (user_id) WHERE p.user_id IS NULL)::int AS nuevos,
              (SELECT count(*) FROM guardado g JOIN previo p USING (user_id) WHERE p.nivel IS DISTINCT FROM g.nivel)::int AS cambios_nivel`,
    );
    return {
      voluntarios: r.voluntarios,
      actualizados: r.actualizados,
      nuevos: r.nuevos,
      cambiosNivel: r.cambios_nivel,
      omitidosSinFechaNacimiento: r.voluntarios - r.actualizados - r.nuevos,
    };
  }

  async crearPremio(
    dto: CreatePremioHistoricoDto,
  ): Promise<PremioHistoricoEntity> {
    const usuario = await this.userRepo.findOne({
      where: { id: dto.idUsuario },
    });
    if (!usuario) {
      throw new NotFoundException(
        `Usuario con ID ${dto.idUsuario} no encontrado`,
      );
    }

    const premio = this.premioRepo.create({
      idUsuario: dto.idUsuario,
      semestre: dto.semestre,
      proyectoId: dto.proyectoId,
      nombrePremio: dto.nombrePremio.trim(),
      categoria: dto.categoria?.trim() || 'Liderazgo y Servicio',
      descripcion: dto.descripcion.trim(),
      puesto: dto.puesto ?? null,
      insigniaCodigo: dto.puesto ? `PUESTO_${dto.puesto}` : 'DISTINCION',
      insigniaVersion: 1,
    });

    const guardado = await this.premioRepo.save(premio);

    try {
      await this.notificacionesService.premioOtorgado({
        voluntarioId: dto.idUsuario,
        nombrePremio: guardado.nombrePremio,
        categoria: guardado.categoria,
        semestre: guardado.semestre,
      });
    } catch (err) {
      console.error('Error al emitir notificación de premio:', err);
    }

    return guardado;
  }

  async obtenerPremiosPorUsuario(
    usuarioId: number,
  ): Promise<PremioHistoricoEntity[]> {
    return await this.premioRepo.find({
      where: { idUsuario: usuarioId },
      relations: { proyecto: true },
      order: { id: 'DESC' },
    });
  }

  async obtenerRankingDestacados(semestreParam?: string, soloGanadores = false) {
    const semestre = semestreParam || (await this.gestionActual());
    const [periodo, gestion] = semestre.split('/').map(Number);
    const asignaciones = await this.asignacionRepo.find({
      where: { semestre },
      relations: {
        usuario: true,
        proyecto: true,
        semaforos: true,
        asistencias: true,
      },
      order: { id: 'DESC' },
    });
    const premios = await this.premioRepo.find({
      where: { semestre },
      order: { id: 'ASC' },
    });
    const calificacionPorUsuario =
      await this.calificacionesInstitucion(semestre);
    const porUsuario = new Map<number, AsignacionUbicacionEntity[]>();
    for (const asignacion of asignaciones) {
      const previas = porUsuario.get(asignacion.idUsuario) ?? [];
      previas.push(asignacion);
      porUsuario.set(asignacion.idUsuario, previas);
    }

    const candidatos: VoluntarioRankingItem[] = [];
    for (const asignacionesUsuario of porUsuario.values()) {
      const [reciente] = asignacionesUsuario;
      const usuario = reciente.usuario;
      if (!usuario) continue;
      const informes = asignacionesUsuario
        .flatMap((a) => a.semaforos ?? [])
        .filter((r) => {
          const mes = MESES.indexOf(r.mes.toLowerCase());
          return (
            r.anio === gestion &&
            mes >= 0 &&
            (mes < 6 ? 1 : 2) === periodo &&
            PUNTOS_SEMAFORO.has(r.colorSemaforo.toLowerCase())
          );
        })
        .sort(
          (a, b) =>
            MESES.indexOf(a.mes.toLowerCase()) -
            MESES.indexOf(b.mes.toLowerCase()),
        );
      const morados = informes.filter(
        (r) => r.colorSemaforo.toLowerCase() === 'morado',
      );
      const premiosUsuario = premios.filter(
        (premio) => premio.idUsuario === usuario.id,
      );
      if (!morados.length && !premiosUsuario.length) continue;

      // Durante un traslado pueden existir dos fichas del mismo mes. Cada mes pesa lo mismo.
      const porMes = new Map<string, number[]>();
      for (const reporte of informes) {
        const mes = reporte.mes.toLowerCase();
        const puntos = porMes.get(mes) ?? [];
        puntos.push(PUNTOS_SEMAFORO.get(reporte.colorSemaforo.toLowerCase())!);
        porMes.set(mes, puntos);
      }
      const promedio = (puntos: number[]) =>
        puntos.reduce((sum, valor) => sum + valor, 0) / puntos.length;
      const score = porMes.size
        ? promedio([...porMes.values()].map(promedio))
        : 0;
      const horas = asignacionesUsuario
        .flatMap((a) => this.asistenciasValidadas(a))
        .reduce(
          (sum, asistencia) => sum + Number(asistencia.horasCalculadas),
          0,
        );
      candidatos.push({
        posicion: 0,
        idUsuario: usuario.id,
        nombreCompleto: [
          usuario.nombres,
          usuario.primerApellido,
          usuario.segundoApellido,
        ]
          .filter(Boolean)
          .join(' '),
        ci: soloGanadores ? '' : usuario.ci,
        carrera: usuario.carrera || 'Carrera no registrada',
        proyecto: reciente.proyecto.nombreProyecto,
        proyectoId: reciente.idProyecto,
        horasSemestre: horas,
        semaforosMorados: morados.length,
        evaluacionInstitucion: calificacionPorUsuario.get(usuario.id) ?? null,
        nivel: horas >= 60 ? 'SUPER_PRO' : horas >= 40 ? 'PRO' : 'JUNIOR',
        score,
        merito: soloGanadores
          ? ''
          : (morados.at(-1)?.observacionesDesempeno ?? ''),
        aprobadoRetiro: premiosUsuario.length > 0,
        premios: premiosUsuario.map((premio) => premio.nombrePremio),
        historial: soloGanadores
          ? []
          : informes.map((r) => ({
              mes: r.mes,
              anio: r.anio,
              color: r.colorSemaforo,
              justificacion: r.observacionesDesempeno ?? '',
            })),
      });
    }

    candidatos.sort(
      (a, b) =>
        b.score - a.score ||
        b.semaforosMorados - a.semaforosMorados ||
        a.nombreCompleto.localeCompare(b.nombreCompleto, 'es') ||
        a.idUsuario - b.idUsuario,
    );
    const podio = candidatos
      .filter((item) => item.premios.length)
      .map((item, index) => ({ ...item, posicion: index + 1 }));
    const rankingCompleto = candidatos
      .filter((item) => item.semaforosMorados > 0)
      .map((item, index) => ({ ...item, posicion: index + 1 }));

    return {
      formula:
        'Promedio mensual del semáforo: Morado 10, Verde 7, Amarillo 4 y Rojo 1.',
      podio,
      rankingCompleto: soloGanadores ? [] : rankingCompleto,
    };
  }

  async confirmarPremioPodio(dto: CreatePremioHistoricoDto) {
    if (!FORMATO_GESTION.test(dto.semestre))
      throw new BadRequestException('Gestión inválida.');

    const postulacion = this.postulacionPremioRepo
      ? await this.postulacionPremioRepo.findOne({
          where: { idUsuario: dto.idUsuario, semestre: dto.semestre },
        })
      : null;

    let proyectoId = dto.proyectoId ?? postulacion?.proyectoId;
    if (!postulacion) {
      const { rankingCompleto } = await this.obtenerRankingDestacados(
        dto.semestre,
      );
      const candidato = rankingCompleto.find(
        ({ idUsuario }) => idUsuario === dto.idUsuario,
      );
      if (!candidato) {
        throw new BadRequestException(
          'El voluntario debe estar postulado por su Catolíder o tener un semáforo morado en esta gestión.',
        );
      }
      proyectoId = candidato.proyectoId;
    }

    const premio = await this.crearPremio({ ...dto, proyectoId });

    if (postulacion && this.postulacionPremioRepo) {
      postulacion.estado = 'OTORGADO';
      await this.postulacionPremioRepo.save(postulacion);
    }

    return premio;
  }

  async obtenerPostulacionesPremio(
    user: { id: number; rol: Role },
    semestreParam?: string,
  ) {
    const semestre = semestreParam || (await this.gestionActual());
    const [periodo, gestion] = semestre.split('/').map(Number);

    const [asignaciones, premios, postulaciones, usuarioActual] =
      await Promise.all([
        this.asignacionRepo.find({
          where: { semestre, activo: true },
          relations: {
            usuario: true,
            proyecto: true,
            semaforos: true,
            asistencias: true,
          },
          order: { id: 'DESC' },
        }),
        this.premioRepo.find({ where: { semestre }, order: { id: 'ASC' } }),
        this.postulacionPremioRepo
          ? this.postulacionPremioRepo.find({
              where: { semestre },
              relations: { postuladoPor: true },
              order: { id: 'DESC' },
            })
          : Promise.resolve([]),
        this.userRepo.findOne({ where: { id: user.id } }),
      ]);

    let asignacionesFiltradas = asignaciones;
    if (user.rol === Role.CATOLIDER) {
      const proyectosCatolider = await this.proyectoRepo.find({
        where: [
          { semestre, catolider_titular_id: user.id },
          { semestre, catolider_aprendiz_id: user.id },
        ],
      });
      const idsProyectos = new Set<number>(proyectosCatolider.map((p) => p.id));
      if (usuarioActual?.proyectoReceptorAsignadoId) {
        idsProyectos.add(usuarioActual.proyectoReceptorAsignadoId);
      }
      asignacionesFiltradas = asignaciones.filter((a) =>
        idsProyectos.has(a.idProyecto),
      );
    }

    const postulacionPorUsuario = new Map(
      postulaciones.map((p) => [p.idUsuario, p]),
    );

    const porUsuario = new Map<number, AsignacionUbicacionEntity[]>();
    for (const asig of asignacionesFiltradas) {
      const prev = porUsuario.get(asig.idUsuario) ?? [];
      prev.push(asig);
      porUsuario.set(asig.idUsuario, prev);
    }

    const filas = [...porUsuario.values()].flatMap((asigs) => {
      const [reciente] = asigs;
      const u = reciente.usuario;
      if (!u) return [];
      const informes = asigs
        .flatMap((a) => a.semaforos ?? [])
        .filter((r) => {
          const mes = MESES.indexOf(r.mes.toLowerCase());
          return (
            r.anio === gestion &&
            mes >= 0 &&
            (mes < 6 ? 1 : 2) === periodo &&
            PUNTOS_SEMAFORO.has(r.colorSemaforo.toLowerCase())
          );
        })
        .sort(
          (a, b) =>
            MESES.indexOf(a.mes.toLowerCase()) -
            MESES.indexOf(b.mes.toLowerCase()),
        );

      const porMes = new Map<string, number[]>();
      for (const reporte of informes) {
        const mes = reporte.mes.toLowerCase();
        const pts = porMes.get(mes) ?? [];
        pts.push(PUNTOS_SEMAFORO.get(reporte.colorSemaforo.toLowerCase())!);
        porMes.set(mes, pts);
      }
      const promedio = (arr: number[]) =>
        arr.reduce((s, v) => s + v, 0) / arr.length;
      const score = porMes.size
        ? Number(promedio([...porMes.values()].map(promedio)).toFixed(2))
        : 0;

      const horas = asigs
        .flatMap((a) => this.asistenciasValidadas(a))
        .reduce((s, ast) => s + Number(ast.horasCalculadas), 0);

      const post = postulacionPorUsuario.get(u.id);
      const premiosUsuario = premios
        .filter((pr) => pr.idUsuario === u.id)
        .map((pr) => pr.nombrePremio);

      return [
        {
          posicion: 0,
          idUsuario: u.id,
          nombreCompleto: [u.nombres, u.primerApellido, u.segundoApellido]
            .filter(Boolean)
            .join(' '),
          ci: u.ci,
          carrera: u.carrera || 'Carrera no registrada',
          proyectoId: reciente.idProyecto,
          proyecto: reciente.proyecto?.nombreProyecto || 'Proyecto Receptor',
          horasSemestre: Number(horas.toFixed(2)),
          score,
          elegiblePremio: score >= UMBRAL_MINIMO_POSTULACION_PREMIO,
          evaluacionesCount: porMes.size,
          postulado: Boolean(post),
          estadoPostulacion: post?.estado ?? null,
          observacionDecision: post?.observacion ?? null,
          postuladoPorNombre: post?.postuladoPor
            ? `${post.postuladoPor.nombres} ${post.postuladoPor.primerApellido}`
            : null,
          premios: premiosUsuario,
          historial: informes.map((r) => ({
            mes: r.mes,
            anio: r.anio,
            color: r.colorSemaforo,
            puntos: PUNTOS_SEMAFORO.get(r.colorSemaforo.toLowerCase()) ?? 0,
            justificacion: r.observacionesDesempeno ?? '',
          })),
        },
      ];
    });

    const filtradas =
      user.rol === Role.ADMIN_PASTORAL
        ? filas.filter((f) => f.postulado)
        : user.rol === Role.CATOLIDER
          ? filas.filter((f) => f.score >= UMBRAL_MINIMO_POSTULACION_PREMIO)
          : filas;

    filtradas.sort(
      (a, b) =>
        b.score - a.score ||
        b.horasSemestre - a.horasSemestre ||
        a.nombreCompleto.localeCompare(b.nombreCompleto, 'es'),
    );

    const ordenadas = filtradas.map((item, idx) => ({
      ...item,
      posicion: idx + 1,
    }));

    return {
      semestre,
      formula:
        'Promedio mensual del semáforo: Morado = 10, Verde = 7, Amarillo = 4, Rojo = 1.',
      candidatos: ordenadas,
    };
  }

  async postularVoluntarioPremio(
    catoliderId: number,
    dto: {
      idUsuario: number;
      proyectoId: number;
      semestre: string;
      postulado: boolean;
    },
  ) {
    if (!this.postulacionPremioRepo) {
      throw new BadRequestException(
        'Repositorio de postulaciones a premio no disponible.',
      );
    }
    if (!FORMATO_GESTION.test(dto.semestre)) {
      throw new BadRequestException('Gestión inválida.');
    }

    const proyecto = await this.proyectoRepo.findOne({
      where: { id: dto.proyectoId },
    });
    const catolider = await this.userRepo.findOne({
      where: { id: catoliderId },
    });
    const esSuProyecto =
      proyecto &&
      (proyecto.catolider_titular_id === catoliderId ||
        proyecto.catolider_aprendiz_id === catoliderId ||
        catolider?.proyectoReceptorAsignadoId === proyecto.id);
    if (!esSuProyecto) {
      throw new ForbiddenException(
        'Solo puedes postular a premio a voluntarios de tu propio proyecto.',
      );
    }

    const existente = await this.postulacionPremioRepo.findOne({
      where: { idUsuario: dto.idUsuario, semestre: dto.semestre },
    });

    if (!dto.postulado) {
      if (!existente) return { postulado: false, estado: null };
      if (existente.estado === 'OTORGADO') {
        throw new ConflictException(
          'Este voluntario ya recibió el premio por Administración Pastoral; no se puede retirar la postulación.',
        );
      }
      await this.postulacionPremioRepo.remove(existente);
      return { postulado: false, estado: null };
    }

    const [periodo, gestion] = dto.semestre.split('/').map(Number);
    const asigsUsuario = await this.asignacionRepo.find({
      where: { idUsuario: dto.idUsuario, semestre: dto.semestre, activo: true },
      relations: { semaforos: true },
    });
    const porMes = new Map<string, number[]>();
    for (const asig of asigsUsuario) {
      for (const r of asig.semaforos ?? []) {
        const mesIdx = MESES.indexOf(r.mes.toLowerCase());
        const pts = PUNTOS_SEMAFORO.get(r.colorSemaforo.toLowerCase());
        if (
          r.anio === gestion &&
          mesIdx >= 0 &&
          (mesIdx < 6 ? 1 : 2) === periodo &&
          pts !== undefined
        ) {
          const mesClave = r.mes.toLowerCase();
          const arr = porMes.get(mesClave) ?? [];
          arr.push(pts);
          porMes.set(mesClave, arr);
        }
      }
    }
    const avg = (arr: number[]) => arr.reduce((s, v) => s + v, 0) / arr.length;
    const score = porMes.size
      ? Number(avg([...porMes.values()].map(avg)).toFixed(2))
      : 0;
    if (score < UMBRAL_MINIMO_POSTULACION_PREMIO) {
      throw new BadRequestException(
        'Solo se pueden postular a premio voluntarios con promedio igual o superior a 8.5 (nivel Morado).',
      );
    }

    if (existente) {
      if (existente.estado === 'OTORGADO') {
        return { postulado: true, estado: 'OTORGADO' };
      }
      existente.estado = 'POSTULADO';
      existente.postuladoPorId = catoliderId;
      existente.proyectoId = dto.proyectoId;
      existente.observacion = null;
      await this.postulacionPremioRepo.save(existente);
      return { postulado: true, estado: 'POSTULADO' };
    }

    const nueva = this.postulacionPremioRepo.create({
      idUsuario: dto.idUsuario,
      proyectoId: dto.proyectoId,
      semestre: dto.semestre,
      postuladoPorId: catoliderId,
      estado: 'POSTULADO',
    });
    await this.postulacionPremioRepo.save(nueva);
    return { postulado: true, estado: 'POSTULADO' };
  }

  async descartarPostulacionPremio(dto: {
    idUsuario: number;
    semestre: string;
    observacion?: string;
  }) {
    if (!this.postulacionPremioRepo) {
      throw new BadRequestException(
        'Repositorio de postulaciones a premio no disponible.',
      );
    }
    const postulacion = await this.postulacionPremioRepo.findOne({
      where: { idUsuario: dto.idUsuario, semestre: dto.semestre },
    });
    if (!postulacion) {
      throw new NotFoundException(
        'Postulación a premio no encontrada para esta gestión.',
      );
    }
    postulacion.estado = 'NO_OTORGADO';
    postulacion.observacion = dto.observacion?.trim() || null;
    await this.postulacionPremioRepo.save(postulacion);
    return {
      idUsuario: dto.idUsuario,
      semestre: dto.semestre,
      estado: 'NO_OTORGADO',
    };
  }

  /** Promedio por voluntario de certificados_fundacion.calificacion_institucion en la gestión (1 decimal). */
  private async calificacionesInstitucion(
    semestre: string,
  ): Promise<Map<number, number>> {
    const filas = await this.certificadoFundacionRepo.find({
      where: { semestre, calificacionInstitucion: Not(IsNull()) },
      select: { idUsuario: true, calificacionInstitucion: true },
    });
    const notas = new Map<number, number[]>();
    for (const f of filas) {
      notas.set(f.idUsuario, [
        ...(notas.get(f.idUsuario) ?? []),
        Number(f.calificacionInstitucion),
      ]);
    }
    return new Map(
      [...notas].map(([id, n]) => [
        id,
        Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10,
      ]),
    );
  }

  private asistenciasValidadas(asignacion: AsignacionUbicacionEntity) {
    return (asignacion.asistencias ?? []).filter(
      ({ estadoAprobacion }) =>
        estadoAprobacion === EstadoAsistencia.APROBADO_CATOLIDER ||
        estadoAprobacion === EstadoAsistencia.CONCILIADO_PASTORAL ||
        String(estadoAprobacion) === 'APROBADO_SUPERVISOR',
    );
  }

  // =========================================================================
  // 3. P-21: FEEDBACK SEMESTRAL Y CERTIFICADOS (RF-23)
  // =========================================================================

  async registrarFeedbackProyecto(
    dto: CreateFeedbackProyectoDto,
    supervisorId: number,
  ): Promise<EvaluacionProyectoEntity> {
    const esBorrador = dto.estado === 'BORRADOR';
    const recibidos = dto.voluntariosRecibidos ?? 0;
    const culminados = dto.voluntariosCulminados ?? 0;
    if (culminados > recibidos) {
      throw new BadRequestException(
        'La cantidad de voluntarios que culminaron supera la cantidad recibida.',
      );
    }
    const continua = dto.solicitaContinuidadConvenio ?? true;
    if (!esBorrador) {
      if (!dto.bloque4ObservacionesSugerenciasLibres?.trim()) {
        throw new BadRequestException('Las observaciones son obligatorias.');
      }
      if (!dto.justificacionContinuidad?.trim()) {
        throw new BadRequestException(
          'La justificación sobre la continuidad del convenio es obligatoria.',
        );
      }
      if (
        continua &&
        (!dto.cuposSolicitadosProximoSemestre ||
          dto.cuposSolicitadosProximoSemestre < 1)
      ) {
        throw new BadRequestException(
          'Indica los cupos solicitados para el próximo semestre.',
        );
      }
    }

    return this.evaluacionRepo.manager.transaction(async (manager) => {
      const proyecto = await manager.findOne(ProyectoReceptorEntity, {
        where: { id: dto.proyectoId, semestre: dto.semestre },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !proyecto ||
        !(await this.proyectosDelSupervisor(supervisorId, [proyecto], manager))
          .length
      ) {
        throw new ForbiddenException(
          'Solo puedes enviar informes de los proyectos que supervisas.',
        );
      }
      const supervisor = await manager.findOne(UserEntity, {
        where: { id: supervisorId },
      });
      const nombreDesdePerfil = supervisor
        ? [
            supervisor.nombres,
            supervisor.primerApellido,
            supervisor.segundoApellido,
          ]
            .filter(Boolean)
            .join(' ')
            .trim()
        : '';
      const nombreResponsableLlenado =
        nombreDesdePerfil ||
        dto.nombreResponsableLlenado?.trim() ||
        'Encargado Receptor';
      const cargoResponsable =
        supervisor?.cargo?.trim() || dto.cargoResponsable?.trim() || null;

      const existente = await this.buscarEvaluacion(
        proyecto.id,
        dto.semestre,
        manager,
      );
      if (existente && existente.estado === 'ENVIADO') {
        throw new ConflictException(
          `Ya llenaste el formulario de informe de este proyecto para el periodo ${dto.semestre}.`,
        );
      }
      const cupos = continua
        ? (dto.cuposSolicitadosProximoSemestre ?? null)
        : null;
      const estadoDestino: 'BORRADOR' | 'ENVIADO' = esBorrador
        ? 'BORRADOR'
        : 'ENVIADO';
      const campos = {
        proyectoId: proyecto.id,
        semestre: dto.semestre,
        estado: estadoDestino,
        voluntariosRecibidos: recibidos,
        voluntariosCulminados: culminados,
        calificacionGrupo: dto.calificacionGrupo ?? null,
        calificacionCatolider: dto.calificacionCatolider ?? null,
        solicitaContinuidadConvenio: continua,
        cuposSolicitadosProximoSemestre: cupos,
        justificacionContinuidad: dto.justificacionContinuidad?.trim() || null,
        bloque4ObservacionesSugerenciasLibres:
          dto.bloque4ObservacionesSugerenciasLibres?.trim() || null,
        nombreResponsableLlenado,
        cargoResponsable,
        documentoRespaldoUrl: dto.documentoRespaldoUrl || null,
      };
      const evaluacion = existente
        ? Object.assign(existente, campos)
        : manager.create(EvaluacionProyectoEntity, campos);
      const guardado = await manager.save(evaluacion);
      if (!esBorrador) {
        await this.notificacionesService.informeProyectoEnviado(
          {
            proyectoNombre: proyecto.nombreProyecto,
            supervisorNombre: guardado.nombreResponsableLlenado,
            continuaConvenio: guardado.solicitaContinuidadConvenio,
            justificacionContinuidad: guardado.justificacionContinuidad,
            semestre: dto.semestre,
          },
          manager,
        );
      }
      return guardado;
    });
  }

  async obtenerInformeReceptor(supervisorId: number, semestre?: string) {
    return this.informesPorProyecto(semestre, supervisorId);
  }

  async listarFeedbackProyectos(semestre?: string) {
    return this.informesPorProyecto(semestre);
  }

  private async informesPorProyecto(semestre?: string, supervisorId?: number) {
    const gestion = semestre ?? (await this.gestionActual());
    const [proyectos, evaluaciones, asignaciones] = await Promise.all([
      this.proyectoRepo.find({
        where: { semestre: gestion },
        order: { nombre_proyecto: 'ASC' },
      }),
      this.evaluacionRepo.find({
        where: { semestre: gestion },
        order: { id: 'DESC' },
      }),
      this.asignacionRepo.find({
        where: { semestre: gestion },
        select: { idProyecto: true },
      }),
    ]);
    const proyectosEnGestion = new Set(
      asignaciones.map(({ idProyecto }) => idProyecto),
    );
    const informes = new Map<number, EvaluacionProyectoEntity>();
    for (const evaluacion of evaluaciones) {
      if (!informes.has(evaluacion.proyectoId))
        informes.set(evaluacion.proyectoId, evaluacion);
    }
    const autorizados =
      supervisorId === undefined
        ? proyectos
        : await this.proyectosDelSupervisor(supervisorId, proyectos);
    const esAdmin = supervisorId === undefined;
    return autorizados
      .filter(
        (proyecto) =>
          proyecto.activo ||
          proyectosEnGestion.has(proyecto.id) ||
          informes.has(proyecto.id),
      )
      .map((proyecto) => {
        const evalRow = informes.get(proyecto.id) ?? null;
        const estadoActual = evalRow?.estado ?? 'SIN_ENVIAR';
        return {
          proyectoId: proyecto.id,
          nombreProyecto: proyecto.nombreProyecto,
          supervisorNombre: proyecto.supervisorNombre,
          semestre: gestion,
          estado: estadoActual,
          informe:
            esAdmin && estadoActual !== 'ENVIADO' ? null : evalRow,
        };
      });
  }

  private async proyectosDelSupervisor(
    usuarioId: number,
    proyectos: ProyectoReceptorEntity[],
    manager = this.proyectoRepo.manager,
  ) {
    const usuario = await manager.findOneBy(UserEntity, { id: usuarioId });
    if (!usuario) return [];
    return proyectos.filter(
      (proyecto) =>
        proyecto.usuarioSupervisorId === usuario.id ||
        (proyecto.usuarioSupervisorId == null &&
          proyecto.id === usuario.proyectoReceptorAsignadoId),
    );
  }

  private buscarEvaluacion(
    proyectoId: number,
    semestre: string,
    manager = this.evaluacionRepo.manager,
  ) {
    return manager.findOne(EvaluacionProyectoEntity, {
      where: { proyectoId, semestre },
      order: { id: 'DESC' },
    });
  }

  private mesActualNombre(): string {
    const nombre = MESES[new Date().getMonth()] ?? 'enero';
    return nombre.charAt(0).toUpperCase() + nombre.slice(1);
  }

  private async gestionActual(): Promise<string> {
    const activa = (await this.gestiones.obtenerOpciones()).activa;
    if (!activa) {
      throw new BadRequestException('No existe una gestión activa configurada.');
    }
    return activa;
  }

  async obtenerFeedbackProyecto(proyectoId: number, semestreParam?: string) {
    const semestre = semestreParam || (await this.gestionActual());
    return this.buscarEvaluacion(proyectoId, semestre);
  }

  async generarPlantillaCertificado(
    usuarioId: number,
    semestre?: string,
    proyectoId?: number,
  ) {
    const gestion = semestre ?? (await this.gestionActual());
    if (!FORMATO_GESTION.test(gestion))
      throw new BadRequestException('Gestión inválida.');

    const [
      asig,
      todasAsignaciones,
      proyectosLiderados,
      premiosHistoricos,
      certsFundacion,
      firmanteNombre,
      firmanteCargo,
    ] = await Promise.all([
      this.asignacionRepo.findOne({
        where: {
          idUsuario: usuarioId,
          semestre: gestion,
          ...(proyectoId ? { idProyecto: proyectoId } : {}),
        },
        relations: { usuario: true, proyecto: true, asistencias: true },
        order: { activo: 'DESC', id: 'DESC' },
      }),
      this.asignacionRepo.find({
        where: { idUsuario: usuarioId },
        relations: { proyecto: true, asistencias: true },
        order: { id: 'ASC' },
      }),
      this.proyectoRepo.find
        ? this.proyectoRepo.find({
            where: [
              { catolider_titular_id: usuarioId },
              { catolider_aprendiz_id: usuarioId },
            ],
            select: { id: true, semestre: true, nombre_proyecto: true },
          })
        : Promise.resolve([]),
      this.premioRepo.find({
        where: { idUsuario: usuarioId },
        order: { id: 'DESC' },
      }),
      this.certificadoFundacionRepo.find({
        where: { idUsuario: usuarioId, semestre: gestion },
        order: { id: 'DESC' },
      }),
      this.parametrosService?.obtener(
        'certificado.firmante_nombre',
        'Fr. Armando Roberto Sejas Escalera OCD',
      ),
      this.parametrosService?.obtener(
        'certificado.firmante_cargo',
        'Director Pastoral de Sede La Paz',
      ),
    ]);

    const usuario =
      asig?.usuario ??
      (await this.userRepo.findOne({ where: { id: usuarioId } }));
    if (!usuario || (!asig && todasAsignaciones.length === 0)) {
      throw new NotFoundException(
        'No hay una asignación para esta persona en el programa.',
      );
    }

    const asignacionesHistoricas =
      Array.isArray(todasAsignaciones) && todasAsignaciones.length > 0
        ? todasAsignaciones
        : asig
          ? [asig]
          : [];
    const baseAsig =
      asig ?? asignacionesHistoricas[asignacionesHistoricas.length - 1];
    const proyectoNombre = baseAsig.proyecto.nombreProyecto;
    const nombreCompleto = [
      usuario.nombres,
      usuario.primerApellido,
      usuario.segundoApellido,
    ]
      .filter(Boolean)
      .join(' ');
    const { ci } = usuario;
    const carrera = usuario.carrera ?? '';

    // Consolidación histórica de horas, gestiones, proyectos y actividades
    const mapaAmbitos = new Map<
      string,
      { proyecto: string; gestiones: Set<string>; actividades: Set<string> }
    >();
    const gestionesHistoricas = new Set<string>();
    let horasHistoricasTotal = 0;

    for (const row of asignacionesHistoricas) {
      gestionesHistoricas.add(row.semestre || gestion);
      const validas = this.asistenciasValidadas(row);
      horasHistoricasTotal += validas.reduce(
        (sum, ast) => sum + Number(ast.horasCalculadas),
        0,
      );
      const nombreProy = row.proyecto?.nombreProyecto || proyectoNombre;
      const entry = mapaAmbitos.get(nombreProy) ?? {
        proyecto: nombreProy,
        gestiones: new Set<string>(),
        actividades: new Set<string>(),
      };
      entry.gestiones.add(row.semestre || gestion);
      const actProyecto = row.proyecto?.actividades_semestre_actual?.trim();
      if (actProyecto) {
        entry.actividades.add(actProyecto);
      } else {
        for (const a of validas) {
          if (a.tareasRealizadas?.trim()) {
            entry.actividades.add(a.tareasRealizadas.trim());
          }
        }
      }
      mapaAmbitos.set(nombreProy, entry);
    }

    const horas = Number(horasHistoricasTotal.toFixed(2));
    const nivelCalc = nivelPorHoras(horas);
    const nivelEtiqueta =
      nivelCalc === 'SUPER_PRO'
        ? 'CATOVOLUNTARIO/A SUPER PRO'
        : nivelCalc === 'PRO'
          ? 'CATOVOLUNTARIO/A PRO'
          : 'CATOVOLUNTARIO/A JUNIOR';

    const gestionesOrdenadas = [...gestionesHistoricas].sort(compararGestion);
    const periodoTexto =
      gestionesOrdenadas.length > 1
        ? `durante las gestiones ${gestionesOrdenadas.join(', ')}`
        : `durante el semestre ${gestionesOrdenadas[0] ?? gestion}`;

    const gestionesCatoliderSet = new Set<string>(
      (Array.isArray(proyectosLiderados) ? proyectosLiderados : [])
        .map((p) => p.semestre)
        .filter(Boolean),
    );
    if (usuario.semestreLiderazgo?.trim()) {
      gestionesCatoliderSet.add(usuario.semestreLiderazgo.trim());
    }
    const gestionesCatolider = [...gestionesCatoliderSet].sort(compararGestion);

    const ambitos = [...mapaAmbitos.values()].map((a) => ({
      proyecto: a.proyecto,
      gestiones: [...a.gestiones].sort(compararGestion),
      actividades: [...a.actividades].join('; '),
    }));

    const fechaEmision = new Intl.DateTimeFormat('es-BO', {
      timeZone: 'America/La_Paz',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    const premios = Array.isArray(premiosHistoricos) ? premiosHistoricos : [];
    const certs = Array.isArray(certsFundacion) ? certsFundacion : [];
    const textoPreformateadoCopiar = [
      'EL SUSCRITO DIRECTOR DE PASTORAL DE SEDE LA PAZ',
      'CERTIFICA:',
      '',
      `Que el/la estudiante ${nombreCompleto}, con cédula de identidad N° ${ci}, de la carrera de ${carrera || 'Pregrado UCB'}, participó del Programa de CATOVOLUNTARIOS, cumpliendo un total de ${horas} horas de acción voluntaria, ${periodoTexto}, lo que lo/la califica como ${nivelEtiqueta}.`,
      ambitos.length
        ? `Ámbitos: ${ambitos.map((a) => `${a.proyecto} (${a.gestiones.join(', ')})`).join('; ')}.`
        : '',
      gestionesCatolider.length
        ? `Además, se desempeñó como CATOLÍDER en la(s) gestión(es): ${gestionesCatolider.join(', ')}.`
        : '',
      '',
      `La Paz, ${fechaEmision}.`,
      firmanteNombre || 'Fr. Armando Roberto Sejas Escalera OCD',
      firmanteCargo || 'Director Pastoral de Sede La Paz',
    ]
      .filter(Boolean)
      .join('\n');

    return {
      usuarioId,
      nombreCompleto,
      ci,
      carrera,
      proyectoReceptor: proyectoNombre,
      semestre: gestion,
      horasCumplidas: horas,
      nivelTexto: nivelEtiqueta,
      periodoTexto,
      ambitos,
      gestionesCatolider,
      fechaEmision,
      firmanteNombre:
        firmanteNombre || 'Fr. Armando Roberto Sejas Escalera OCD',
      firmanteCargo: firmanteCargo || 'Director Pastoral de Sede La Paz',
      distincionPremio: premios[0]?.nombrePremio,
      premios,
      certificadosFundacion: certs.map((c) => ({
        id: c.id,
        nombreArchivo: c.nombreArchivo,
        urlPdf: c.urlPdf,
        fechaSubida: c.createdAt,
        observaciones: c.observaciones,
      })),
      actividadesRealizadas: ambitos
        .map((a) => `${a.proyecto}: ${a.actividades}`)
        .filter(Boolean)
        .join(' | '),
      textoPreformateadoCopiar,
    };
  }

  async obtenerPlantillasLote(
    proyectoId?: number,
    semestreParam?: string,
  ) {
    const semestre = semestreParam || (await this.gestionActual());
    const where: FindOptionsWhere<AsignacionUbicacionEntity> = { semestre };
    if (proyectoId) {
      where.idProyecto = proyectoId;
    }

    const asignaciones = await this.asignacionRepo.find({
      where,
      relations: {
        usuario: true,
        proyecto: true,
        asistencias: true,
      },
    });

    const todosPremios = await this.premioRepo.find({
      where: { semestre },
    });

    const certsFundacion = await this.certificadoFundacionRepo.find({
      where: { semestre },
    });

    const identidad = (asig: AsignacionUbicacionEntity) =>
      asig.idUsuario + ':' + asig.idProyecto;
    const elegibles = new Map<string, AsignacionUbicacionEntity>();
    for (const asignacion of asignaciones) {
      if (!asignacion.usuario) continue;
      const clave = identidad(asignacion);
      const previa = elegibles.get(clave);
      if (
        !previa ||
        Number(asignacion.activo) > Number(previa.activo) ||
        (asignacion.activo === previa.activo && asignacion.id > previa.id)
      ) {
        elegibles.set(clave, asignacion);
      }
    }
    return Array.from(elegibles.values(), (asig) => {
      const u = asig.usuario;
      const nombreCompleto = u
        ? `${u.nombres} ${u.primerApellido} ${u.segundoApellido || ''}`.trim()
        : 'Estudiante Voluntario';
      const ci = u?.ci || 'N/D';
      const carrera = u?.carrera || 'Carrera UCB';
      const proyectoNombre = asig.proyecto?.nombreProyecto || 'Centro Aliado';
      const horas = this.asistenciasValidadas(asig).reduce(
        (sum, ast) => sum + Number(ast.horasCalculadas),
        0,
      );

      const premio = todosPremios.find((p) => p.idUsuario === u?.id);
      const certFundacion = certsFundacion.find(
        (c) => c.idUsuario === u?.id && c.idProyecto === asig.idProyecto,
      );

      return {
        idUsuario: asig.idUsuario,
        proyectoId: asig.idProyecto,
        nombreCompleto,
        ci,
        carrera,
        proyectoReceptor: proyectoNombre,
        semestre,
        horasCumplidas: horas,
        distincionPremio: premio?.nombrePremio || 'Voluntariado Concluido',
        certificadoFundacionUrl: certFundacion?.urlPdf || null,
        certificadoFundacionArchivo: certFundacion?.nombreArchivo || null,
        textoCertificado: `Por cuanto ${nombreCompleto} (CI: ${ci}), estudiante de ${carrera}, ha cumplido satisfactoriamente ${horas} horas de voluntariado en "${proyectoNombre}".`,
      };
    });
  }

  // =========================================================================
  // 4. CERTIFICADOS DE FUNDACIÓN (Subidos por Proyecto Receptor)
  // =========================================================================

  async obtenerPanelReceptorCertificados(
    usuarioId: number,
    semestreParam?: string,
    proyectoIdParam?: number,
  ) {
    const semestre = semestreParam || (await this.gestionActual());
    const actor = await this.userRepo.findOne({ where: { id: usuarioId } });
    if (!actor) {
      throw new NotFoundException('Usuario autenticado no encontrado');
    }

    const esAdmin = actor.rol === Role.ADMIN_PASTORAL;
    const proyectosRaw = esAdmin
      ? await this.proyectoRepo.find({
          relations: { institucion: true },
          order: { nombre_proyecto: 'ASC' },
        })
      : [];
    const proyectosDisponibles = proyectosRaw.map((p) => ({
      id: p.id,
      nombreProyecto: p.nombreProyecto,
      institucionMatriz: p.institucion?.nombre_institucion || p.nombreProyecto,
      semestre: p.semestre,
    }));

    const proyectoId = esAdmin
      ? proyectoIdParam ||
        actor.proyectoReceptorAsignadoId ||
        proyectosDisponibles[0]?.id
      : proyectoIdParam ||
        actor.proyectoReceptorAsignadoId ||
        (
          await this.proyectoRepo.findOneBy({
            usuarioSupervisorId: usuarioId,
            semestre,
          })
        )?.id;

    if (!proyectoId) {
      return {
        semestre,
        proyecto: null,
        proyectosDisponibles,
        voluntarios: [],
      };
    }

    const proyecto = await this.proyectoRepo.findOne({
      where: { id: proyectoId },
      relations: { institucion: true },
    });
    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto receptor con ID ${proyectoId} no encontrado`,
      );
    }

    if (!esAdmin)
      await this.verificarProyectoSupervisor(proyecto.id, usuarioId);
    const asignaciones = await this.asignacionRepo.find({
      where: {
        idProyecto: proyectoId,
        semestre,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      },
      relations: { usuario: true, asistencias: true },
      order: { id: 'ASC' },
    });

    const certificados = await this.certificadoFundacionRepo.find({
      where: { idProyecto: proyectoId, semestre },
      relations: { usuarioSubidor: true },
      order: { id: 'DESC' },
    });

    const certPorUsuario = new Map<number, CertificadoFundacionEntity>();
    for (const cert of certificados) {
      if (!certPorUsuario.has(cert.idUsuario)) {
        certPorUsuario.set(cert.idUsuario, cert);
      }
    }

    const voluntarios = asignaciones.flatMap((a) => {
      const volUser = a.usuario;
      if (!volUser || volUser.rol !== Role.VOLUNTARIO) return [];
      const horasCumplidas = Number(
        (a.asistencias || [])
          .filter(
            (reg) =>
              reg.estadoAprobacion !== EstadoAsistencia.OBSERVADO_CATOLIDER,
          )
          .reduce((acc, reg) => acc + Number(reg.horasCalculadas || 0), 0)
          .toFixed(2),
      );
      const cert = certPorUsuario.get(a.idUsuario) || null;
      return [
        {
          asignacionId: a.id,
          usuarioId: a.idUsuario,
          nombreCompleto:
            `${volUser.nombres} ${volUser.primerApellido} ${volUser.segundoApellido || ''}`.trim(),
          ci: volUser.ci,
          carrera: volUser.carrera,
          horasCumplidas,
          certificado: cert
            ? {
                id: cert.id,
                urlPdf: cert.urlPdf,
                nombreArchivo: cert.nombreArchivo,
                semestre: cert.semestre,
                observaciones: cert.observaciones || '',
                createdAt: cert.createdAt,
                updatedAt: cert.updatedAt,
              }
            : null,
        },
      ];
    });

    return {
      semestre,
      proyecto: {
        id: proyecto.id,
        nombreProyecto: proyecto.nombreProyecto,
        institucionMatriz:
          proyecto.institucion?.nombre_institucion || proyecto.nombreProyecto,
        semestre: proyecto.semestre,
      },
      proyectosDisponibles,
      voluntarios,
    };
  }

  validarPdf(file?: Express.Multer.File): asserts file is Express.Multer.File {
    if (
      !file ||
      file.mimetype !== 'application/pdf' ||
      !file.originalname.toLowerCase().endsWith('.pdf') ||
      file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-'
    ) {
      throw new BadRequestException('Selecciona un archivo PDF válido.');
    }
  }

  async verificarProyectoSupervisor(proyectoId: number, supervisorId: number) {
    const proyecto = await this.proyectoRepo.findOneBy({ id: proyectoId });
    if (
      !proyecto ||
      !(await this.proyectosDelSupervisor(supervisorId, [proyecto])).length
    )
      throw new ForbiddenException(
        'Solo puedes gestionar el proyecto que supervisas.',
      );
    return proyecto;
  }

  async subirCertificadoFundacion(
    file: Express.Multer.File,
    proyectoId: number,
    usuarioId: number,
    semestreParam?: string,
    subidoPor?: number,
    observaciones?: string,
    calificacionInstitucion?: number | null,
  ): Promise<CertificadoFundacionEntity> {
    const semestre = semestreParam || (await this.gestionActual());
    if (
      calificacionInstitucion !== undefined &&
      calificacionInstitucion !== null &&
      !(
        Number.isInteger(calificacionInstitucion) &&
        calificacionInstitucion >= 1 &&
        calificacionInstitucion <= 5
      )
    ) {
      throw new BadRequestException(
        'La calificación de la institución debe ser un número entero de 1 a 5.',
      );
    }
    this.validarPdf(file);
    const actor = subidoPor
      ? await this.userRepo.findOneBy({ id: subidoPor })
      : undefined;
    const proyectoIdFinal = proyectoId || actor?.proyectoReceptorAsignadoId;
    if (!proyectoIdFinal)
      throw new BadRequestException('Selecciona un proyecto receptor.');
    if (
      actor &&
      [Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO].includes(actor.rol)
    ) {
      await this.verificarProyectoSupervisor(proyectoIdFinal, actor.id);
    }
    const asignacion = await this.asignacionRepo.findOne({
      where: { idProyecto: proyectoIdFinal, idUsuario: usuarioId, semestre },
      relations: { usuario: true, proyecto: true },
    });
    if (!asignacion?.usuario)
      throw new NotFoundException(
        'No se encontró la asignación en esta gestión.',
      );
    const { usuario, proyecto } = asignacion;

    // Subir a Storage (Cloudflare R2 o uploads local)
    const uploadResult = await this.storageService.uploadFile(
      file,
      'certificados-fundacion',
    );

    let cert = await this.certificadoFundacionRepo.findOne({
      where: { idProyecto: proyectoIdFinal, idUsuario: usuarioId, semestre },
    });

    if (cert) {
      cert.urlPdf = uploadResult.url;
      cert.nombreArchivo = file.originalname;
      if (subidoPor) cert.subidoPor = subidoPor;
      if (observaciones !== undefined) cert.observaciones = observaciones;
      if (calificacionInstitucion !== undefined)
        cert.calificacionInstitucion = calificacionInstitucion;
    } else {
      cert = this.certificadoFundacionRepo.create({
        idProyecto: proyectoIdFinal,
        idUsuario: usuarioId,
        semestre,
        urlPdf: uploadResult.url,
        nombreArchivo: file.originalname,
        subidoPor,
        observaciones,
        calificacionInstitucion: calificacionInstitucion ?? null,
      });
    }

    const guardado = await this.certificadoFundacionRepo.save(cert);

    // Disparar notificación a Admin Pastoral
    try {
      await this.notificacionesService.certificadoFundacionSubido({
        proyectoNombre: proyecto.nombreProyecto,
        voluntarioNombre: `${usuario.nombres} ${usuario.primerApellido}`,
        semestre,
      });
    } catch (err) {
      console.error(
        'Error al emitir notificación de certificado de fundación:',
        err,
      );
    }

    return guardado;
  }

  async obtenerCertificadosFundacionPorProyecto(
    proyectoId: number,
    semestre?: string,
  ) {
    const where: FindOptionsWhere<CertificadoFundacionEntity> = {
      idProyecto: proyectoId,
    };
    if (semestre) where.semestre = semestre;
    return await this.certificadoFundacionRepo.find({
      where,
      relations: { usuario: true, usuarioSubidor: true },
      order: { id: 'DESC' },
    });
  }

  async obtenerCertificadosFundacionPorUsuario(
    usuarioId: number,
    semestre?: string,
  ) {
    const where: FindOptionsWhere<CertificadoFundacionEntity> = {
      idUsuario: usuarioId,
    };
    if (semestre) where.semestre = semestre;
    return await this.certificadoFundacionRepo.find({
      where,
      relations: { proyecto: true, usuarioSubidor: true },
      order: { id: 'DESC' },
    });
  }

  async listarTodosCertificadosFundacion(
    semestre?: string,
    proyectoId?: number,
  ) {
    const where: FindOptionsWhere<CertificadoFundacionEntity> = {};
    if (semestre) where.semestre = semestre;
    if (proyectoId) where.idProyecto = proyectoId;
    return await this.certificadoFundacionRepo.find({
      where,
      relations: { usuario: true, proyecto: true, usuarioSubidor: true },
      order: { id: 'DESC' },
    });
  }

  async eliminarCertificadoFundacion(id: number, supervisorId?: number) {
    const cert = await this.certificadoFundacionRepo.findOne({ where: { id } });
    if (!cert) {
      throw new NotFoundException(`Certificado con ID ${id} no encontrado`);
    }
    if (supervisorId !== undefined)
      await this.verificarProyectoSupervisor(cert.idProyecto, supervisorId);
    await this.certificadoFundacionRepo.delete(id);
    return {
      success: true,
      message: 'Certificado de fundación eliminado correctamente',
    };
  }
}
