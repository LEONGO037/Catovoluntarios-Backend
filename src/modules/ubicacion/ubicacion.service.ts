import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { GestionesService } from '../gestiones/gestiones.service';
import { Role } from '../../common/enums/role.enum';
import type { RequestUser } from '../../common/decorators/get-user.decorator';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { bloquearExpediente, consultarHabilitacion } from '../documentos/habilitacion-campo';
import {
  AsignacionUbicacionEntity,
  CondicionVoluntario,
  EstadoAsignacion,
} from './entities/asignacion-ubicacion.entity';
import {
  HistorialReasignacionEntity,
  MotivoTraslado,
} from './entities/historial-reasignacion.entity';
import {
  NotificacionMovimientoEntity,
  TipoNotificacionMovimiento,
} from './entities/notificacion-movimiento.entity';
import { ProyectoReceptorEntity } from '../proyectos/entities/proyecto-receptor.entity';
import { NotificacionEntity } from '../notificaciones/notificacion.entity';
import { AsignarUbicacionDto } from './dto/asignar-ubicacion.dto';
import { ReasignarUbicacionDto } from './dto/reasignar-ubicacion.dto';
import { FilterPostulantesAdmitidosDto } from './dto/filter-postulantes-admitidos.dto';
import { NotificacionQueryDto } from './dto/notificacion-query.dto';
import { FilterHistorialReasignacionesDto } from './dto/filter-historial-reasignaciones.dto';
import { BajaAbandonoDto } from './dto/baja-abandono.dto';

export interface HorarioEntrevistaResumen {
  dia: string;
  horaInicio: string;
  horaFin: string;
}

export interface ResumenPostulacionUbicacion {
  id: number;
  codigoPostulacion: string;
  semestre: string;
  tipoRelacionUcb: string | null;
  carrera: string;
  unidadTrabajo: string | null;
  zonaResidencia: string | null;
  edadCalculada: number | null;
  numeroMaterias: number;
  tieneMateriasPesadas: boolean;
  detalleMateriasPesadas: string | null;
  actividadesExtracurriculares: number;
  detalleActividades: string | null;
  experienciaPrevia: boolean;
  detalleExperiencia: string | null;
  habilidadesDestacadas: string[];
  habilidadesOtras: string | null;
  conocimientoComputacion: boolean;
  tresPalabrasPersonalidad: string[];
  alergiasCondicionesMedicas: string | null;
  poblacionesInteres: string[];
  requiereAutorizacionPadres: boolean;
  autorizacionPadresConfirmada: boolean;
  estadoPostulacion: string;
  observacionesPostulacion: string | null;
}

export interface ResumenEntrevistaUbicacion {
  id: number;
  fechaHoraProgramada: string | null;
  estado: string;
  catoliderId: number | null;
  catoliderNombre: string | null;
  aperturaReligiosaEscala: number | null;
  proyectoReceptorSugeridoId: number | null;
  proyectoSugeridoNombre: string | null;
  observacionesMotivacion: string | null;
  observacionesCompromiso: string | null;
  observacionesTrabajoEquipo: string | null;
  observacionesRecomendaciones: string | null;
  dictamen: string | null;
  manejoTransporte: string | null;
  tiempoSemanal: string | null;
  horariosDisponibles: HorarioEntrevistaResumen[];
}

export interface EstudianteDemografico {
  id_usuario: number;
  nombre_completo: string;
  ci: string;
  celular: string;
  carrera: string;
  edad: number | null;
  condicion: CondicionVoluntario;
  poblacion_sugerida: string;
  poblacionesSugeridas: string[];
  poblacionInteres: string[];
  proyectoSugerido: string | null;
  proyectoSugeridoId: number | null;
  entrevistaId: number | null;
  resumenEntrevista: ResumenEntrevistaUbicacion | null;
  postulacionId: number | null;
  resumenPostulacion: ResumenPostulacionUbicacion | null;
  observadoPsicologia: boolean;
  dictamenPsicologico: string | null;
}

export interface VoluntarioAsignadoDetalle {
  id_asignacion: number;
  id_usuario: number;
  semestre: string;
  nombre: string;
  celular: string;
  carrera: string;
  condicion: CondicionVoluntario;
  edad: number | null;
  horario_comprometido: string;
  poliza_validada: boolean;
  induccion_completada: boolean;
  habilitado_campo: boolean;
  estado: EstadoAsignacion;
}

export interface BalanceDemografico {
  id_proyecto: number;
  nombre_proyecto: string;
  semestre: string;
  cupo_maximo_voluntarios: number;
  total_asignados_activos: number;
  cupos_disponibles: number;
  porcentaje_ocupacion: number;
  balance_condicion: {
    nuevos: number;
    antiguos: number;
    porcentaje_nuevos: number;
    porcentaje_antiguos: number;
  };
  distribucion_carreras: {
    carrera: string;
    cantidad: number;
    porcentaje: number;
  }[];
  promedio_edad: number;
  resumen_habilitacion_campo: {
    habilitados: number;
    pendientes: number;
    porcentaje_habilitados: number;
  };
}

interface GestionActivaInfo {
  semestre: string;
  fechaInicio: Date | null;
}

interface DatosBasicosUsuario {
  id_usuario: number;
  nombre_completo: string;
  ci: string;
  celular: string;
  carrera: string;
}

interface RawCandidatoRow {
  user_id: number;
  nombres: string | null;
  primer_apellido: string | null;
  segundo_apellido: string | null;
  ci: string | null;
  celular: string | null;
  carrera: string | null;
  postulacion_id: number | null;
  codigo_postulacion: string | null;
  postulacion_semestre: string | null;
  tipo_relacion_ucb: string | null;
  unidad_trabajo: string | null;
  zona_residencia: string | null;
  edad_real: number | string | null;
  numero_materias: number | string | null;
  tiene_materias_pesadas: boolean | null;
  detalle_materias_pesadas: string | null;
  actividades_extracurriculares: number | string | null;
  detalle_actividades: string | null;
  experiencia_voluntariado_previa: boolean | null;
  detalle_experiencia: string | null;
  habilidades_destacadas: unknown;
  habilidades_otras: string | null;
  conocimiento_computacion: boolean | null;
  tres_palabras_personalidad: unknown;
  alergias_condiciones_medicas: string | null;
  poblaciones_interes: unknown;
  requiere_autorizacion_padres: boolean | null;
  autorizacion_padres_confirmada: boolean | null;
  estado_postulacion: string | null;
  observaciones_postulacion: string | null;
  entrevista_id: number | null;
  entrevista_catolider_id: number | null;
  entrevista_catolider_nombre: string | null;
  entrevista_fecha_hora: string | Date | null;
  entrevista_estado: string | null;
  apertura_religiosa_escala: number | string | null;
  proyecto_receptor_sugerido_id: number | string | null;
  proyecto_sugerido_nombre: string | null;
  observaciones_motivacion: string | null;
  observaciones_compromiso: string | null;
  observaciones_trabajo_equipo: string | null;
  observaciones_recomendaciones: string | null;
  entrevista_dictamen: string | null;
  manejo_transporte: string | null;
  tiempo_semanal: string | null;
  entrevista_horarios_disponibles: unknown;
  dictamen_psicologico: string | null;
  poblaciones_sugeridas: unknown;
  asignaciones_previas: number | string | null;
}

const ETIQUETAS_MOTIVO: Record<string, string> = {
  [MotivoTraslado.CRUCE_MATERIAS]: 'Cruce con materias universitarias',
  [MotivoTraslado.DIFICULTAD_TRANSPORTE]: 'Dificultad de transporte/distancia',
  [MotivoTraslado.SOLICITUD_SUPERVISOR]: 'Solicitud de supervisor del centro',
  [MotivoTraslado.INCOMPATIBILIDAD_PERFIL]: 'Incompatibilidad de perfil',
  [MotivoTraslado.OTRO_JUSTIFICADO]: 'Otro justificado',
  [MotivoTraslado.OTRO]: 'Otro',
};

const MENSAJE_ETAPA_FINALIZADA =
  'La etapa de ubicación ya fue finalizada por Administración Pastoral.';

@Injectable()
export class UbicacionService {
  private readonly logger = new Logger(UbicacionService.name);

  constructor(
    @InjectRepository(AsignacionUbicacionEntity)
    private readonly asignacionRepository: Repository<AsignacionUbicacionEntity>,
    @InjectRepository(HistorialReasignacionEntity)
    private readonly historialRepository: Repository<HistorialReasignacionEntity>,
    @InjectRepository(NotificacionMovimientoEntity)
    private readonly notificacionRepository: Repository<NotificacionMovimientoEntity>,
    @InjectRepository(ProyectoReceptorEntity)
    private readonly proyectoRepository: Repository<ProyectoReceptorEntity>,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly gestionesService?: GestionesService,
  ) {}

  private toUtcDayMs(date: Date): number {
    return Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate(),
    );
  }

  private parseStringArray(value: unknown): string[] {
    if (!value) return [];
    if (Array.isArray(value)) {
      return value
        .map((item) => String(item).trim())
        .filter((item) => item.length > 0);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            return parsed
              .map((item) => String(item).trim())
              .filter((item) => item.length > 0);
          }
        } catch {
          // Continuar con separadores planos
        }
      }
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        return trimmed
          .slice(1, -1)
          .split(',')
          .map((item) => item.replace(/^"(.*)"$/, '$1').trim())
          .filter((item) => item.length > 0);
      }
      return trimmed
        .split(/[,;]/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }
    return [];
  }

  private parseHorariosEntrevista(value: unknown): HorarioEntrevistaResumen[] {
    if (!value) return [];
    let arr: unknown[] = [];
    if (Array.isArray(value)) {
      arr = value;
    } else if (typeof value === 'string') {
      try {
        const parsed: unknown = JSON.parse(value);
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        return [];
      }
    }
    return arr.filter(
      (item): item is HorarioEntrevistaResumen =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as HorarioEntrevistaResumen).dia === 'string' &&
        typeof (item as HorarioEntrevistaResumen).horaInicio === 'string' &&
        typeof (item as HorarioEntrevistaResumen).horaFin === 'string',
    );
  }

  private async obtenerGestionActivaInfo(
    semestreParam?: string,
    gestionParam?: string,
    manager?: EntityManager,
  ): Promise<GestionActivaInfo> {
    const explicit = semestreParam?.trim() || gestionParam?.trim();
    const runner = manager ?? this.dataSource;

    if (runner && typeof runner.query === 'function') {
      try {
        if (explicit) {
          const rows: { fecha_inicio?: string | Date }[] = await runner.query(
            'SELECT fecha_inicio FROM semestres WHERE codigo = $1 OR nombre ILIKE $2 ORDER BY fecha_inicio DESC LIMIT 1',
            [explicit, `%${explicit}%`],
          );
          const fechaInicio = rows?.[0]?.fecha_inicio
            ? new Date(rows[0].fecha_inicio)
            : null;
          return {
            semestre: explicit,
            fechaInicio:
              fechaInicio && !Number.isNaN(fechaInicio.getTime())
                ? fechaInicio
                : null,
          };
        }

        const rows: {
          codigo?: string;
          nombre?: string;
          fecha_inicio?: string | Date;
        }[] = await runner.query(
          'SELECT codigo, nombre, fecha_inicio FROM semestres WHERE activo = TRUE ORDER BY fecha_inicio DESC LIMIT 1',
        );
        const row = rows?.[0];
        if (row?.codigo || row?.nombre) {
          const match = row.nombre?.match(/[12]\/\d{4}/);
          const fechaInicio = row.fecha_inicio
            ? new Date(row.fecha_inicio)
            : null;
          return {
            semestre:
              row.codigo?.trim() || (match ? match[0] : row.nombre!.trim()),
            fechaInicio:
              fechaInicio && !Number.isNaN(fechaInicio.getTime())
                ? fechaInicio
                : null,
          };
        }
      } catch (error) {
        this.logger.error(
          'Error al consultar la gestión activa en semestres:',
          error instanceof Error ? error.stack : String(error),
        );
        throw error;
      }
      if (!explicit) {
        throw new BadRequestException(
          'No existe una gestión activa configurada en el sistema.',
        );
      }
    }

    const now = new Date();
    return {
      semestre:
        explicit || `${now.getMonth() < 6 ? 1 : 2}/${now.getFullYear()}`,
      fechaInicio: null,
    };
  }

  private async getDatosUsuario(
    idUsuario: number,
    runner?: EntityManager | DataSource,
  ): Promise<DatosBasicosUsuario> {
    const executor = runner ?? this.dataSource;
    if (executor && typeof executor.query === 'function') {
      try {
        const rows: {
          id: number;
          nombres: string | null;
          primer_apellido: string | null;
          segundo_apellido: string | null;
          ci: string | null;
          telefono: string | null;
          carrera: string | null;
        }[] = await executor.query(
          `SELECT id, nombres, primer_apellido, segundo_apellido, ci, telefono, carrera
             FROM usuarios
            WHERE id = $1
            LIMIT 1`,
          [idUsuario],
        );
        const u = rows?.[0];
        if (u) {
          const nombre = [u.nombres, u.primer_apellido, u.segundo_apellido]
            .filter(Boolean)
            .join(' ')
            .trim();
          return {
            id_usuario: Number(u.id),
            nombre_completo: nombre || `Voluntario #${idUsuario}`,
            ci: u.ci || '',
            celular: u.telefono || '',
            carrera: u.carrera || 'Sin registrar',
          };
        }
      } catch (error) {
        this.logger.error(
          `Error al consultar datos básicos del usuario ${idUsuario}:`,
          error instanceof Error ? error.stack : String(error),
        );
        throw error;
      }
    }

    return {
      id_usuario: idUsuario,
      nombre_completo: `Voluntario #${idUsuario}`,
      ci: '',
      celular: '',
      carrera: 'Sin registrar',
    };
  }

  private async getEdadesUsuariosMap(
    userIds: number[],
  ): Promise<Map<number, number>> {
    const mapa = new Map<number, number>();
    if (
      userIds.length === 0 ||
      !this.dataSource ||
      typeof this.dataSource.query !== 'function'
    ) {
      return mapa;
    }

    try {
      const rows: { user_id: number; edad_real: number | string | null }[] =
        await this.dataSource.query(
          `SELECT DISTINCT ON (u.id)
                  u.id AS user_id,
                  COALESCE(
                    p.edad_calculada,
                    CASE
                      WHEN pv.fecha_nacimiento IS NOT NULL
                      THEN EXTRACT(YEAR FROM age(CURRENT_DATE, pv.fecha_nacimiento))::int
                      ELSE NULL
                    END
                  ) AS edad_real
             FROM usuarios u
             LEFT JOIN postulaciones p ON p.user_id = u.id
             LEFT JOIN perfiles_voluntario pv ON pv.user_id = u.id
            WHERE u.id = ANY($1)
            ORDER BY u.id ASC, p.id DESC NULLS LAST`,
          [userIds],
        );

      for (const row of rows) {
        if (row.edad_real !== null && row.edad_real !== undefined) {
          mapa.set(Number(row.user_id), Number(row.edad_real));
        }
      }
    } catch (error) {
      this.logger.error(
        'Error al consultar edades de usuarios en UbicacionService:',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }

    return mapa;
  }

  private mapearFilaCandidato(r: RawCandidatoRow): EstudianteDemografico {
    const nombre = [r.nombres, r.primer_apellido, r.segundo_apellido]
      .filter(Boolean)
      .join(' ')
      .trim();

    const poblacionesSugeridas = this.parseStringArray(r.poblaciones_sugeridas);
    const poblacionInteres = this.parseStringArray(r.poblaciones_interes);
    const habilidadesDestacadas = this.parseStringArray(
      r.habilidades_destacadas,
    );
    const tresPalabrasPersonalidad = this.parseStringArray(
      r.tres_palabras_personalidad,
    );

    const edadCalculada =
      r.edad_real !== null && r.edad_real !== undefined
        ? Number(r.edad_real)
        : null;

    const postulacionId = r.postulacion_id ? Number(r.postulacion_id) : null;
    const entrevistaId = r.entrevista_id ? Number(r.entrevista_id) : null;
    const proyectoSugeridoId = r.proyecto_receptor_sugerido_id
      ? Number(r.proyecto_receptor_sugerido_id)
      : null;
    const proyectoSugerido = r.proyecto_sugerido_nombre
      ? String(r.proyecto_sugerido_nombre)
      : null;

    const dictamenPsicologico = r.dictamen_psicologico
      ? String(r.dictamen_psicologico)
      : null;
    const observadoPsicologia = dictamenPsicologico === 'OBSERVADO';

    const resumenPostulacion: ResumenPostulacionUbicacion | null = postulacionId
      ? {
          id: postulacionId,
          codigoPostulacion: r.codigo_postulacion || '',
          semestre: r.postulacion_semestre || '',
          tipoRelacionUcb: r.tipo_relacion_ucb || null,
          carrera: r.carrera || 'General',
          unidadTrabajo: r.unidad_trabajo || null,
          zonaResidencia: r.zona_residencia || null,
          edadCalculada,
          numeroMaterias: Number(r.numero_materias ?? 0),
          tieneMateriasPesadas: Boolean(r.tiene_materias_pesadas),
          detalleMateriasPesadas: r.detalle_materias_pesadas || null,
          actividadesExtracurriculares: Number(
            r.actividades_extracurriculares ?? 0,
          ),
          detalleActividades: r.detalle_actividades || null,
          experienciaPrevia: Boolean(r.experiencia_voluntariado_previa),
          detalleExperiencia: r.detalle_experiencia || null,
          habilidadesDestacadas,
          habilidadesOtras: r.habilidades_otras || null,
          conocimientoComputacion: Boolean(r.conocimiento_computacion),
          tresPalabrasPersonalidad,
          alergiasCondicionesMedicas: r.alergias_condiciones_medicas || null,
          poblacionesInteres: poblacionInteres,
          requiereAutorizacionPadres: Boolean(r.requiere_autorizacion_padres),
          autorizacionPadresConfirmada: Boolean(
            r.autorizacion_padres_confirmada,
          ),
          estadoPostulacion: r.estado_postulacion || 'APTO_ENTREVISTA',
          observacionesPostulacion: r.observaciones_postulacion || null,
        }
      : null;

    const fechaEntrevista = r.entrevista_fecha_hora
      ? new Date(r.entrevista_fecha_hora)
      : null;
    const resumenEntrevista: ResumenEntrevistaUbicacion | null = entrevistaId
      ? {
          id: entrevistaId,
          fechaHoraProgramada:
            fechaEntrevista && !Number.isNaN(fechaEntrevista.getTime())
              ? fechaEntrevista.toISOString()
              : null,
          estado: r.entrevista_estado || 'PROGRAMADA',
          catoliderId: r.entrevista_catolider_id
            ? Number(r.entrevista_catolider_id)
            : null,
          catoliderNombre: r.entrevista_catolider_nombre?.trim() || null,
          aperturaReligiosaEscala:
            r.apertura_religiosa_escala !== null &&
            r.apertura_religiosa_escala !== undefined
              ? Number(r.apertura_religiosa_escala)
              : null,
          proyectoReceptorSugeridoId: proyectoSugeridoId,
          proyectoSugeridoNombre: proyectoSugerido,
          observacionesMotivacion: r.observaciones_motivacion || null,
          observacionesCompromiso: r.observaciones_compromiso || null,
          observacionesTrabajoEquipo: r.observaciones_trabajo_equipo || null,
          observacionesRecomendaciones: r.observaciones_recomendaciones || null,
          dictamen: r.entrevista_dictamen || null,
          manejoTransporte: r.manejo_transporte || null,
          tiempoSemanal: r.tiempo_semanal || null,
          horariosDisponibles: this.parseHorariosEntrevista(
            r.entrevista_horarios_disponibles,
          ),
        }
      : null;

    const poblacionSugeridaTexto =
      poblacionesSugeridas.length > 0
        ? poblacionesSugeridas.join(', ')
        : 'General';

    return {
      id_usuario: Number(r.user_id),
      nombre_completo: nombre || `Voluntario #${r.user_id}`,
      ci: r.ci || '',
      celular: r.celular || '',
      carrera: r.carrera || 'General',
      edad: edadCalculada,
      condicion:
        Number(r.asignaciones_previas ?? 0) > 0
          ? CondicionVoluntario.ANTIGUO
          : CondicionVoluntario.NUEVO,
      poblacion_sugerida: poblacionSugeridaTexto,
      poblacionesSugeridas,
      poblacionInteres,
      proyectoSugerido,
      proyectoSugeridoId,
      entrevistaId,
      resumenEntrevista,
      postulacionId,
      resumenPostulacion,
      observadoPsicologia,
      dictamenPsicologico,
    };
  }

  private async consultarCandidatosSQL(
    semestre: string,
    idUsuarioEspecifico?: number,
  ): Promise<EstudianteDemografico[]> {
    if (!this.dataSource || typeof this.dataSource.query !== 'function') {
      return [];
    }

    const filtroUsuario =
      idUsuarioEspecifico !== undefined
        ? 'WHERE u.id = $2'
        : `WHERE u.activo = TRUE
             AND u.rol::text = 'VOLUNTARIO'
             AND COALESCE(u.es_catolider_vigente, FALSE) = FALSE
             AND (
               p.id IS NULL
               OR (
                 p.estado_postulacion::text IN ('ADMITIDO', 'APTO_ENTREVISTA')
                 AND (ep.id IS NULL OR ep.dictamen::text IN ('APROBADO', 'OBSERVADO'))
               )
             )
             AND NOT EXISTS (
               SELECT 1
                 FROM asignaciones_ubicacion au_act
                WHERE au_act.id_usuario = u.id
                  AND au_act.semestre = $1
                  AND au_act.estado::text = 'Activo'
                  AND au_act.activo = TRUE
             )`;

    const params: unknown[] =
      idUsuarioEspecifico !== undefined
        ? [semestre, idUsuarioEspecifico]
        : [semestre];

    const sql = `
      SELECT
        u.id AS user_id,
        COALESCE(u.nombres, p.nombres, 'Voluntario') AS nombres,
        COALESCE(u.primer_apellido, p.primer_apellido, '') AS primer_apellido,
        COALESCE(u.segundo_apellido, p.segundo_apellido, '') AS segundo_apellido,
        COALESCE(u.ci, p.ci, '') AS ci,
        COALESCE(p.celular, u.telefono, '') AS celular,
        COALESCE(NULLIF(p.carrera, ''), NULLIF(u.carrera, ''), 'General') AS carrera,
        p.id AS postulacion_id,
        p.codigo_postulacion,
        p.semestre AS postulacion_semestre,
        p.tipo_relacion_ucb::text AS tipo_relacion_ucb,
        p.unidad_trabajo,
        p.zona_residencia,
        COALESCE(
          p.edad_calculada,
          CASE
            WHEN pv.fecha_nacimiento IS NOT NULL
            THEN EXTRACT(YEAR FROM age(CURRENT_DATE, pv.fecha_nacimiento))::int
            ELSE NULL
          END
        ) AS edad_real,
        p.numero_materias,
        p.tiene_materias_pesadas,
        p.detalle_materias_pesadas,
        p.actividades_extracurriculares,
        p.detalle_actividades,
        p.experiencia_voluntariado_previa,
        p.detalle_experiencia,
        p.habilidades_destacadas,
        p.habilidades_otras,
        p.conocimiento_computacion,
        p.tres_palabras_personalidad,
        p.alergias_condiciones_medicas,
        p.poblaciones_interes,
        p.requiere_autorizacion_padres,
        p.autorizacion_padres_confirmada,
        p.estado_postulacion::text AS estado_postulacion,
        p.observaciones_postulacion,
        e.id AS entrevista_id,
        e.catolider_id AS entrevista_catolider_id,
        TRIM(CONCAT(COALESCE(cat_e.nombres, ''), ' ', COALESCE(cat_e.primer_apellido, ''))) AS entrevista_catolider_nombre,
        e.fecha_hora_programada AS entrevista_fecha_hora,
        e.estado::text AS entrevista_estado,
        e.apertura_religiosa_escala,
        e.proyecto_receptor_sugerido_id,
        prs.nombre_proyecto AS proyecto_sugerido_nombre,
        e.observaciones_motivacion,
        e.observaciones_compromiso,
        e.observaciones_trabajo_equipo,
        e.observaciones_recomendaciones,
        e.dictamen::text AS entrevista_dictamen,
        e.manejo_transporte,
        e.tiempo_semanal,
        e.horarios_disponibles AS entrevista_horarios_disponibles,
        ep.dictamen::text AS dictamen_psicologico,
        ep.poblaciones_sugeridas::text[] AS poblaciones_sugeridas,
        (
          SELECT COUNT(*)
            FROM asignaciones_ubicacion au
           WHERE au.id_usuario = u.id
             AND au.semestre <> $1
        ) AS asignaciones_previas
      FROM usuarios u
      LEFT JOIN perfiles_voluntario pv ON pv.user_id = u.id
      LEFT JOIN LATERAL (
        SELECT *
          FROM postulaciones p_sub
         WHERE p_sub.user_id = u.id
         ORDER BY (CASE WHEN p_sub.semestre = $1 THEN 0 ELSE 1 END) ASC, p_sub.id DESC
         LIMIT 1
      ) p ON TRUE
      LEFT JOIN entrevistas e ON e.postulacion_id = p.id
      LEFT JOIN proyectos_receptores prs ON prs.id = e.proyecto_receptor_sugerido_id
      LEFT JOIN usuarios cat_e ON cat_e.id = e.catolider_id
      LEFT JOIN evaluaciones_psicologicas ep ON ep.postulacion_id = p.id
      ${filtroUsuario}
      ORDER BY u.id ASC
    `;

    try {
      const rows = await this.dataSource.query<RawCandidatoRow[]>(sql, params);
      return (rows || []).map((r) => this.mapearFilaCandidato(r));
    } catch (error) {
      this.logger.error(
        `Error al consultar postulantes admitidos para gestión ${semestre}:`,
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  private obtenerLideresProyecto(
    proyecto?: ProyectoReceptorEntity | null,
  ): number[] {
    if (!proyecto) return [];
    const ids = [
      proyecto.catolider_titular_id,
      proyecto.catolider_aprendiz_id,
    ].filter((id): id is number => typeof id === 'number' && id > 0);
    return [...new Set(ids)];
  }

  private formatearMotivo(
    motivo: MotivoTraslado,
    detalle?: string | null,
  ): string {
    const base = ETIQUETAS_MOTIVO[motivo] || String(motivo);
    const detalleLimpio = detalle?.trim();
    if (
      (motivo === MotivoTraslado.OTRO ||
        motivo === MotivoTraslado.OTRO_JUSTIFICADO) &&
      detalleLimpio
    ) {
      return `${base}: ${detalleLimpio}`;
    }
    return base;
  }

  private async verificarCandadoUbicacion(
    user: RequestUser | undefined,
    semestre?: string,
  ): Promise<void> {
    if (user?.rol === Role.CATOLIDER && this.gestionesService) {
      const finalizada =
        await this.gestionesService.estaUbicacionFinalizada(semestre);
      if (finalizada) {
        throw new ForbiddenException(MENSAJE_ETAPA_FINALIZADA);
      }
    }
  }

  private async registrarNotificacionMovimiento(
    manager: EntityManager,
    params: {
      idUsuarioDestinatario: number;
      rolDestinatario: string;
      tipoNotificacion: TipoNotificacionMovimiento;
      idAsignacion: number | null;
      idProyecto: number | null;
      semestre: string;
      motivoTraslado?: string | null;
      motivoOtroDetalle?: string | null;
      titulo: string;
      mensaje: string;
      enlaceDestino?: string | null;
    },
  ): Promise<void> {
    const notif = manager.create(NotificacionMovimientoEntity, {
      id_usuario_destinatario: params.idUsuarioDestinatario,
      rol_destinatario: params.rolDestinatario,
      tipo_notificacion: params.tipoNotificacion,
      id_asignacion: params.idAsignacion,
      id_proyecto: params.idProyecto,
      semestre: params.semestre,
      motivo_traslado: params.motivoTraslado ?? null,
      motivo_otro_detalle: params.motivoOtroDetalle ?? null,
      titulo: params.titulo,
      mensaje: params.mensaje,
    });
    await manager.save(notif);

    if (typeof manager.insert === 'function') {
      try {
        await manager.insert(NotificacionEntity, {
          userId: params.idUsuarioDestinatario,
          semestre: params.semestre,
          titulo: params.titulo,
          mensaje: params.mensaje,
          tipo: params.tipoNotificacion,
          enlaceDestino: params.enlaceDestino ?? '/ubicacion',
        });
      } catch {
        // Ignorar si la tabla notificaciones_sistema no existe en entorno de prueba
      }
    }
  }

  async getPostulantesAdmitidosSinUbicar(
    filter: FilterPostulantesAdmitidosDto,
  ): Promise<EstudianteDemografico[]> {
    const { semestre } = await this.obtenerGestionActivaInfo(
      filter.semestre,
      filter.gestion,
    );

    const asignacionesActivas = await this.asignacionRepository.find({
      where: {
        semestre,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      },
      select: { idUsuario: true },
    });

    const usuariosUbicados = new Set(
      asignacionesActivas.map(
        (a) =>
          a.idUsuario ?? (a as unknown as { id_usuario: number }).id_usuario,
      ),
    );

    const candidatos = await this.consultarCandidatosSQL(semestre);

    const edadMin = filter.edad_min ?? filter.edadMin;
    const edadMax = filter.edad_max ?? filter.edadMax;
    const soloMenor18 =
      filter.menorDe18 === true || filter.menor_de_18 === true;
    const poblacionSugFiltro =
      filter.poblacion_sugerida?.trim() || filter.poblacionSugerida?.trim();
    const poblacionIntFiltro =
      filter.poblacion_interes?.trim() || filter.poblacionInteres?.trim();
    const buscarFiltro = filter.buscar?.trim().toLowerCase();

    return candidatos.filter((estudiante) => {
      if (usuariosUbicados.has(estudiante.id_usuario)) {
        return false;
      }

      if (
        filter.carrera &&
        !estudiante.carrera.toLowerCase().includes(filter.carrera.toLowerCase())
      ) {
        return false;
      }

      if (buscarFiltro) {
        const coincide =
          estudiante.nombre_completo.toLowerCase().includes(buscarFiltro) ||
          estudiante.ci.toLowerCase().includes(buscarFiltro) ||
          estudiante.carrera.toLowerCase().includes(buscarFiltro);
        if (!coincide) return false;
      }

      if (soloMenor18) {
        if (estudiante.edad === null || estudiante.edad >= 18) {
          return false;
        }
      }

      if (edadMin !== undefined) {
        if (estudiante.edad === null || estudiante.edad < edadMin) {
          return false;
        }
      }

      if (edadMax !== undefined) {
        if (estudiante.edad === null) {
          return false;
        }
        if (edadMax === 18 && edadMin === undefined) {
          if (estudiante.edad >= 18) return false;
        } else if (estudiante.edad > edadMax) {
          return false;
        }
      }

      if (filter.condicion && estudiante.condicion !== filter.condicion) {
        return false;
      }

      if (poblacionSugFiltro) {
        const termino = poblacionSugFiltro.toLowerCase().replace(/_/g, ' ');
        const textoSug = estudiante.poblacion_sugerida
          .toLowerCase()
          .replace(/_/g, ' ');
        const textoInt = estudiante.poblacionInteres
          .join(' ')
          .toLowerCase()
          .replace(/_/g, ' ');
        if (
          !textoSug.includes(termino) &&
          !estudiante.poblacion_sugerida
            .toLowerCase()
            .includes(poblacionSugFiltro.toLowerCase()) &&
          !textoInt.includes(termino)
        ) {
          return false;
        }
      }

      if (poblacionIntFiltro) {
        const terminoInt = poblacionIntFiltro.toLowerCase();
        const coincideInt = estudiante.poblacionInteres.some((p) =>
          p.toLowerCase().includes(terminoInt),
        );
        if (!coincideInt) return false;
      }

      return true;
    });
  }

  async getDetallePostulanteUbicacion(
    idUsuario: number,
    semestreParam?: string,
    gestionParam?: string,
  ): Promise<EstudianteDemografico> {
    const { semestre } = await this.obtenerGestionActivaInfo(
      semestreParam,
      gestionParam,
    );

    const resultados = await this.consultarCandidatosSQL(semestre, idUsuario);
    const candidato = resultados[0];
    if (!candidato) {
      throw new NotFoundException(
        `No se encontró información del voluntario con id ${idUsuario}`,
      );
    }
    return candidato;
  }

  async getVoluntariosPorProyecto(
    idProyecto: number,
    semestreParam?: string,
    gestionParam?: string,
  ): Promise<VoluntarioAsignadoDetalle[]> {
    const proyecto = await this.proyectoRepository.findOne({
      where: { id: idProyecto },
    });
    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${idProyecto} no encontrado`,
      );
    }

    const { semestre } = await this.obtenerGestionActivaInfo(
      semestreParam || proyecto.semestre,
      gestionParam,
    );

    const asignaciones = await this.asignacionRepository.find({
      where: {
        idProyecto,
        semestre,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      },
      relations: { usuario: true },
      order: { id: 'ASC' },
    });

    const userIds = asignaciones.map((a) => a.id_usuario);
    const [edadesMap, requisitos] = await Promise.all([
      this.getEdadesUsuariosMap(userIds),
      consultarHabilitacion(this.dataSource.manager, asignaciones),
    ]);

    return asignaciones.map((a) => {
      const u = a.usuario;
      const nombreReal = u
        ? [u.nombres, u.primerApellido, u.segundoApellido]
            .filter(Boolean)
            .join(' ')
            .trim()
        : '';

      return {
        id_asignacion: a.id_asignacion,
        id_usuario: a.id_usuario,
        semestre: a.semestre,
        nombre: nombreReal || `Voluntario #${a.id_usuario}`,
        celular: u?.telefono || '',
        carrera: u?.carrera || 'Sin registrar',
        condicion: a.condicion,
        edad: edadesMap.get(a.id_usuario) ?? null,
        horario_comprometido: a.horario_comprometido,
        poliza_validada: requisitos.get(a)?.polizaValidada ?? false,
        induccion_completada: requisitos.get(a)?.induccionCompletada ?? false,
        habilitado_campo: requisitos.get(a)?.habilitadoCampo ?? false,
        estado: a.estado,
      };
    });
  }

  async getBalanceDemografico(
    idProyecto: number,
    semestreParam?: string,
    gestionParam?: string,
  ): Promise<BalanceDemografico> {
    const proyecto = await this.proyectoRepository.findOne({
      where: { id: idProyecto },
    });
    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${idProyecto} no encontrado`,
      );
    }

    const { semestre } = await this.obtenerGestionActivaInfo(
      semestreParam || proyecto.semestre,
      gestionParam,
    );

    const voluntarios = await this.getVoluntariosPorProyecto(
      idProyecto,
      semestre,
    );
    const totalActivos = voluntarios.length;
    const cuposDisponibles = Math.max(
      0,
      proyecto.cupo_maximo_voluntarios - totalActivos,
    );
    const porcentajeOcupacion =
      proyecto.cupo_maximo_voluntarios > 0
        ? Number(
            ((totalActivos / proyecto.cupo_maximo_voluntarios) * 100).toFixed(
              2,
            ),
          )
        : 0;

    let nuevos = 0;
    let antiguos = 0;
    let sumaEdades = 0;
    let cantidadConEdad = 0;
    let habilitadosCount = 0;
    const carrerasMap: Record<string, number> = {};

    for (const v of voluntarios) {
      if (v.condicion === CondicionVoluntario.NUEVO) {
        nuevos++;
      } else {
        antiguos++;
      }

      if (typeof v.edad === 'number' && v.edad > 0) {
        sumaEdades += v.edad;
        cantidadConEdad++;
      }
      if (v.habilitado_campo) {
        habilitadosCount++;
      }

      carrerasMap[v.carrera] = (carrerasMap[v.carrera] || 0) + 1;
    }

    const porcentajeNuevos =
      totalActivos > 0 ? Number(((nuevos / totalActivos) * 100).toFixed(2)) : 0;
    const porcentajeAntiguos =
      totalActivos > 0
        ? Number(((antiguos / totalActivos) * 100).toFixed(2))
        : 0;
    const promedioEdad =
      cantidadConEdad > 0
        ? Number((sumaEdades / cantidadConEdad).toFixed(1))
        : 0;

    const distribucionCarreras = Object.entries(carrerasMap)
      .map(([carrera, cantidad]) => ({
        carrera,
        cantidad,
        porcentaje: Number(((cantidad / totalActivos) * 100).toFixed(2)),
      }))
      .sort((a, b) => b.cantidad - a.cantidad);

    const porcentajeHabilitados =
      totalActivos > 0
        ? Number(((habilitadosCount / totalActivos) * 100).toFixed(2))
        : 0;

    return {
      id_proyecto: proyecto.id_proyecto,
      nombre_proyecto: proyecto.nombre_proyecto,
      semestre,
      cupo_maximo_voluntarios: proyecto.cupo_maximo_voluntarios,
      total_asignados_activos: totalActivos,
      cupos_disponibles: cuposDisponibles,
      porcentaje_ocupacion: porcentajeOcupacion,
      balance_condicion: {
        nuevos,
        antiguos,
        porcentaje_nuevos: porcentajeNuevos,
        porcentaje_antiguos: porcentajeAntiguos,
      },
      distribucion_carreras: distribucionCarreras,
      promedio_edad: promedioEdad,
      resumen_habilitacion_campo: {
        habilitados: habilitadosCount,
        pendientes: totalActivos - habilitadosCount,
        porcentaje_habilitados: porcentajeHabilitados,
      },
    };
  }

  async asignarUbicacion(
    dto: AsignarUbicacionDto,
    user?: RequestUser,
  ): Promise<AsignacionUbicacionEntity> {
    const semestreSolicitado = dto.semestre?.trim() || dto.gestion?.trim();
    await this.verificarCandadoUbicacion(user, semestreSolicitado);

    return await this.dataSource.transaction(async (manager) => {
      const proyecto = await manager.findOne(ProyectoReceptorEntity, {
        where: { id: dto.id_proyecto },
      });
      if (!proyecto) {
        throw new NotFoundException(
          `Proyecto Receptor con id ${dto.id_proyecto} no encontrado`,
        );
      }
      if (!proyecto.activo) {
        throw new BadRequestException(
          `El Proyecto Receptor "${proyecto.nombre_proyecto}" se encuentra inactivo`,
        );
      }

      const gestionInfo = await this.obtenerGestionActivaInfo(
        dto.semestre || proyecto.semestre,
        dto.gestion,
        manager,
      );
      const semestre = gestionInfo.semestre;

      if (!semestreSolicitado || semestre !== semestreSolicitado) {
        await this.verificarCandadoUbicacion(user, semestre);
      }

      if (proyecto.semestre && proyecto.semestre !== semestre) {
        throw new BadRequestException(
          `El Proyecto Receptor "${proyecto.nombre_proyecto}" pertenece a la gestión ${proyecto.semestre} y no coincide con la gestión solicitada (${semestre})`,
        );
      }

      const asignadosActivos = await manager.count(AsignacionUbicacionEntity, {
        where: {
          idProyecto: dto.id_proyecto,
          semestre,
          estado: EstadoAsignacion.ACTIVO,
          activo: true,
        },
      });

      if (asignadosActivos >= proyecto.cupo_maximo_voluntarios) {
        throw new BadRequestException(
          `El Proyecto Receptor "${proyecto.nombre_proyecto}" no tiene cupos disponibles (${asignadosActivos}/${proyecto.cupo_maximo_voluntarios})`,
        );
      }

      await bloquearExpediente(manager, dto.id_usuario, semestre);
      const yaAsignado = await manager.findOne(AsignacionUbicacionEntity, {
        where: {
          idUsuario: dto.id_usuario,
          semestre,
          estado: EstadoAsignacion.ACTIVO,
          activo: true,
        },
      });

      if (yaAsignado) {
        throw new ConflictException(
          `El voluntario con id ${dto.id_usuario} ya se encuentra asignado a un proyecto activo en el semestre ${semestre}`,
        );
      }

      // RF-07: los requisitos se leen de la BD (póliza vigente aprobada, inducción asistida), nunca del cliente.
      const destino = {
        idUsuario: dto.id_usuario,
        idProyecto: dto.id_proyecto,
        semestre,
      };
      const requisitos = (await consultarHabilitacion(manager, [destino])).get(
        destino,
      )!;
      const { polizaValidada, induccionCompletada, habilitadoCampo } =
        requisitos;

      const rawCond = String(dto.condicion || '').toUpperCase();
      const condicionFinal = rawCond.includes('ANTIGUO')
        ? CondicionVoluntario.ANTIGUO
        : CondicionVoluntario.NUEVO;

      const nuevaAsignacion = manager.create(AsignacionUbicacionEntity, {
        idUsuario: dto.id_usuario,
        id_usuario: dto.id_usuario,
        idProyecto: dto.id_proyecto,
        id_proyecto: dto.id_proyecto,
        semestre,
        condicion: condicionFinal,
        horario_comprometido: dto.horario_comprometido,
        polizaValidada,
        poliza_validada: polizaValidada,
        induccionCompletada,
        induccion_completada: induccionCompletada,
        habilitadoCampo,
        habilitado_campo: habilitadoCampo,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      });

      const guardada = await manager.save(nuevaAsignacion);

      proyecto.cupoOcupado = asignadosActivos + 1;
      await manager.save(proyecto);

      const estudiante = await this.getDatosUsuario(dto.id_usuario, manager);
      const motivoAsignacion = dto.motivo?.trim() || 'Asignación inicial';
      const lideresIds = this.obtenerLideresProyecto(proyecto);

      for (const liderId of lideresIds) {
        await this.registrarNotificacionMovimiento(manager, {
          idUsuarioDestinatario: liderId,
          rolDestinatario: 'CATOLIDER_DESTINO',
          tipoNotificacion: TipoNotificacionMovimiento.ALTA_CATOLIDER,
          idAsignacion: guardada.id_asignacion,
          idProyecto: proyecto.id_proyecto,
          semestre,
          motivoTraslado: motivoAsignacion,
          titulo: 'Nuevo Catovoluntario asignado a su Proyecto Receptor',
          mensaje: `Se ha asignado a ${estudiante.nombre_completo} (${estudiante.carrera}) al proyecto "${proyecto.nombre_proyecto}" en la gestión ${semestre}. Horario: ${dto.horario_comprometido}. Condición: ${condicionFinal}. Motivo: ${motivoAsignacion}. Habilitado para campo: ${habilitadoCampo ? 'SI' : 'NO'}.`,
        });
      }

      await this.registrarNotificacionMovimiento(manager, {
        idUsuarioDestinatario: dto.id_usuario,
        rolDestinatario: 'VOLUNTARIO',
        tipoNotificacion: TipoNotificacionMovimiento.ALTA_UBICACION,
        idAsignacion: guardada.id_asignacion,
        idProyecto: proyecto.id_proyecto,
        semestre,
        motivoTraslado: motivoAsignacion,
        titulo: 'Asignación a Proyecto Receptor Confirmada',
        mensaje: `Has sido asignado a "${proyecto.nombre_proyecto}" (${proyecto.macrodistrito_zona}) para la gestión ${semestre}. Horario comprometido: ${dto.horario_comprometido}. Tarifa fija de pasaje: Bs ${Number(proyecto.monto_pasaje_fijo)}. Recuerda que para ingresar a campo debes contar con tu póliza validada e inducción completada.`,
      });

      return guardada;
    });
  }

  async bajaUbicacion(
    idAsignacion: number,
    motivo?: string,
    user?: RequestUser,
  ): Promise<{ message: string }> {
    return await this.dataSource.transaction(async (manager) => {
      const asignacion = await manager.findOne(AsignacionUbicacionEntity, {
        where: { id: idAsignacion },
        relations: { proyecto: true },
      });
      if (!asignacion) {
        throw new NotFoundException(
          `Asignación con id ${idAsignacion} no encontrada`,
        );
      }

      await this.verificarCandadoUbicacion(user, asignacion.semestre);

      if (asignacion.estado !== EstadoAsignacion.ACTIVO) {
        throw new BadRequestException(
          `La asignación no está activa (estado actual: ${asignacion.estado})`,
        );
      }

      const motivoFinal = motivo?.trim() || 'Desasignación de ubicación';
      asignacion.estado = EstadoAsignacion.RETIRADO;
      asignacion.activo = false;
      asignacion.habilitado_campo = false;
      asignacion.motivo_baja = motivoFinal;
      asignacion.fecha_baja = new Date();
      asignacion.baja_registrada_por_id = user?.id ?? null;
      await manager.save(asignacion);

      if (asignacion.proyecto) {
        asignacion.proyecto.cupoOcupado = Math.max(
          0,
          (asignacion.proyecto.cupoOcupado || 1) - 1,
        );
        await manager.save(asignacion.proyecto);
      }

      const estudiante = await this.getDatosUsuario(
        asignacion.id_usuario,
        manager,
      );
      const nombreProyecto =
        asignacion.proyecto?.nombre_proyecto || 'Proyecto Receptor';
      const lideresIds = this.obtenerLideresProyecto(asignacion.proyecto);

      for (const liderId of lideresIds) {
        await this.registrarNotificacionMovimiento(manager, {
          idUsuarioDestinatario: liderId,
          rolDestinatario: 'CATOLIDER_ORIGEN',
          tipoNotificacion: TipoNotificacionMovimiento.BAJA_CATOLIDER,
          idAsignacion: asignacion.id_asignacion,
          idProyecto: asignacion.id_proyecto,
          semestre: asignacion.semestre,
          motivoTraslado: motivoFinal,
          titulo: 'Baja de Catovoluntario en Proyecto Receptor',
          mensaje: `Se ha registrado la baja de ${estudiante.nombre_completo} del proyecto "${nombreProyecto}" (gestión ${asignacion.semestre}). Motivo: ${motivoFinal}.`,
        });
      }

      await this.registrarNotificacionMovimiento(manager, {
        idUsuarioDestinatario: asignacion.id_usuario,
        rolDestinatario: 'VOLUNTARIO',
        tipoNotificacion: TipoNotificacionMovimiento.BAJA_UBICACION,
        idAsignacion: asignacion.id_asignacion,
        idProyecto: asignacion.id_proyecto,
        semestre: asignacion.semestre,
        motivoTraslado: motivoFinal,
        titulo: 'Baja de Proyecto Receptor',
        mensaje: `Se ha registrado tu baja del proyecto "${nombreProyecto}" (gestión ${asignacion.semestre}). Motivo: ${motivoFinal}.`,
      });

      return {
        message: `Desasignación de ubicación procesada exitosamente para el estudiante ${estudiante.nombre_completo}`,
      };
    });
  }

  async registrarBajaPorAbandono(
    idAsignacion: number,
    dto: BajaAbandonoDto = {},
    registradoPorId?: number,
  ): Promise<{ message: string; asignacion: AsignacionUbicacionEntity }> {
    const fechaBaja = dto.fecha_baja ? new Date(dto.fecha_baja) : new Date();
    if (Number.isNaN(fechaBaja.getTime())) {
      throw new BadRequestException('La fecha_baja proporcionada no es válida');
    }

    return await this.dataSource.transaction(async (manager) => {
      const asignacion = await manager.findOne(AsignacionUbicacionEntity, {
        where: { id: idAsignacion },
        relations: { proyecto: true },
      });
      if (!asignacion) {
        throw new NotFoundException(
          `Asignación con id ${idAsignacion} no encontrada`,
        );
      }
      if (asignacion.estado !== EstadoAsignacion.ACTIVO) {
        throw new BadRequestException(
          `La asignación no está activa (estado actual: ${asignacion.estado})`,
        );
      }

      const motivoFinal =
        dto.motivo?.trim() || 'Baja por abandono del proyecto receptor';
      const observacionesFinal = dto.observaciones?.trim() || null;

      asignacion.estado = EstadoAsignacion.ABANDONO;
      asignacion.activo = false;
      asignacion.habilitado_campo = false;
      asignacion.motivo_baja = motivoFinal;
      asignacion.observaciones_baja = observacionesFinal;
      asignacion.fecha_baja = fechaBaja;
      asignacion.baja_registrada_por_id = registradoPorId ?? null;
      const guardada = await manager.save(asignacion);

      if (asignacion.proyecto) {
        asignacion.proyecto.cupoOcupado = Math.max(
          0,
          (asignacion.proyecto.cupoOcupado || 1) - 1,
        );
        await manager.save(asignacion.proyecto);
      }

      const estudiante = await this.getDatosUsuario(
        asignacion.id_usuario,
        manager,
      );
      const nombreProyecto =
        asignacion.proyecto?.nombre_proyecto || 'Proyecto Receptor';
      const lideresIds = this.obtenerLideresProyecto(asignacion.proyecto);
      const detalleTexto = observacionesFinal
        ? `${motivoFinal}. Observaciones: ${observacionesFinal}`
        : motivoFinal;

      for (const liderId of lideresIds) {
        await this.registrarNotificacionMovimiento(manager, {
          idUsuarioDestinatario: liderId,
          rolDestinatario: 'CATOLIDER_ORIGEN',
          tipoNotificacion: TipoNotificacionMovimiento.BAJA_CATOLIDER,
          idAsignacion: asignacion.id_asignacion,
          idProyecto: asignacion.id_proyecto,
          semestre: asignacion.semestre,
          motivoTraslado: 'ABANDONO',
          motivoOtroDetalle: detalleTexto,
          titulo: 'Baja por Abandono de Catovoluntario',
          mensaje: `Se registró la baja por abandono de ${estudiante.nombre_completo} en "${nombreProyecto}" (gestión ${asignacion.semestre}). Motivo: ${detalleTexto}.`,
        });
      }

      await this.registrarNotificacionMovimiento(manager, {
        idUsuarioDestinatario: asignacion.id_usuario,
        rolDestinatario: 'VOLUNTARIO',
        tipoNotificacion: TipoNotificacionMovimiento.BAJA_UBICACION,
        idAsignacion: asignacion.id_asignacion,
        idProyecto: asignacion.id_proyecto,
        semestre: asignacion.semestre,
        motivoTraslado: 'ABANDONO',
        motivoOtroDetalle: detalleTexto,
        titulo: 'Baja por Abandono en Proyecto Receptor',
        mensaje: `Se registró tu baja por abandono del proyecto "${nombreProyecto}" (gestión ${asignacion.semestre}). Motivo: ${detalleTexto}.`,
      });

      return {
        message: `Baja por abandono registrada exitosamente para ${estudiante.nombre_completo}`,
        asignacion: guardada,
      };
    });
  }

  async reasignarUbicacion(
    dto: ReasignarUbicacionDto,
    registradoPorId?: number,
  ): Promise<{
    mensaje: string;
    historial: HistorialReasignacionEntity;
    nueva_asignacion: AsignacionUbicacionEntity;
  }> {
    return await this.dataSource.transaction(async (manager) => {
      const asignacionOrigen = await manager.findOne(
        AsignacionUbicacionEntity,
        {
          where: { id: dto.id_asignacion_origen },
          relations: { proyecto: true },
        },
      );
      if (!asignacionOrigen) {
        throw new NotFoundException(
          `Asignación de origen con id ${dto.id_asignacion_origen} no encontrada`,
        );
      }
      if (asignacionOrigen.estado !== EstadoAsignacion.ACTIVO) {
        throw new BadRequestException(
          `La asignación de origen no está activa (estado actual: ${asignacionOrigen.estado})`,
        );
      }

      if (asignacionOrigen.id_proyecto === dto.id_proyecto_destino) {
        throw new BadRequestException(
          'El proyecto destino no puede ser igual al proyecto de origen',
        );
      }

      const fechaEfectiva = new Date(dto.fecha_efectiva);
      if (Number.isNaN(fechaEfectiva.getTime())) {
        throw new BadRequestException(
          'La fecha_efectiva proporcionada no es válida',
        );
      }

      const fechaAsignacion = asignacionOrigen.createdAt
        ? new Date(asignacionOrigen.createdAt)
        : new Date();
      const fechaEfectivaDia = this.toUtcDayMs(fechaEfectiva);
      const fechaAsignacionDia = this.toUtcDayMs(fechaAsignacion);

      if (fechaEfectivaDia < fechaAsignacionDia) {
        throw new BadRequestException(
          'La fecha efectiva de reasignación no puede ser anterior a la fecha de asignación de origen',
        );
      }

      const gestionInfo = await this.obtenerGestionActivaInfo(
        dto.semestre || asignacionOrigen.semestre,
        dto.gestion,
        manager,
      );

      const fechaInicioReferencia = gestionInfo.fechaInicio ?? fechaAsignacion;
      const fechaReferenciaDia = this.toUtcDayMs(fechaInicioReferencia);

      if (fechaEfectivaDia < fechaReferenciaDia) {
        throw new BadRequestException(
          'La fecha efectiva de reasignación no puede ser anterior al inicio de la gestión activa',
        );
      }

      const esTrasladoExcepcional = Boolean(dto.traslado_excepcional);
      const diffDiasVentana = Math.floor(
        (fechaEfectivaDia - fechaReferenciaDia) / (1000 * 60 * 60 * 24),
      );
      if (!esTrasladoExcepcional && diffDiasVentana > 28) {
        throw new BadRequestException(
          `Las reasignaciones solo se permiten durante las primeras 4 semanas del semestre (han transcurrido ${diffDiasVentana} días según RF-13)`,
        );
      }

      const proyectoDestino = await manager.findOne(ProyectoReceptorEntity, {
        where: { id: dto.id_proyecto_destino },
      });
      if (!proyectoDestino) {
        throw new NotFoundException(
          `Proyecto Receptor destino con id ${dto.id_proyecto_destino} no encontrado`,
        );
      }
      if (!proyectoDestino.activo) {
        throw new BadRequestException(
          `El Proyecto Receptor destino "${proyectoDestino.nombre_proyecto}" se encuentra inactivo`,
        );
      }
      if (
        proyectoDestino.semestre &&
        asignacionOrigen.semestre &&
        proyectoDestino.semestre !== asignacionOrigen.semestre
      ) {
        throw new BadRequestException(
          `El Proyecto Receptor destino pertenece a la gestión ${proyectoDestino.semestre} y no coincide con la gestión de la asignación de origen (${asignacionOrigen.semestre})`,
        );
      }

      const semestreOperacion =
        asignacionOrigen.semestre || gestionInfo.semestre;
      await bloquearExpediente(manager, asignacionOrigen.idUsuario, semestreOperacion);
      const origenVigente = await manager.findOneBy(AsignacionUbicacionEntity, { id: asignacionOrigen.id });
      if (!origenVigente?.activo || origenVigente.estado !== EstadoAsignacion.ACTIVO) {
        throw new ConflictException('La asignación de origen ya no está activa.');
      }

      const asignadosDestino = await manager.count(AsignacionUbicacionEntity, {
        where: {
          idProyecto: dto.id_proyecto_destino,
          semestre: semestreOperacion,
          estado: EstadoAsignacion.ACTIVO,
          activo: true,
        },
      });

      if (asignadosDestino >= proyectoDestino.cupo_maximo_voluntarios) {
        throw new BadRequestException(
          `El proyecto destino "${proyectoDestino.nombre_proyecto}" no cuenta con cupos disponibles (${asignadosDestino}/${proyectoDestino.cupo_maximo_voluntarios})`,
        );
      }

      asignacionOrigen.estado = EstadoAsignacion.REASIGNADO;
      asignacionOrigen.activo = false;
      await manager.save(asignacionOrigen);

      if (asignacionOrigen.proyecto) {
        asignacionOrigen.proyecto.cupoOcupado = Math.max(
          0,
          (asignacionOrigen.proyecto.cupoOcupado || 1) - 1,
        );
        await manager.save(asignacionOrigen.proyecto);
      }

      const destino = { idUsuario: asignacionOrigen.idUsuario, idProyecto: dto.id_proyecto_destino, semestre: semestreOperacion };
      const requisitos = (await consultarHabilitacion(manager, [destino])).get(destino)!;
      const nuevaAsignacion = manager.create(AsignacionUbicacionEntity, {
        idUsuario: asignacionOrigen.id_usuario,
        idProyecto: dto.id_proyecto_destino,
        semestre: semestreOperacion,
        condicion: asignacionOrigen.condicion,
        horario_comprometido:
          dto.nuevo_horario_comprometido ||
          asignacionOrigen.horario_comprometido,
        polizaValidada: requisitos.polizaValidada,
        induccionCompletada: requisitos.induccionCompletada,
        habilitadoCampo: requisitos.habilitadoCampo,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      });
      const nuevaAsignacionGuardada = await manager.save(nuevaAsignacion);

      proyectoDestino.cupoOcupado = asignadosDestino + 1;
      await manager.save(proyectoDestino);

      const motivoMap: Record<string, MotivoTraslado> = {
        'Cruce con materias universitarias': MotivoTraslado.CRUCE_MATERIAS,
        'Dificultad de transporte/distancia':
          MotivoTraslado.DIFICULTAD_TRANSPORTE,
        'Solicitud de supervisor del centro':
          MotivoTraslado.SOLICITUD_SUPERVISOR,
        'Incompatibilidad de perfil': MotivoTraslado.INCOMPATIBILIDAD_PERFIL,
        'Otro justificado': MotivoTraslado.OTRO_JUSTIFICADO,
        Otro: MotivoTraslado.OTRO,
        OTRO: MotivoTraslado.OTRO,
        CRUCE_MATERIAS_UNIVERSITARIAS: MotivoTraslado.CRUCE_MATERIAS,
        DIFICULTAD_TRANSPORTE_DISTANCIA: MotivoTraslado.DIFICULTAD_TRANSPORTE,
        SOLICITUD_SUPERVISOR_CENTRO: MotivoTraslado.SOLICITUD_SUPERVISOR,
        INCOMPATIBILIDAD_PERFIL: MotivoTraslado.INCOMPATIBILIDAD_PERFIL,
        OTRO_JUSTIFICADO: MotivoTraslado.OTRO_JUSTIFICADO,
      };
      const motivoFinal = motivoMap[dto.motivo_traslado] || MotivoTraslado.OTRO;
      const motivoOtroDetalle =
        motivoFinal === MotivoTraslado.OTRO ||
        motivoFinal === MotivoTraslado.OTRO_JUSTIFICADO
          ? dto.motivo_otro_detalle?.trim() || null
          : null;

      if (motivoFinal === MotivoTraslado.OTRO && !motivoOtroDetalle) {
        throw new BadRequestException(
          'Debe especificar el detalle en motivo_otro_detalle cuando el motivo de traslado es Otro',
        );
      }

      const observacionesFinal = esTrasladoExcepcional
        ? dto.observaciones?.trim()
          ? `[Traslado excepcional] ${dto.observaciones.trim()}`
          : 'Traslado excepcional autorizado fuera de las primeras 4 semanas'
        : dto.observaciones?.trim() || null;

      const historial = manager.create(HistorialReasignacionEntity, {
        id_asignacion: asignacionOrigen.id_asignacion,
        id_usuario: asignacionOrigen.id_usuario,
        id_proyecto_origen: asignacionOrigen.id_proyecto,
        id_proyecto_destino: dto.id_proyecto_destino,
        semestre: semestreOperacion,
        motivo_traslado: motivoFinal,
        motivo_otro_detalle: motivoOtroDetalle,
        fecha_efectiva: fechaEfectiva,
        observaciones: observacionesFinal,
        registrado_por_id: registradoPorId || null,
      });
      const historialGuardado = await manager.save(historial);

      const estudiante = await this.getDatosUsuario(
        asignacionOrigen.id_usuario,
        manager,
      );
      const nombreOrigen =
        asignacionOrigen.proyecto?.nombre_proyecto || 'Origen';
      const nombreDestino = proyectoDestino.nombre_proyecto;
      const etiquetaExcepcional = esTrasladoExcepcional
        ? ' (Traslado excepcional)'
        : '';
      const motivoTexto = `${this.formatearMotivo(motivoFinal, motivoOtroDetalle)}${etiquetaExcepcional}`;

      const lideresOrigen = this.obtenerLideresProyecto(
        asignacionOrigen.proyecto,
      );
      for (const liderOrigenId of lideresOrigen) {
        await this.registrarNotificacionMovimiento(manager, {
          idUsuarioDestinatario: liderOrigenId,
          rolDestinatario: 'CATOLIDER_ORIGEN',
          tipoNotificacion: TipoNotificacionMovimiento.BAJA_CATOLIDER,
          idAsignacion: asignacionOrigen.id_asignacion,
          idProyecto: asignacionOrigen.id_proyecto,
          semestre: semestreOperacion,
          motivoTraslado: motivoFinal,
          motivoOtroDetalle,
          titulo: 'Baja por Reasignación de Catovoluntario',
          mensaje: `El voluntario ${estudiante.nombre_completo} fue reasignado desde "${nombreOrigen}" hacia "${nombreDestino}" (gestión ${semestreOperacion}). Motivo: ${motivoTexto}. Fecha efectiva: ${dto.fecha_efectiva}.`,
        });
      }

      const lideresDestino = this.obtenerLideresProyecto(proyectoDestino);
      for (const liderDestinoId of lideresDestino) {
        await this.registrarNotificacionMovimiento(manager, {
          idUsuarioDestinatario: liderDestinoId,
          rolDestinatario: 'CATOLIDER_DESTINO',
          tipoNotificacion: TipoNotificacionMovimiento.ALTA_CATOLIDER,
          idAsignacion: nuevaAsignacionGuardada.id_asignacion,
          idProyecto: proyectoDestino.id_proyecto,
          semestre: semestreOperacion,
          motivoTraslado: motivoFinal,
          motivoOtroDetalle,
          titulo: 'Alta por Reasignación de Catovoluntario',
          mensaje: `Se ha incorporado ${estudiante.nombre_completo} procedente de "${nombreOrigen}" a "${nombreDestino}" (gestión ${semestreOperacion}). Motivo: ${motivoTexto}. Horario: ${nuevaAsignacion.horario_comprometido}. Fecha efectiva: ${dto.fecha_efectiva}.`,
        });
      }

      await this.registrarNotificacionMovimiento(manager, {
        idUsuarioDestinatario: asignacionOrigen.id_usuario,
        rolDestinatario: 'VOLUNTARIO',
        tipoNotificacion: TipoNotificacionMovimiento.REASIGNACION_VOLUNTARIO,
        idAsignacion: nuevaAsignacionGuardada.id_asignacion,
        idProyecto: proyectoDestino.id_proyecto,
        semestre: semestreOperacion,
        motivoTraslado: motivoFinal,
        motivoOtroDetalle,
        titulo: 'Reasignación de Proyecto Receptor Aprobada',
        mensaje: `Tu traslado de "${nombreOrigen}" a "${nombreDestino}" en la gestión ${semestreOperacion} fue aprobado. Motivo: ${motivoTexto}. Fecha efectiva: ${dto.fecha_efectiva}. Tarifa fija de pasaje en el nuevo proyecto: Bs ${Number(proyectoDestino.monto_pasaje_fijo)}.`,
      });

      return {
        mensaje: `Reasignación de ${estudiante.nombre_completo} a "${nombreDestino}" ejecutada exitosamente`,
        historial: historialGuardado,
        nueva_asignacion: nuevaAsignacionGuardada,
      };
    });
  }

  async getHistorialReasignaciones(
    filter: FilterHistorialReasignacionesDto | number,
    idUsuarioLegacy?: number,
  ): Promise<HistorialReasignacionEntity[]> {
    const filtro: FilterHistorialReasignacionesDto =
      typeof filter === 'number'
        ? { id_proyecto: filter, id_usuario: idUsuarioLegacy }
        : filter || {};

    const query = this.historialRepository
      .createQueryBuilder('historial')
      .orderBy('historial.createdAt', 'DESC');

    if (filtro.id_proyecto) {
      query.andWhere(
        '(historial.id_proyecto_origen = :idProyecto OR historial.id_proyecto_destino = :idProyecto)',
        { idProyecto: filtro.id_proyecto },
      );
    }

    if (filtro.id_usuario) {
      query.andWhere('historial.id_usuario = :idUsuario', {
        idUsuario: filtro.id_usuario,
      });
    }

    const semestreSolicitado =
      filtro.semestre?.trim() || filtro.gestion?.trim();
    if (semestreSolicitado && semestreSolicitado.toUpperCase() !== 'TODOS') {
      query.andWhere('historial.semestre = :semestre', {
        semestre: semestreSolicitado,
      });
    } else if (!semestreSolicitado) {
      const { semestre } = await this.obtenerGestionActivaInfo();
      query.andWhere('historial.semestre = :semestre', { semestre });
    }

    return await query.getMany();
  }

  async getNotificaciones(
    queryDto: NotificacionQueryDto,
  ): Promise<NotificacionMovimientoEntity[]> {
    const query = this.notificacionRepository
      .createQueryBuilder('notif')
      .orderBy('notif.fecha_envio', 'DESC');

    if (queryDto.id_usuario !== undefined) {
      query.andWhere('notif.id_usuario_destinatario = :idUsuario', {
        idUsuario: queryDto.id_usuario,
      });
    }

    if (queryDto.rol_destinatario) {
      query.andWhere('notif.rol_destinatario = :rol', {
        rol: queryDto.rol_destinatario,
      });
    }

    if (queryDto.leido !== undefined) {
      query.andWhere('notif.leido = :leido', { leido: queryDto.leido });
    }

    const semestreSolicitado =
      queryDto.semestre?.trim() || queryDto.gestion?.trim();
    if (semestreSolicitado) {
      query.andWhere('notif.semestre = :semestre', {
        semestre: semestreSolicitado,
      });
    }

    return await query.getMany();
  }

  async marcarNotificacionLeida(
    idNotificacion: number,
  ): Promise<NotificacionMovimientoEntity> {
    const notif = await this.notificacionRepository.findOne({
      where: { id_notificacion: idNotificacion },
    });
    if (!notif) {
      throw new NotFoundException(
        `Notificación con id ${idNotificacion} no encontrada`,
      );
    }

    notif.leido = true;
    return await this.notificacionRepository.save(notif);
  }

  async actualizarEstadoDocumental(idAsignacion: number): Promise<AsignacionUbicacionEntity> {
    const asignacion = await this.asignacionRepository.findOne({
      where: { id: idAsignacion },
    });
    if (!asignacion) {
      throw new NotFoundException(
        `Asignación con id ${idAsignacion} no encontrada`,
      );
    }

    return this.dataSource.transaction(async (manager) => {
      await bloquearExpediente(manager, asignacion.idUsuario, asignacion.semestre);
      const actual = await manager.findOneBy(AsignacionUbicacionEntity, { id: idAsignacion });
      if (!actual) throw new NotFoundException(`Asignación con id ${idAsignacion} no encontrada`);
      const { polizaValidada, induccionCompletada, habilitadoCampo } = (await consultarHabilitacion(manager, [actual])).get(actual)!;
      actual.polizaValidada = polizaValidada;
      actual.induccionCompletada = induccionCompletada;
      actual.habilitadoCampo = actual.activo && actual.estado === EstadoAsignacion.ACTIVO && habilitadoCampo;
      return manager.save(actual);
    });
  }
}
