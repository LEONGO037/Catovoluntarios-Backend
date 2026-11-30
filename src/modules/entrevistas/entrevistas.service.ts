import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, EntityManager, In, Not, QueryFailedError, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import {
  CatoliderActivo,
  LecturasExternasService,
  PostulanteResumen,
} from '../../simulados-m03/lecturas-externas.service';
import { obtenerAgendaConfig } from './config/agenda.config';
import {
  AgendarEntrevistaDto,
  CambiarEstadoCitaDto,
  ReprogramarEntrevistaDto,
} from './dtos/agenda.dto';
import { RegistrarFichaEntrevistaDto } from './dtos/ficha-entrevista.dto';
import { EntrevistaEntity } from './entities/entrevista.entity';
import {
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
const MAX_CITAS_POR_FRANJA = 4;
const MS_SEMANA = 7 * 24 * 60 * 60 * 1000;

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

function esViolacionUnica(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

function esPersonal(usuario: UsuarioAutenticado): boolean {
  return usuario.rol === Role.ADMIN_PASTORAL || usuario.rol === Role.CATOLIDER;
}

@Injectable()
export class EntrevistasService {
  private readonly logger = new Logger(EntrevistasService.name);

  constructor(
    @InjectRepository(EntrevistaEntity)
    private readonly entrevistas: Repository<EntrevistaEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly lecturas: LecturasExternasService,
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
      where: { fechaHoraProgramada: Between(desde, hasta), estado: In(ESTADOS_QUE_OCUPAN_FRANJA) },
    });
    const { citas } = await this.deLaGestion(enSemana, gestion);

    const verDetalle = esPersonal(usuario);
    const nombres = verDetalle ? await this.nombresEntrevistadores(citas, catolideres) : new Map<number, string>();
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
                  .filter((c): c is EntrevistaEntity & { catoliderId: number } => c.catoliderId !== null)
                  .map((c) => ({
                    catoliderId: c.catoliderId,
                    nombreCompleto: nombres.get(c.catoliderId) ?? 'Entrevistador',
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
  async postulantesAsignables(semestre?: string): Promise<PostulanteAsignable[]> {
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
        return [{ ...aPostulanteCita(p), estadoCitaPrevia: null, entrevistaId: null }];
      }
      if (cita.dictamen !== null || !ESTADOS_REASIGNABLES.includes(cita.estado)) return [];
      return [
        {
          ...aPostulanteCita(p),
          estadoCitaPrevia: cita.estado as EstadoCitaEntrevista.NO_ASISTIO | EstadoCitaEntrevista.REPROGRAMADA,
          entrevistaId: cita.id,
        },
      ];
    });
  }

  async agendar(
    usuario: UsuarioAutenticado,
    dto: AgendarEntrevistaDto,
    semestre?: string,
  ): Promise<CitaVista> {
    const postulante = await this.postulanteParaAgendar(usuario, dto, semestre);
    const existente = await this.entrevistas.findOne({
      where: { postulacionId: postulante.postulacionId },
    });
    if (existente && (existente.dictamen !== null || !ESTADOS_REASIGNABLES.includes(existente.estado))) {
      throw new ConflictException(
        'Esta postulación ya tiene una entrevista vigente. Si necesitas cambiarla, usa la opción Reprogramar.',
      );
    }
    const fechaHora = this.validarFranja(dto.fechaHora);

    let guardada: EntrevistaEntity;
    try {
      guardada = await this.dataSource.transaction(async (manager) => {
        await this.bloquearFranja(manager, fechaHora);
        const excluir = existente?.id ?? null;
        const catoliderId =
          dto.catoliderId !== undefined
            ? await this.validarCatoliderLibre(manager, fechaHora, dto.catoliderId, excluir, postulante.gestion)
            : await this.elegirCatolider(manager, fechaHora, null, excluir, postulante.gestion);

        if (existente) {
          // postulacion_id es UNIQUE: el nuevo turno se registra sobre la misma fila.
          existente.catoliderId = catoliderId;
          existente.fechaHoraProgramada = fechaHora;
          existente.estado = EstadoCitaEntrevista.PROGRAMADA;
          return manager.save(existente);
        }
        const nueva = manager.create(EntrevistaEntity, {
          postulacionId: postulante.postulacionId,
          catoliderId,
          fechaHoraProgramada: fechaHora,
          estado: EstadoCitaEntrevista.PROGRAMADA,
        });
        return manager.save(nueva);
      });
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException('Ya existe una entrevista registrada para esta postulación');
      }
      throw error;
    }

    // Avisos después de confirmar la transacción: nunca se notifica algo revertido.
    await this.avisar(this.avisosDeCita(guardada, postulante, 'CITA_AGENDADA'));
    return this.aVista(guardada, usuario);
  }

  async miEntrevista(usuario: UsuarioAutenticado): Promise<MiEntrevista> {
    const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(usuario.id);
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

  async citasDelDia(usuario: UsuarioAutenticado, fecha: string, semestre?: string): Promise<CitasDelDia> {
    if (!esFechaValida(fecha)) {
      throw new BadRequestException('fecha no es una fecha válida');
    }
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const { desde, hasta } = rangoDelDia(fecha, obtenerAgendaConfig().zonaHoraria);
    const [catolideres, delDia] = await Promise.all([
      this.lecturas.listarCatoliderActivos(gestion),
      this.entrevistas.find({
        where: { fechaHoraProgramada: Between(desde, new Date(hasta.getTime() - 1)) },
        order: { fechaHoraProgramada: 'ASC', id: 'ASC' },
      }),
    ]);
    const { citas, postulantes } = await this.deLaGestion(delDia, gestion);
    return { fecha, gestion, catolideres, citas: await this.aVistas(citas, usuario, postulantes) };
  }

  async cambiarEstado(
    usuario: UsuarioAutenticado,
    id: number,
    dto: CambiarEstadoCitaDto,
  ): Promise<CitaVista> {
    const entrevista = await this.buscar(id);
    this.verificarGestion(usuario, entrevista);
    if (entrevista.dictamen !== null) {
      throw new ConflictException('La ficha de esta entrevista ya fue registrada; su estado no puede cambiar');
    }
    if (!esTransicionValida(entrevista.estado, dto.estado, false)) {
      throw new ConflictException(
        `No se puede pasar de «${ETIQUETA_ESTADO[entrevista.estado]}» a «${ETIQUETA_ESTADO[dto.estado]}»`,
      );
    }
    entrevista.estado = dto.estado;
    const guardada = await this.entrevistas.save(entrevista);

    if (dto.estado === EstadoCitaEntrevista.REPROGRAMADA) {
      const postulante = await this.lecturas.obtenerPostulante(guardada.postulacionId);
      await this.avisar([
        {
          destinatarioId: postulante.userId,
          titulo: 'Tu entrevista debe reprogramarse',
          mensaje: 'Elige un nuevo turno para tu entrevista presencial en el calendario.',
          tipo: 'CITA_POR_REPROGRAMAR',
          enlace: '/entrevistas',
          gestion: postulante.gestion,
        },
      ]);
    }
    return this.aVista(guardada, usuario);
  }

  async reprogramar(
    usuario: UsuarioAutenticado,
    id: number,
    dto: ReprogramarEntrevistaDto,
  ): Promise<CitaVista> {
    const entrevista = await this.buscar(id);
    const postulante = await this.lecturas.obtenerPostulante(entrevista.postulacionId);
    let estadosPermitidos: EstadoCitaEntrevista[];
    if (usuario.rol === Role.POSTULANTE) {
      if (postulante.userId !== usuario.id) {
        throw new ForbiddenException('Solo puedes reprogramar tu propia entrevista');
      }
      estadosPermitidos = [EstadoCitaEntrevista.PROGRAMADA, EstadoCitaEntrevista.REPROGRAMADA];
    } else {
      this.verificarGestion(usuario, entrevista);
      estadosPermitidos = [EstadoCitaEntrevista.PROGRAMADA, ...ESTADOS_REASIGNABLES];
    }
    if (entrevista.dictamen !== null || !estadosPermitidos.includes(entrevista.estado)) {
      throw new ConflictException('Esta entrevista ya no puede reprogramarse');
    }
    const fechaHora = this.validarFranja(dto.fechaHora);
    const catoliderAnterior = entrevista.catoliderId;

    const guardada = await this.dataSource.transaction(async (manager) => {
      await this.bloquearFranja(manager, fechaHora);
      entrevista.catoliderId = await this.elegirCatolider(
        manager,
        fechaHora,
        entrevista.catoliderId,
        entrevista.id,
        postulante.gestion,
      );
      entrevista.fechaHoraProgramada = fechaHora;
      entrevista.estado = EstadoCitaEntrevista.PROGRAMADA;
      return manager.save(entrevista);
    });

    const avisos = this.avisosDeCita(guardada, postulante, 'CITA_REPROGRAMADA');
    if (catoliderAnterior !== null && catoliderAnterior !== guardada.catoliderId) {
      avisos.push({
        destinatarioId: catoliderAnterior,
        titulo: 'Cita de entrevista liberada',
        mensaje: `La entrevista de ${postulante.nombreCompleto} fue reasignada a otro entrevistador.`,
        tipo: 'CITA_LIBERADA',
        enlace: '/entrevistas',
        gestion: postulante.gestion,
      });
    }
    await this.avisar(avisos);
    return this.aVista(guardada, usuario);
  }

  // ===================== P-08: Ficha =====================

  async listarFichas(usuario: UsuarioAutenticado, semestre?: string): Promise<CitaVista[]> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const asistidas = await this.entrevistas.find({
      where: {
        estado: EstadoCitaEntrevista.ASISTIO,
        ...(usuario.rol === Role.CATOLIDER ? { catoliderId: usuario.id } : {}),
      },
      order: { fechaHoraProgramada: 'DESC' },
    });
    const { citas, postulantes } = await this.deLaGestion(asistidas, gestion);
    return this.aVistas(citas, usuario, postulantes);
  }

  async detalle(usuario: UsuarioAutenticado, id: number): Promise<DetalleEntrevista> {
    const entrevista = await this.buscar(id);
    this.verificarGestion(usuario, entrevista);
    return this.aDetalle(entrevista, usuario);
  }

  async registrarFicha(
    usuario: UsuarioAutenticado,
    id: number,
    dto: RegistrarFichaEntrevistaDto,
  ): Promise<DetalleEntrevista> {
    const entrevista = await this.buscar(id);
    this.verificarGestion(usuario, entrevista);
    if (entrevista.estado !== EstadoCitaEntrevista.ASISTIO) {
      throw new BadRequestException(
        'La ficha solo puede registrarse cuando la cita está marcada como Asistió',
      );
    }
    const proyecto = await this.lecturas.obtenerProyectoReceptor(dto.proyectoReceptorSugeridoId);
    if (!proyecto) {
      throw new BadRequestException('El Proyecto Receptor sugerido no existe o no está activo');
    }
    const horarios = dto.horariosDisponibles ?? [];
    if (horarios.some((h) => h.horaFin <= h.horaInicio)) {
      throw new BadRequestException('En cada horario, la hora de fin debe ser posterior a la de inicio');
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
    entrevista.observacionesTrabajoEquipo = dto.observacionesTrabajoEquipo ?? null;
    entrevista.aperturaReligiosaEscala = dto.aperturaReligiosaEscala;
    entrevista.observacionesRecomendaciones = dto.observacionesRecomendaciones ?? null;
    entrevista.proyectoReceptorSugeridoId = proyecto.id;
    entrevista.dictamen = dto.dictamen;

    return this.aDetalle(await this.entrevistas.save(entrevista), usuario);
  }

  // ===================== Auxiliares =====================

  /** Gestión que corresponde: la de su postulación para el Postulante; la del Sidebar para el personal. */
  private async gestionDelUsuario(usuario: UsuarioAutenticado, semestre?: string): Promise<string> {
    if (usuario.rol === Role.POSTULANTE) {
      const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(usuario.id);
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
        throw new BadRequestException('Indica la postulación a la que se asigna la entrevista');
      }
      const postulante = await this.lecturas.obtenerPostulante(dto.postulacionId);
      if (postulante.estadoPostulacion !== ESTADO_POSTULACION_HABILITADA) {
        throw new BadRequestException('La postulación todavía no está habilitada para la entrevista');
      }
      const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
      if (postulante.gestion !== gestion) {
        throw new BadRequestException(`La postulación no pertenece a la gestión ${gestion}`);
      }
      return postulante;
    }
    if (dto.postulacionId !== undefined || dto.catoliderId !== undefined) {
      throw new ForbiddenException('Solo el personal puede elegir postulación o entrevistador');
    }
    const postulacion = await this.lecturas.obtenerPostulacionActivaDeUsuario(usuario.id);
    if (!postulacion) {
      throw new NotFoundException('No tienes una postulación registrada en la gestión activa');
    }
    if (postulacion.estadoPostulacion !== ESTADO_POSTULACION_HABILITADA) {
      throw new BadRequestException('Tu postulación todavía no está habilitada para la entrevista');
    }
    return postulacion;
  }

  /** Separa las citas de la gestión indicada (la gestión de una cita es la de su postulación). */
  private async deLaGestion(
    citas: EntrevistaEntity[],
    gestion: string,
  ): Promise<{ citas: EntrevistaEntity[]; postulantes: Map<number, PostulanteResumen> }> {
    const postulantes = await this.lecturas.obtenerPostulantes([...new Set(citas.map((c) => c.postulacionId))]);
    return {
      citas: citas.filter((c) => postulantes.get(c.postulacionId)?.gestion === gestion),
      postulantes,
    };
  }

  private async nombresEntrevistadores(
    citas: EntrevistaEntity[],
    catolideres: CatoliderActivo[],
  ): Promise<Map<number, string>> {
    const nombres = new Map(catolideres.map((c) => [c.userId, c.nombreCompleto]));
    const faltantes = [
      ...new Set(citas.map((c) => c.catoliderId).filter((v): v is number => v !== null && !nombres.has(v))),
    ];
    if (faltantes.length > 0) {
      (await this.lecturas.obtenerNombresUsuarios(faltantes)).forEach((nombre, id) => nombres.set(id, nombre));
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
    const titulo = tipo === 'CITA_AGENDADA' ? 'Entrevista agendada' : 'Entrevista reprogramada';
    const avisos: NotificacionCita[] = [
      {
        destinatarioId: postulante.userId,
        titulo,
        mensaje: `Tu entrevista presencial quedó para el ${cuando}.`,
        tipo,
        enlace: '/entrevistas',
        gestion: postulante.gestion,
      },
    ];
    if (cita.catoliderId !== null) {
      avisos.push({
        destinatarioId: cita.catoliderId,
        titulo,
        mensaje: `Entrevistarás a ${postulante.nombreCompleto} el ${cuando}.`,
        tipo,
        enlace: `/entrevistas?fecha=${fecha}`,
        gestion: postulante.gestion,
      });
    }
    return avisos;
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

  private puedeGestionar(usuario: UsuarioAutenticado, entrevista: EntrevistaEntity): boolean {
    return (
      usuario.rol === Role.ADMIN_PASTORAL ||
      (usuario.rol === Role.CATOLIDER && entrevista.catoliderId === usuario.id)
    );
  }

  private verificarGestion(usuario: UsuarioAutenticado, entrevista: EntrevistaEntity): void {
    if (!this.puedeGestionar(usuario, entrevista)) {
      throw new ForbiddenException(
        'Solo el Catolíder asignado o Administración Pastoral pueden gestionar esta entrevista',
      );
    }
  }

  private validarFranja(valor: string): Date {
    const fechaHora = new Date(valor);
    if (Number.isNaN(fechaHora.getTime())) {
      throw new BadRequestException('fechaHora no es una fecha válida');
    }
    if (!esInicioDeFranja(fechaHora, obtenerAgendaConfig())) {
      throw new BadRequestException('La fecha y hora elegidas no corresponden a una franja de entrevista');
    }
    if (fechaHora.getTime() <= Date.now()) {
      throw new BadRequestException('La franja elegida ya pasó; elige una fecha futura');
    }
    return fechaHora;
  }

  /** Serializa las reservas de una misma franja para evitar sobrecupos. */
  private async bloquearFranja(manager: EntityManager, fechaHora: Date): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock($1, $2)', [
      CLAVE_BLOQUEO_FRANJA,
      Math.floor(fechaHora.getTime() / 60000),
    ]);
  }

  private async ocupadosEnFranja(
    manager: EntityManager,
    fechaHora: Date,
    excluirEntrevistaId: number | null,
  ): Promise<{ ocupados: Set<number | null>; total: number }> {
    const excluir = excluirEntrevistaId !== null ? { id: Not(excluirEntrevistaId) } : {};
    const enFranja = await manager.find(EntrevistaEntity, {
      where: { fechaHoraProgramada: fechaHora, estado: In(ESTADOS_QUE_OCUPAN_FRANJA), ...excluir },
    });
    return {
      ocupados: new Set(enFranja.map((e) => e.catoliderId)),
      total: enFranja.length,
    };
  }

  /** Entrevistador elegido por el personal: debe estar activo en la gestión y libre en la franja. */
  private async validarCatoliderLibre(
    manager: EntityManager,
    fechaHora: Date,
    catoliderId: number,
    excluirEntrevistaId: number | null,
    gestion: string,
  ): Promise<number> {
    const catolideres = await this.lecturas.listarCatoliderActivos(gestion);
    if (!catolideres.some((c) => c.userId === catoliderId)) {
      throw new BadRequestException('El entrevistador elegido no está activo en la gestión');
    }
    const { ocupados, total } = await this.ocupadosEnFranja(manager, fechaHora, excluirEntrevistaId);
    if (total >= MAX_CITAS_POR_FRANJA) {
      throw new ConflictException(`La franja elegida alcanzó el máximo de ${MAX_CITAS_POR_FRANJA} citas.`);
    }
    if (ocupados.has(catoliderId)) {
      throw new ConflictException('El entrevistador elegido ya tiene una cita en esa franja');
    }
    return catoliderId;
  }

  /**
   * Asigna un entrevistador activo de la gestión libre en esa franja:
   * conserva el preferido si está libre; si no, el que tenga menos citas ese día.
   */
  private async elegirCatolider(
    manager: EntityManager,
    fechaHora: Date,
    preferidoId: number | null,
    excluirEntrevistaId: number | null,
    gestion: string,
  ): Promise<number> {
    const catolideres = await this.lecturas.listarCatoliderActivos(gestion);
    if (catolideres.length === 0) {
      throw new ConflictException('No hay Catolíderes activos para atender entrevistas en esta gestión');
    }
    const { ocupados, total } = await this.ocupadosEnFranja(manager, fechaHora, excluirEntrevistaId);
    if (total >= MAX_CITAS_POR_FRANJA) {
      throw new ConflictException(`La franja elegida alcanzó el máximo de ${MAX_CITAS_POR_FRANJA} citas. Elige otra.`);
    }
    const libres = catolideres.filter((c) => !ocupados.has(c.userId));
    if (libres.length === 0) {
      throw new ConflictException('La franja elegida ya no tiene cupo. Elige otra.');
    }
    if (preferidoId !== null && libres.some((c) => c.userId === preferidoId)) {
      return preferidoId;
    }

    const zona = obtenerAgendaConfig().zonaHoraria;
    const { desde, hasta } = rangoDelDia(fechaLocal(fechaHora, zona), zona);
    const excluir = excluirEntrevistaId !== null ? { id: Not(excluirEntrevistaId) } : {};
    const delDia = await manager.find(EntrevistaEntity, {
      where: {
        fechaHoraProgramada: Between(desde, new Date(hasta.getTime() - 1)),
        estado: In(ESTADOS_QUE_OCUPAN_FRANJA),
        ...excluir,
      },
    });
    const carga = new Map<number, number>();
    delDia.forEach((e) => {
      if (e.catoliderId !== null) carga.set(e.catoliderId, (carga.get(e.catoliderId) ?? 0) + 1);
    });
    libres.sort((a, b) => (carga.get(a.userId) ?? 0) - (carga.get(b.userId) ?? 0) || a.userId - b.userId);
    return libres[0].userId;
  }

  private async aVistas(
    citas: EntrevistaEntity[],
    usuario: UsuarioAutenticado,
    postulantesConocidos?: Map<number, PostulanteResumen>,
  ): Promise<CitaVista[]> {
    const [postulantes, nombres] = await Promise.all([
      postulantesConocidos ?? this.lecturas.obtenerPostulantes(citas.map((c) => c.postulacionId)),
      this.lecturas.obtenerNombresUsuarios(
        citas.map((c) => c.catoliderId).filter((v): v is number => v !== null),
      ),
    ]);
    const zona = obtenerAgendaConfig().zonaHoraria;
    return citas.flatMap((c) => {
      const postulante = postulantes.get(c.postulacionId);
      if (!postulante) return [];
      return [
        {
          id: c.id,
          fechaHora: c.fechaHoraProgramada.toISOString(),
          fecha: fechaLocal(c.fechaHoraProgramada, zona),
          hora: horaLocal(c.fechaHoraProgramada, zona),
          estado: c.estado,
          catoliderId: c.catoliderId,
          catoliderNombre: c.catoliderId !== null ? (nombres.get(c.catoliderId) ?? null) : null,
          postulante: aPostulanteCita(postulante),
          fichaRegistrada: c.dictamen !== null,
          puedeGestionar: this.puedeGestionar(usuario, c),
        },
      ];
    });
  }

  private async aVista(cita: EntrevistaEntity, usuario: UsuarioAutenticado): Promise<CitaVista> {
    const [vista] = await this.aVistas([cita], usuario);
    if (!vista) {
      throw new NotFoundException('No se encontró la postulación asociada a la entrevista');
    }
    return vista;
  }

  private async aDetalle(e: EntrevistaEntity, usuario: UsuarioAutenticado): Promise<DetalleEntrevista> {
    const proyecto =
      e.proyectoReceptorSugeridoId !== null
        ? await this.lecturas.obtenerProyectoReceptor(e.proyectoReceptorSugeridoId)
        : null;
    return {
      cita: await this.aVista(e, usuario),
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
        proyectoReceptorSugeridoNombre: proyecto?.nombreProyecto ?? null,
        dictamen: e.dictamen,
      },
    };
  }
}
