import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
  In,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import {
  LecturasM03Service,
  PostulanteResumen,
  ProyectoReceptorOpcion,
} from './lecturas/lecturas-m03.service';
import { obtenerAgendaConfig } from './config/agenda.config';
import {
  AgendarEntrevistaDto,
  CambiarEstadoCitaDto,
  ReprogramarEntrevistaDto,
} from './dtos/agenda.dto';
import {
  FinalizarFichaEntrevistaDto,
  RegistrarFichaEntrevistaDto,
} from './dtos/ficha-entrevista.dto';
import { EntrevistaEntity } from './entities/entrevista.entity';
import {
  DictamenEntrevista,
  ESTADOS_QUE_OCUPAN_FRANJA,
  ESTADOS_REASIGNABLES,
  EstadoCitaEntrevista,
} from './enums/entrevistas.enums';
import {
  NotificacionCita,
  NotificadorCitasService,
} from './notificaciones/notificador-citas.service';
import {
  CitaVista,
  CitasDelDia,
  DetalleEntrevista,
  DiaAgenda,
  DisponibilidadSemanal,
  MiEntrevista,
  PostulanteAsignable,
  PostulanteCita,
} from './types/respuestas.types';
import { UsuarioAutenticado } from './types/usuario-autenticado';
import {
  diaIso,
  esFechaValida,
  esInicioDeFranja,
  fechaLocal,
  horaLocal,
  horasDeFranja,
  instanteLocal,
  lunesDeSemana,
  rangoDelDia,
  sumarDias,
} from './utils/franjas.util';
import { esTransicionValida } from './utils/transiciones-cita.util';

const ESTADO_POSTULACION_HABILITADA = 'APTO_ENTREVISTA';
const CLAVE_BLOQUEO_FRANJA = 3003;
export const MAX_CITAS_POR_FRANJA = 4;
const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;

/** Citas que aparecen en el listado de fichas (P-08): por entrevistar o entrevistadas. */
const ESTADOS_LISTADO_FICHAS = [
  EstadoCitaEntrevista.PROGRAMADA,
  EstadoCitaEntrevista.ASISTIO,
  EstadoCitaEntrevista.NO_ASISTIO,
  EstadoCitaEntrevista.REPROGRAMADA,
];

const ETIQUETA_ESTADO: Record<EstadoCitaEntrevista, string> = {
  [EstadoCitaEntrevista.PROGRAMADA]: 'Programada',
  [EstadoCitaEntrevista.ASISTIO]: 'Asistió',
  [EstadoCitaEntrevista.NO_ASISTIO]: 'No asistió',
  [EstadoCitaEntrevista.REPROGRAMADA]: 'Por reprogramar',
};

export function aPostulanteCita(p: PostulanteResumen): PostulanteCita {
  return {
    postulacionId: p.postulacionId,
    codigoPostulacion: p.codigoPostulacion,
    nombreCompleto: p.nombreCompleto,
    ci: p.ci,
    carrera: p.carrera,
    edad: p.edad,
    gestion: p.gestion,
  };
}

/** Texto en minúsculas y sin tildes, para la búsqueda por nombre. */
export function normalizarTexto(valor: string): string {
  return valor.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** true si el nombre completo o el CI contienen el texto buscado. */
export function coincideBusqueda(p: PostulanteCita, buscar?: string): boolean {
  const texto = buscar ? normalizarTexto(buscar) : '';
  if (texto.length === 0) return true;
  return (
    normalizarTexto(p.nombreCompleto).includes(texto) ||
    p.ci.toLowerCase().includes(texto)
  );
}

function esViolacionUnica(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

function esPersonal(usuario: UsuarioAutenticado): boolean {
  return usuario.rol === Role.ADMIN_PASTORAL || usuario.rol === Role.CATOLIDER;
}

function fichaFinalizada(e: EntrevistaEntity): boolean {
  return e.fichaFinalizadaEn !== null && e.fichaFinalizadaEn !== undefined;
}

/** La cita ya tiene ficha (veredicto o finalización): su estado queda congelado. */
function tieneFicha(e: EntrevistaEntity): boolean {
  return e.dictamen !== null || fichaFinalizada(e);
}

@Injectable()
export class EntrevistasService {
  private readonly logger = new Logger(EntrevistasService.name);

  constructor(
    @InjectRepository(EntrevistaEntity)
    private readonly entrevistas: Repository<EntrevistaEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly lecturas: LecturasM03Service,
    private readonly notificador: NotificadorCitasService,
  ) {}

  // ===================== P-07: Agenda =====================

  async disponibilidad(
    usuario: UsuarioAutenticado,
    semana?: string,
    semestre?: string,
  ): Promise<DisponibilidadSemanal> {
    const config = obtenerAgendaConfig();
    const referencia = semana ?? fechaLocal(new Date(), config.zonaHoraria);
    if (!esFechaValida(referencia)) {
      throw new BadRequestException('semana no es una fecha válida');
    }
    const gestion = await this.gestionDelUsuario(usuario, semestre);
    const lunes = lunesDeSemana(referencia);
    const desde = instanteLocal(lunes, '00:00', config.zonaHoraria);
    const hasta = new Date(desde.getTime() + MS_SEMANA - 1);

    const catolideres = await this.lecturas.listarCatoliderActivos(gestion);
    const capacidad = Math.min(catolideres.length, MAX_CITAS_POR_FRANJA);
    const enSemana = await this.entrevistas.find({
      where: {
        fechaHoraProgramada: Between(desde, hasta),
        estado: In(ESTADOS_QUE_OCUPAN_FRANJA),
      },
    });
    const { citas } = await this.deLaGestion(enSemana, gestion);

    const verDetalle = esPersonal(usuario);
    const nombres = verDetalle
      ? await this.nombresEntrevistadores(citas, catolideres)
      : new Map<number, string>();
    const porFranja = new Map<number, EntrevistaEntity[]>();
    citas.forEach((c) => {
      const t = c.fechaHoraProgramada.getTime();
      porFranja.set(t, [...(porFranja.get(t) ?? []), c]);
    });

    const ahora = Date.now();
    const horas = horasDeFranja(config);
    const dias: DiaAgenda[] = [];
    for (let i = 0; i < 7; i++) {
      const fecha = sumarDias(lunes, i);
      if (!config.dias.includes(diaIso(fecha))) continue;
      dias.push({
        fecha,
        diaIso: diaIso(fecha),
        franjas: horas.map((hora) => {
          const inicio = instanteLocal(fecha, hora, config.zonaHoraria);
          const enLaFranja = porFranja.get(inicio.getTime()) ?? [];
          const ocupadas = enLaFranja.length;
          const libres = Math.max(capacidad - ocupadas, 0);
          const pasada = inicio.getTime() <= ahora;
          return {
            inicio: inicio.toISOString(),
            hora,
            capacidad,
            ocupadas,
            libres,
            pasada,
            disponible: !pasada && libres > 0,
            entrevistadoresOcupados: verDetalle
              ? enLaFranja
                  .filter(
                    (c): c is EntrevistaEntity & { catoliderId: number } =>
                      c.catoliderId !== null,
                  )
                  .map((c) => ({
                    catoliderId: c.catoliderId,
                    nombreCompleto:
                      nombres.get(c.catoliderId) ?? 'Entrevistador',
                    estado: c.estado,
                  }))
              : [],
          };
        }),
      });
    }

    return {
      gestion,
      catolideres: verDetalle ? catolideres : [],
      semanaInicio: lunes,
      horaInicio: config.horaInicio,
      horaFin: config.horaFin,
      duracionMinutos: config.duracionMinutos,
      zonaHoraria: config.zonaHoraria,
      dias,
    };
  }

  /**
   * Postulantes de la gestión que pueden recibir turno: APTO_ENTREVISTA y sin cita,
   * o con una cita previa que quedó en No asistió o Por reprogramar (sin ficha).
   */
  async postulantesAsignables(
    semestre?: string,
  ): Promise<PostulanteAsignable[]> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const aptas = await this.lecturas.listarPostulacionesAptas(gestion);
    if (aptas.length === 0) return [];
    const existentes = await this.entrevistas.find({
      where: { postulacionId: In(aptas.map((p) => p.postulacionId)) },
    });
    const porPostulacion = new Map(existentes.map((e) => [e.postulacionId, e]));

    return aptas.flatMap((p): PostulanteAsignable[] => {
      const cita = porPostulacion.get(p.postulacionId);
      if (!cita) {
        return [
          { ...aPostulanteCita(p), estadoCitaPrevia: null, entrevistaId: null },
        ];
      }
      if (tieneFicha(cita) || !ESTADOS_REASIGNABLES.includes(cita.estado))
        return [];
      return [
        {
          ...aPostulanteCita(p),
          estadoCitaPrevia: cita.estado as
            EstadoCitaEntrevista.NO_ASISTIO | EstadoCitaEntrevista.REPROGRAMADA,
          entrevistaId: cita.id,
        },
      ];
    });
  }

  /** Agenda la cita sin entrevistador: solo fecha, hora y postulante. */
  async agendar(
    usuario: UsuarioAutenticado,
    dto: AgendarEntrevistaDto,
    semestre?: string,
  ): Promise<CitaVista> {
    const postulante = await this.postulanteParaAgendar(usuario, dto, semestre);
    const existente = await this.entrevistas.findOne({
      where: { postulacionId: postulante.postulacionId },
    });
    if (
      existente &&
      (tieneFicha(existente) ||
        !ESTADOS_REASIGNABLES.includes(existente.estado))
    ) {
      throw new ConflictException(
        'Esta postulación ya tiene una entrevista vigente. Si necesitas cambiarla, usa la opción Reprogramar.',
      );
    }
    const fechaHora = this.validarFranja(dto.fechaHora);
    const catoliderAnterior = existente?.catoliderId ?? null;

    let guardada: EntrevistaEntity;
    try {
      guardada = await this.dataSource.transaction(async (manager) => {
        await this.bloquearFranja(manager, fechaHora);
        await this.verificarCupo(
          manager,
          fechaHora,
          existente?.id ?? null,
          postulante.gestion,
        );

        if (existente) {
          // postulacion_id es UNIQUE: el nuevo turno se registra sobre la misma fila.
          existente.catoliderId = null;
          existente.fechaHoraProgramada = fechaHora;
          existente.estado = EstadoCitaEntrevista.PROGRAMADA;
          return manager.save(existente);
        }
        const nueva = manager.create(EntrevistaEntity, {
          postulacionId: postulante.postulacionId,
          catoliderId: null,
          fechaHoraProgramada: fechaHora,
          estado: EstadoCitaEntrevista.PROGRAMADA,
        });
        return manager.save(nueva);
      });
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException(
          'Ya existe una entrevista registrada para esta postulación',
        );
      }
      throw error;
    }

    // Avisos después de confirmar la transacción: nunca se notifica algo revertido.
    const avisos = this.avisosDeCita(guardada, postulante, 'CITA_AGENDADA');
    if (catoliderAnterior !== null)
      avisos.push(this.avisoLiberada(catoliderAnterior, postulante));
    await this.avisar(avisos);
    return this.aVista(guardada, usuario);
  }

  async miEntrevista(usuario: UsuarioAutenticado): Promise<MiEntrevista> {
    const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(
      usuario.id,
    );
    if (!postulacion) {
      return { postulacion: null, entrevista: null };
    }
    const entrevista = await this.entrevistas.findOne({
      where: { postulacionId: postulacion.postulacionId },
    });
    return {
      postulacion: {
        codigoPostulacion: postulacion.codigoPostulacion,
        estadoPostulacion: postulacion.estadoPostulacion,
        nombreCompleto: postulacion.nombreCompleto,
      },
      entrevista: entrevista ? await this.aVista(entrevista, usuario) : null,
    };
  }

  async citasDelDia(
    usuario: UsuarioAutenticado,
    fecha: string,
    semestre?: string,
  ): Promise<CitasDelDia> {
    if (!esFechaValida(fecha)) {
      throw new BadRequestException('fecha no es una fecha válida');
    }
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const { desde, hasta } = rangoDelDia(
      fecha,
      obtenerAgendaConfig().zonaHoraria,
    );
    const [catolideres, delDia] = await Promise.all([
      this.lecturas.listarCatoliderActivos(gestion),
      this.entrevistas.find({
        where: {
          fechaHoraProgramada: Between(desde, new Date(hasta.getTime() - 1)),
        },
        order: { fechaHoraProgramada: 'ASC', id: 'ASC' },
      }),
    ]);
    const { citas, postulantes } = await this.deLaGestion(delDia, gestion);
    return {
      fecha,
      gestion,
      catolideres,
      citas: await this.aVistas(citas, usuario, postulantes),
    };
  }

  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoCitaDto,
  ): Promise<CitaVista> {
    const entrevista = await this.buscar(id);
    this.verificarGestion(usuario);
    if (tieneFicha(entrevista)) {
      throw new ConflictException(
        'La ficha de esta entrevista ya fue registrada; su estado no puede cambiar',
      );
    }
    if (!esTransicionValida(entrevista.estado, dto.estado, false)) {
      throw new ConflictException(
        `No se puede pasar de «${ETIQUETA_ESTADO[entrevista.estado]}» a «${ETIQUETA_ESTADO[dto.estado]}»`,
      );
    }
    entrevista.estado = dto.estado;
    const guardada = await this.entrevistas.save(entrevista);

    if (dto.estado === EstadoCitaEntrevista.REPROGRAMADA) {
      const postulante = await this.lecturas.obtenerPostulante(
        guardada.postulacionId,
      );
      await this.avisar([
        {
          destinatarioId: postulante.userId,
          titulo: 'Tu entrevista debe reprogramarse',
          mensaje:
            'Elige un nuevo turno para tu entrevista presencial en el calendario.',
          tipo: 'CITA_POR_REPROGRAMAR',
          enlace: '/entrevistas',
          gestion: postulante.gestion,
        },
      ]);
    }
    return this.aVista(guardada, usuario);
  }

  /**
   * Cambia la fecha de la cita. El entrevistador se libera: lo asignará quien pulse
   * "Entrevistar" en el nuevo turno.
   */
  async reprogramar(
    usuario: UsuarioAutenticado,
    id: number,
    dto: ReprogramarEntrevistaDto,
  ): Promise<CitaVista> {
    const entrevista = await this.buscar(id);
    const postulante = await this.lecturas.obtenerPostulante(
      entrevista.postulacionId,
    );
    let estadosPermitidos: EstadoCitaEntrevista[];
    if (usuario.rol === Role.POSTULANTE) {
      if (postulante.userId !== usuario.id) {
        throw new ForbiddenException(
          'Solo puedes reprogramar tu propia entrevista',
        );
      }
      estadosPermitidos = [
        EstadoCitaEntrevista.PROGRAMADA,
        EstadoCitaEntrevista.REPROGRAMADA,
      ];
    } else {
      this.verificarGestion(usuario);
      estadosPermitidos = [
        EstadoCitaEntrevista.PROGRAMADA,
        ...ESTADOS_REASIGNABLES,
      ];
    }
    if (
      tieneFicha(entrevista) ||
      !estadosPermitidos.includes(entrevista.estado)
    ) {
      throw new ConflictException('Esta entrevista ya no puede reprogramarse');
    }
    const fechaHora = this.validarFranja(dto.fechaHora);
    const catoliderAnterior = entrevista.catoliderId;

    const guardada = await this.dataSource.transaction(async (manager) => {
      await this.bloquearFranja(manager, fechaHora);
      await this.verificarCupo(
        manager,
        fechaHora,
        entrevista.id,
        postulante.gestion,
      );
      entrevista.catoliderId = null;
      entrevista.fechaHoraProgramada = fechaHora;
      entrevista.estado = EstadoCitaEntrevista.PROGRAMADA;
      return manager.save(entrevista);
    });

    const avisos = this.avisosDeCita(guardada, postulante, 'CITA_REPROGRAMADA');
    if (catoliderAnterior !== null)
      avisos.push(this.avisoLiberada(catoliderAnterior, postulante));
    await this.avisar(avisos);
    return this.aVista(guardada, usuario);
  }

  // ===================== P-08: Ficha =====================

  /**
   * Citas de la gestión por entrevistar (PROGRAMADA) o entrevistadas (ASISTIO), para
   * ambos roles. `buscar` filtra por nombre o CI del entrevistado. También lo consume
   * Ubicación (P-14), por eso la forma de CitaVista solo se amplía.
   */
  async listarFichas(
    usuario: UsuarioAutenticado,
    semestre?: string,
    buscar?: string,
  ): Promise<CitaVista[]> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const candidatas = await this.entrevistas.find({
      where: { estado: In(ESTADOS_LISTADO_FICHAS) },
      order: { fechaHoraProgramada: 'ASC', id: 'ASC' },
    });
    const { citas, postulantes } = await this.deLaGestion(candidatas, gestion);
    const vistas = await this.aVistas(citas, usuario, postulantes);
    return vistas.filter((v) => coincideBusqueda(v.postulante, buscar));
  }

  async detalle(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<DetalleEntrevista> {
    const entrevista = await this.buscar(id);
    this.verificarGestion(usuario);
    return this.aDetalle(entrevista, usuario);
  }

  /**
   * Botón "Entrevistar": el usuario actual queda como entrevistador y la cita pasa a
   * Asistió. Devuelve el detalle para abrir la ficha directamente.
   */
  async entrevistar(
    usuario: UsuarioAutenticado,
    id: number,
  ): Promise<DetalleEntrevista> {
    this.verificarGestion(usuario);
    const guardada = await this.dataSource.transaction(async (manager) => {
      const entrevista = await manager.findOne(EntrevistaEntity, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!entrevista) {
        throw new NotFoundException(`Entrevista ${id} no encontrada`);
      }
      if (fichaFinalizada(entrevista)) {
        throw new ConflictException('Esta entrevista ya fue finalizada');
      }
      const libre =
        entrevista.estado === EstadoCitaEntrevista.PROGRAMADA ||
        entrevista.estado === EstadoCitaEntrevista.ASISTIO;
      if (!libre) {
        throw new ConflictException(
          `La cita está «${ETIQUETA_ESTADO[entrevista.estado]}»; reprográmala antes de entrevistar`,
        );
      }
      // Una asignación previa en una cita programada no implica que ya se inició.
      // Solo protegemos al entrevistador que tiene una entrevista en curso.
      if (
        entrevista.estado === EstadoCitaEntrevista.ASISTIO &&
        entrevista.catoliderId !== null &&
        entrevista.catoliderId !== usuario.id
      ) {
        const nombres = await this.lecturas.obtenerNombresUsuarios([
          entrevista.catoliderId,
        ]);
        const nombre =
          nombres.get(entrevista.catoliderId) ?? 'otro entrevistador';
        throw new ConflictException(
          `Esta entrevista ya la está realizando ${nombre}`,
        );
      }
      entrevista.catoliderId = usuario.id;
      entrevista.estado = EstadoCitaEntrevista.ASISTIO;
      return manager.save(entrevista);
    });
    return this.aDetalle(guardada, usuario);
  }

  /** "Guardar borrador": la ficha sigue editable. */
  async registrarFicha(
    usuario: UsuarioAutenticado,
    id: number,
    dto: RegistrarFichaEntrevistaDto,
  ): Promise<DetalleEntrevista> {
    const entrevista = await this.buscar(id);
    await this.aplicarFicha(usuario, entrevista, dto);
    return this.aDetalle(await this.entrevistas.save(entrevista), usuario);
  }

  /** "Finalizar Entrevista": exige los campos obligatorios y bloquea la edición posterior. */
  async finalizarFicha(
    usuario: UsuarioAutenticado,
    id: number,
    dto: FinalizarFichaEntrevistaDto,
  ): Promise<DetalleEntrevista> {
    const entrevista = await this.buscar(id);
    await this.aplicarFicha(usuario, entrevista, dto);
    entrevista.fichaFinalizadaEn = new Date();
    const guardada = await this.entrevistas.save(entrevista);

    if (
      guardada.dictamen === DictamenEntrevista.NO_RECOMENDADO &&
      typeof this.dataSource?.query === 'function'
    ) {
      await this.dataSource.query(
        `UPDATE usuarios
            SET activo = false, updated_at = now()
          WHERE id = (SELECT user_id FROM postulaciones WHERE id = $1)
            AND rol::text IN ('POSTULANTE', 'INTERESADO')`,
        [guardada.postulacionId],
      );
    }

    return this.aDetalle(guardada, usuario);
  }

  /** Proyectos Receptores activos de la gestión (selector "Proyecto Sugerido"). */
  async proyectosReceptores(
    semestre?: string,
  ): Promise<ProyectoReceptorOpcion[]> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    return this.lecturas.listarProyectosReceptores(gestion);
  }

  // ===================== Auxiliares =====================

  private async aplicarFicha(
    usuario: UsuarioAutenticado,
    entrevista: EntrevistaEntity,
    dto: RegistrarFichaEntrevistaDto,
  ): Promise<void> {
    if (fichaFinalizada(entrevista)) {
      throw new ConflictException(
        'La entrevista ya fue finalizada; la ficha no puede editarse',
      );
    }
    if (entrevista.estado !== EstadoCitaEntrevista.ASISTIO) {
      throw new BadRequestException(
        'Pulsa «Entrevistar» antes de llenar la ficha',
      );
    }
    if (!this.puedeEditarFicha(usuario, entrevista)) {
      throw new ForbiddenException(
        'Solo el entrevistador asignado o Administración Pastoral pueden llenar esta ficha',
      );
    }
    const idsProyectosSolicitados =
      dto.proyectosSugeridosIds && dto.proyectosSugeridosIds.length > 0
        ? [...new Set(dto.proyectosSugeridosIds)]
        : dto.proyectoReceptorSugeridoId !== undefined
          ? [dto.proyectoReceptorSugeridoId]
          : [];
    const idsProyectosValidados: number[] = [];
    for (const idProy of idsProyectosSolicitados) {
      const proyecto = await this.lecturas.obtenerProyectoReceptor(idProy);
      if (!proyecto) {
        throw new BadRequestException(
          'Uno de los Proyectos Receptores sugeridos no existe o no está activo',
        );
      }
      idsProyectosValidados.push(proyecto.id);
    }
    const proyectoId: number | null = idsProyectosValidados[0] ?? null;
    const horarios = dto.horariosDisponibles ?? [];
    if (horarios.some((h) => h.horaFin <= h.horaInicio)) {
      throw new BadRequestException(
        'En cada horario, la hora de fin debe ser posterior a la de inicio',
      );
    }

    entrevista.observacionesMotivacion = dto.observacionesMotivacion ?? null;
    entrevista.manejoTransporte = dto.manejoTransporte ?? null;
    entrevista.tiempoSemanal = dto.tiempoSemanal ?? null;
    entrevista.horariosDisponibles = horarios.map((h) => ({
      dia: h.dia,
      horaInicio: h.horaInicio,
      horaFin: h.horaFin,
    }));
    entrevista.observacionesCompromiso = dto.observacionesCompromiso ?? null;
    entrevista.observacionesTrabajoEquipo =
      dto.observacionesTrabajoEquipo ?? null;
    entrevista.aperturaReligiosaEscala = dto.aperturaReligiosaEscala ?? null;
    entrevista.observacionesRecomendaciones =
      dto.observacionesRecomendaciones ?? null;
    entrevista.proyectoReceptorSugeridoId = proyectoId;
    entrevista.proyectosSugeridosIds = idsProyectosValidados;
    entrevista.respuestasGuia = dto.respuestasGuia ?? null;
    entrevista.religion = dto.religion?.trim() || null;
    entrevista.dictamen = dto.dictamen ?? null;
  }

  /** Gestión que corresponde: la de su postulación para el Postulante; la del Sidebar para el personal. */
  private async gestionDelUsuario(
    usuario: UsuarioAutenticado,
    semestre?: string,
  ): Promise<string> {
    if (usuario.rol === Role.POSTULANTE) {
      const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(
        usuario.id,
      );
      if (postulacion) return postulacion.gestion;
    }
    return (await this.lecturas.resolverGestion(semestre)).codigo;
  }

  private async postulanteParaAgendar(
    usuario: UsuarioAutenticado,
    dto: AgendarEntrevistaDto,
    semestre?: string,
  ): Promise<PostulanteResumen> {
    if (esPersonal(usuario)) {
      if (dto.postulacionId === undefined) {
        throw new BadRequestException(
          'Indica la postulación a la que se asigna la entrevista',
        );
      }
      const postulante = await this.lecturas.obtenerPostulante(
        dto.postulacionId,
      );
      if (postulante.estadoPostulacion !== ESTADO_POSTULACION_HABILITADA) {
        throw new BadRequestException(
          'La postulación todavía no está habilitada para la entrevista',
        );
      }
      const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
      if (postulante.gestion !== gestion) {
        throw new BadRequestException(
          `La postulación no pertenece a la gestión ${gestion}`,
        );
      }
      return postulante;
    }
    if (dto.postulacionId !== undefined) {
      throw new ForbiddenException(
        'Solo el personal puede elegir la postulación',
      );
    }
    const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(
      usuario.id,
    );
    if (!postulacion) {
      throw new NotFoundException(
        'No tienes una postulación registrada en la gestión activa',
      );
    }
    if (postulacion.estadoPostulacion !== ESTADO_POSTULACION_HABILITADA) {
      throw new BadRequestException(
        'Tu postulación todavía no está habilitada para la entrevista',
      );
    }
    return postulacion;
  }

  /** Separa las citas de la gestión indicada (la gestión de una cita es la de su postulación). */
  private async deLaGestion(
    citas: EntrevistaEntity[],
    gestion: string,
  ): Promise<{
    citas: EntrevistaEntity[];
    postulantes: Map<number, PostulanteResumen>;
  }> {
    const postulantes = await this.lecturas.obtenerPostulantes([
      ...new Set(citas.map((c) => c.postulacionId)),
    ]);
    return {
      citas: citas.filter(
        (c) => postulantes.get(c.postulacionId)?.gestion === gestion,
      ),
      postulantes,
    };
  }

  private async nombresEntrevistadores(
    citas: EntrevistaEntity[],
    catolideres: { userId: number; nombreCompleto: string }[],
  ): Promise<Map<number, string>> {
    const nombres = new Map(
      catolideres.map((c) => [c.userId, c.nombreCompleto]),
    );
    const faltantes = [
      ...new Set(
        citas
          .map((c) => c.catoliderId)
          .filter((v): v is number => v !== null && !nombres.has(v)),
      ),
    ];
    if (faltantes.length > 0) {
      (await this.lecturas.obtenerNombresUsuarios(faltantes)).forEach(
        (nombre, id) => nombres.set(id, nombre),
      );
    }
    return nombres;
  }

  private avisosDeCita(
    cita: EntrevistaEntity,
    postulante: PostulanteResumen,
    tipo: 'CITA_AGENDADA' | 'CITA_REPROGRAMADA',
  ): NotificacionCita[] {
    const zona = obtenerAgendaConfig().zonaHoraria;
    const fecha = fechaLocal(cita.fechaHoraProgramada, zona);
    const cuando = `${fecha} a las ${horaLocal(cita.fechaHoraProgramada, zona)}`;
    const titulo =
      tipo === 'CITA_AGENDADA'
        ? 'Entrevista agendada'
        : 'Entrevista reprogramada';
    return [
      {
        destinatarioId: postulante.userId,
        titulo,
        mensaje: `Tu entrevista presencial quedó para el ${cuando}.`,
        tipo,
        enlace: '/entrevistas',
        gestion: postulante.gestion,
      },
    ];
  }

  private avisoLiberada(
    catoliderId: number,
    postulante: PostulanteResumen,
  ): NotificacionCita {
    return {
      destinatarioId: catoliderId,
      titulo: 'Cita de entrevista liberada',
      mensaje: `La entrevista de ${postulante.nombreCompleto} cambió de horario y quedó sin entrevistador.`,
      tipo: 'CITA_LIBERADA',
      enlace: '/entrevistas',
      gestion: postulante.gestion,
    };
  }

  /** Un aviso que falla no revierte la cita: se registra y se continúa. */
  private async avisar(avisos: NotificacionCita[]): Promise<void> {
    for (const aviso of avisos) {
      try {
        await this.notificador.notificar(aviso);
      } catch (error) {
        this.logger.warn(
          `No se pudo enviar el aviso ${aviso.tipo} al usuario ${aviso.destinatarioId}: ${(error as Error)?.message ?? error}`,
        );
      }
    }
  }

  private async buscar(id: number): Promise<EntrevistaEntity> {
    const entrevista = await this.entrevistas.findOne({ where: { id } });
    if (!entrevista) {
      throw new NotFoundException(`Entrevista ${id} no encontrada`);
    }
    return entrevista;
  }

  /** Agenda: Administración Pastoral y cualquier Catolíder (el entrevistador se asigna después). */
  private puedeGestionar(usuario: UsuarioAutenticado): boolean {
    return esPersonal(usuario);
  }

  private puedeEntrevistar(
    usuario: UsuarioAutenticado,
    e: EntrevistaEntity,
  ): boolean {
    if (!esPersonal(usuario) || fichaFinalizada(e)) return false;
    if (e.estado === EstadoCitaEntrevista.PROGRAMADA) return true;
    return (
      e.estado === EstadoCitaEntrevista.ASISTIO &&
      (e.catoliderId === null || e.catoliderId === usuario.id)
    );
  }

  private puedeEditarFicha(
    usuario: UsuarioAutenticado,
    e: EntrevistaEntity,
  ): boolean {
    if (fichaFinalizada(e) || e.estado !== EstadoCitaEntrevista.ASISTIO)
      return false;
    return (
      usuario.rol === Role.ADMIN_PASTORAL ||
      (usuario.rol === Role.CATOLIDER && e.catoliderId === usuario.id)
    );
  }

  private verificarGestion(usuario: UsuarioAutenticado): void {
    if (!this.puedeGestionar(usuario)) {
      throw new ForbiddenException(
        'Solo Administración Pastoral o los Catolíderes pueden gestionar entrevistas',
      );
    }
  }

  private validarFranja(valor: string): Date {
    const fechaHora = new Date(valor);
    if (Number.isNaN(fechaHora.getTime())) {
      throw new BadRequestException('fechaHora no es una fecha válida');
    }
    if (!esInicioDeFranja(fechaHora, obtenerAgendaConfig())) {
      throw new BadRequestException(
        'La fecha y hora elegidas no corresponden a una franja de entrevista',
      );
    }
    if (fechaHora.getTime() <= Date.now()) {
      throw new BadRequestException(
        'La franja elegida ya pasó; elige una fecha futura',
      );
    }
    return fechaHora;
  }

  /** Serializa las reservas de una misma franja para evitar sobrecupos. */
  private async bloquearFranja(
    manager: EntityManager,
    fechaHora: Date,
  ): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [
      CLAVE_BLOQUEO_FRANJA,
      Math.floor(fechaHora.getTime() / 60000),
    ]);
  }

  /** Capacidad del bloque: min(entrevistadores activos de la gestión, 4) citas. */
  private async verificarCupo(
    manager: EntityManager,
    fechaHora: Date,
    excluirEntrevistaId: number | null,
    gestion: string,
  ): Promise<void> {
    const catolideres = await this.lecturas.listarCatoliderActivos(gestion);
    const capacidad = Math.min(catolideres.length, MAX_CITAS_POR_FRANJA);
    if (capacidad === 0) {
      throw new ConflictException(
        'No hay Catolíderes activos para atender entrevistas en esta gestión',
      );
    }
    const excluir =
      excluirEntrevistaId !== null ? { id: Not(excluirEntrevistaId) } : {};
    const enFranja = await manager.find(EntrevistaEntity, {
      where: {
        fechaHoraProgramada: fechaHora,
        estado: In(ESTADOS_QUE_OCUPAN_FRANJA),
        ...excluir,
      },
    });
    if (enFranja.length >= capacidad) {
      throw new ConflictException(
        `La franja elegida ya no tiene cupo (máximo ${capacidad} citas). Elige otra.`,
      );
    }
  }

  private async aVistas(
    citas: EntrevistaEntity[],
    usuario: UsuarioAutenticado,
    postulantesConocidos?: Map<number, PostulanteResumen>,
  ): Promise<CitaVista[]> {
    const [postulantes, nombres, proyectos] = await Promise.all([
      postulantesConocidos ??
        this.lecturas.obtenerPostulantes(citas.map((c) => c.postulacionId)),
      this.lecturas.obtenerNombresUsuarios([
        ...new Set(
          citas
            .map((c) => c.catoliderId)
            .filter((v): v is number => v !== null),
        ),
      ]),
      this.lecturas.obtenerNombresProyectos([
        ...new Set(
          citas.flatMap((c) => {
            const lista = Array.isArray(c.proyectosSugeridosIds)
              ? c.proyectosSugeridosIds
              : [];
            return c.proyectoReceptorSugeridoId !== null
              ? [c.proyectoReceptorSugeridoId, ...lista]
              : lista;
          }),
        ),
      ]),
    ]);
    const zona = obtenerAgendaConfig().zonaHoraria;
    return citas.flatMap((c) => {
      const postulante = postulantes.get(c.postulacionId);
      if (!postulante) return [];
      const idsLista =
        Array.isArray(c.proyectosSugeridosIds) &&
        c.proyectosSugeridosIds.length > 0
          ? c.proyectosSugeridosIds
          : c.proyectoReceptorSugeridoId !== null
            ? [c.proyectoReceptorSugeridoId]
            : [];
      const proyectosSugeridos = idsLista.flatMap((id) => {
        const nombre = proyectos.get(id);
        return nombre ? [{ id, nombre }] : [];
      });
      return [
        {
          id: c.id,
          fechaHora: c.fechaHoraProgramada.toISOString(),
          fecha: fechaLocal(c.fechaHoraProgramada, zona),
          hora: horaLocal(c.fechaHoraProgramada, zona),
          estado: c.estado,
          catoliderId: c.catoliderId,
          catoliderNombre:
            c.catoliderId !== null
              ? (nombres.get(c.catoliderId) ?? null)
              : null,
          postulante: aPostulanteCita(postulante),
          fichaRegistrada: c.dictamen !== null,
          fichaFinalizada: fichaFinalizada(c),
          dictamen: c.dictamen,
          proyectoSugeridoId: c.proyectoReceptorSugeridoId,
          proyectoSugeridoNombre:
            c.proyectoReceptorSugeridoId !== null
              ? (proyectos.get(c.proyectoReceptorSugeridoId) ?? null)
              : null,
          proyectosSugeridos,
          puedeGestionar: this.puedeGestionar(usuario),
          puedeEntrevistar: this.puedeEntrevistar(usuario, c),
          puedeEditarFicha: this.puedeEditarFicha(usuario, c),
        },
      ];
    });
  }

  private async aVista(
    cita: EntrevistaEntity,
    usuario: UsuarioAutenticado,
  ): Promise<CitaVista> {
    const [vista] = await this.aVistas([cita], usuario);
    if (!vista) {
      throw new NotFoundException(
        'No se encontró la postulación asociada a la entrevista',
      );
    }
    return vista;
  }

  private async aDetalle(
    e: EntrevistaEntity,
    usuario: UsuarioAutenticado,
  ): Promise<DetalleEntrevista> {
    const cita = await this.aVista(e, usuario);
    return {
      cita,
      ficha: {
        observacionesMotivacion: e.observacionesMotivacion,
        manejoTransporte: e.manejoTransporte,
        tiempoSemanal: e.tiempoSemanal,
        horariosDisponibles: e.horariosDisponibles ?? [],
        observacionesCompromiso: e.observacionesCompromiso,
        observacionesTrabajoEquipo: e.observacionesTrabajoEquipo,
        aperturaReligiosaEscala: e.aperturaReligiosaEscala,
        observacionesRecomendaciones: e.observacionesRecomendaciones,
        proyectoReceptorSugeridoId: e.proyectoReceptorSugeridoId,
        proyectoReceptorSugeridoNombre: cita.proyectoSugeridoNombre,
        proyectosSugeridosIds: cita.proyectosSugeridos.map((p) => p.id),
        proyectosSugeridos: cita.proyectosSugeridos,
        respuestasGuia: e.respuestasGuia ?? {},
        religion: e.religion ?? null,
        dictamen: e.dictamen,
        finalizadaEn: fichaFinalizada(e)
          ? (e.fichaFinalizadaEn as Date).toISOString()
          : null,
      },
    };
  }
}
