import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import {
  HorarioAtencionProyecto,
  ModalidadAsistencia,
  ProyectoReceptorEntity,
} from './entities/proyecto-receptor.entity';
import { InstitucionEntity } from './entities/institucion.entity';
import {
  CreateProyectoReceptorDto,
  EncargadoExternoDto,
  normalizarDiaSemana,
  normalizarModalidadAsistencia,
} from './dto/create-proyecto-receptor.dto';
import { UpdateProyectoReceptorDto } from './dto/update-proyecto-receptor.dto';
import { FilterProyectoDto } from './dto/filter-proyecto.dto';
import { ReactivarProyectoDto } from './dto/reactivar-proyecto.dto';
import {
  AsignacionUbicacionEntity,
  EstadoAsignacion,
} from '../ubicacion/entities/asignacion-ubicacion.entity';
import { UserEntity } from '../users/entities/user.entity';
import { Role } from '../../common/enums/role.enum';
import type { MailService } from '../mail/mail.service';
import { generarPasswordTemporal } from '../entrevistas/utils/password-temporal.util';

export interface ProyectoConOcupacion {
  id: number;
  id_proyecto: number;
  id_institucion: number | null;
  institucion: InstitucionEntity | null;
  semestre: string;
  gestion: string;
  nombre_proyecto: string;
  direccion_exacta: string;
  macrodistrito_zona: string;
  nombre_supervisor_centro: string;
  telefono_contacto: string;
  correo: string;
  fecha_inicio_convenio: string;
  fecha_fin_convenio: string;
  poblacion_objetivo: string;
  actividades_semestre_actual: string;
  monto_pasaje_fijo: number;
  cupo_maximo_voluntarios: number;
  catolider_titular_id: number | null;
  catolider_aprendiz_id: number | null;
  horarios_disponibles: HorarioAtencionProyecto[];
  horariosDisponibles: HorarioAtencionProyecto[];
  modalidad_asistencia: ModalidadAsistencia;
  modalidadAsistencia: ModalidadAsistencia;
  activo: boolean;
  cupo_ocupado: number;
  total_asignados_activos: number;
  cupos_disponibles: number;
  porcentaje_ocupacion: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProyectoPublico {
  id: number;
  nombre: string;
  institucion: string | null;
  zona: string | null;
  poblacion: string | null;
  actividades: string | null;
  pasajePorDia: number;
  cuposDisponibles: number;
  convenioVigente: boolean;
}

export interface ProyectosPublicosResponse {
  semestre: string;
  proyectos: ProyectoPublico[];
}

@Injectable()
export class ProyectosService {
  private readonly logger = new Logger(ProyectosService.name);

  constructor(
    @InjectRepository(ProyectoReceptorEntity)
    private readonly proyectoRepository: Repository<ProyectoReceptorEntity>,
    @InjectRepository(InstitucionEntity)
    private readonly institucionRepository: Repository<InstitucionEntity>,
    @InjectRepository(AsignacionUbicacionEntity)
    private readonly asignacionRepository: Repository<AsignacionUbicacionEntity>,
    @Optional()
    private readonly dataSource?: DataSource,
    @Optional()
    @InjectRepository(UserEntity)
    private readonly userRepository?: Repository<UserEntity>,
    @Optional()
    @Inject('MAIL_SERVICE')
    private readonly mailService?: MailService,
  ) {}

  async obtenerGestionActiva(
    semestreParam?: string,
    gestionParam?: string,
  ): Promise<string> {
    const explicit = semestreParam?.trim() || gestionParam?.trim();
    if (explicit) {
      return explicit;
    }

    if (this.dataSource && typeof this.dataSource.query === 'function') {
      try {
        const rows: { nombre?: string }[] = await this.dataSource.query(
          'SELECT nombre FROM semestres WHERE activo = TRUE ORDER BY fecha_inicio DESC LIMIT 1',
        );
        const nombre = rows?.[0]?.nombre;
        if (nombre) {
          const match = nombre.match(/[12]\/\d{4}/);
          return match ? match[0] : nombre.trim();
        }
      } catch (error) {
        this.logger.error(
          'Error al consultar la gestión activa en la base de datos:',
          error instanceof Error ? error.stack : String(error),
        );
        throw error;
      }
      throw new BadRequestException(
        'No existe una gestión académica activa configurada en el sistema.',
      );
    }

    const now = new Date();
    return `${now.getMonth() < 6 ? 1 : 2}/${now.getFullYear()}`;
  }

  /**
   * Portal público: proyectos activos de la gestión activa, sin datos de contacto
   * del supervisor ni del encargado (solo lo que un postulante necesita para elegir).
   */
  async listarPublicos(): Promise<ProyectosPublicosResponse> {
    const semestre = await this.obtenerGestionActiva();
    const filas: Array<{
      id: number;
      nombre: string;
      institucion: string | null;
      zona: string | null;
      poblacion: string | null;
      actividades: string | null;
      pasaje: string | null;
      cupo_maximo: number;
      cupo_ocupado: number;
      convenio_vigente: boolean;
    }> = await this.proyectoRepository.manager.query(
      `SELECT p.id,
              p.nombre_proyecto AS nombre,
              i.nombre AS institucion,
              p.macrodistrito_zona AS zona,
              p.poblacion_objetivo AS poblacion,
              p.actividades_semestre_actual AS actividades,
              p.monto_pasaje_por_dia AS pasaje,
              p.cupo_maximo,
              p.cupo_ocupado,
              (p.fecha_fin_convenio IS NULL OR p.fecha_fin_convenio >= CURRENT_DATE) AS convenio_vigente
         FROM proyectos_receptores p
         LEFT JOIN instituciones i ON i.id = p.id_institucion
        WHERE p.activo AND p.semestre = $1
        ORDER BY p.nombre_proyecto`,
      [semestre],
    );
    return {
      semestre,
      proyectos: filas.map((f) => ({
        id: f.id,
        nombre: f.nombre,
        institucion: f.institucion,
        zona: f.zona,
        poblacion: f.poblacion,
        actividades: f.actividades,
        pasajePorDia: Number(f.pasaje ?? 0),
        cuposDisponibles: Math.max(
          0,
          (f.cupo_maximo ?? 0) - (f.cupo_ocupado ?? 0),
        ),
        convenioVigente: Boolean(f.convenio_vigente),
      })),
    };
  }

  private parseHorarios(raw: unknown): HorarioAtencionProyecto[] {
    if (!raw) return [];
    let arr: unknown[] = [];
    if (Array.isArray(raw)) {
      arr = raw;
    } else if (typeof raw === 'string') {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        return [];
      }
    }
    return arr.filter(
      (item): item is HorarioAtencionProyecto =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as HorarioAtencionProyecto).dia === 'string' &&
        typeof (item as HorarioAtencionProyecto).horaInicio === 'string' &&
        typeof (item as HorarioAtencionProyecto).horaFin === 'string',
    );
  }

  private normalizarYValidarHorarios(
    horarios?: HorarioAtencionProyecto[],
  ): HorarioAtencionProyecto[] {
    if (!horarios || horarios.length === 0) return [];
    return horarios.map((h) => {
      const diaNormalizado = String(normalizarDiaSemana(h.dia)).trim();
      const horaInicio = String(h.horaInicio || '').trim();
      const horaFin = String(h.horaFin || '').trim();
      if (!horaInicio || !horaFin || horaInicio >= horaFin) {
        throw new BadRequestException(
          `Rango horario inválido para ${diaNormalizado}: horaInicio (${horaInicio}) debe ser menor que horaFin (${horaFin})`,
        );
      }
      return {
        dia: diaNormalizado,
        horaInicio,
        horaFin,
      };
    });
  }

  private resolverModalidad(
    snake?: ModalidadAsistencia,
    camel?: ModalidadAsistencia,
    fallback: ModalidadAsistencia = ModalidadAsistencia.DIGITAL,
  ): ModalidadAsistencia {
    const raw = snake ?? camel;
    if (!raw) return fallback;
    const norm = normalizarModalidadAsistencia(raw);
    return norm === ModalidadAsistencia.MANUAL
      ? ModalidadAsistencia.MANUAL
      : ModalidadAsistencia.DIGITAL;
  }

  private mapProyectoConOcupacion(
    p: ProyectoReceptorEntity,
    activos: number,
  ): ProyectoConOcupacion {
    const cuposDisponibles = Math.max(0, p.cupo_maximo_voluntarios - activos);
    const porcentaje =
      p.cupo_maximo_voluntarios > 0
        ? Number(((activos / p.cupo_maximo_voluntarios) * 100).toFixed(2))
        : 0;
    const horarios = this.parseHorarios(p.horarios_disponibles);
    const modalidad = p.modalidad_asistencia || ModalidadAsistencia.DIGITAL;

    return {
      id: p.id,
      id_proyecto: p.id_proyecto,
      id_institucion: p.id_institucion ?? null,
      institucion: p.institucion ?? null,
      semestre: p.semestre || '',
      gestion: p.semestre || '',
      nombre_proyecto: p.nombre_proyecto,
      direccion_exacta: p.direccion_exacta,
      macrodistrito_zona: p.macrodistrito_zona ?? '',
      nombre_supervisor_centro: p.nombre_supervisor_centro ?? '',
      telefono_contacto: p.telefono_contacto ?? '',
      correo: p.correo || '',
      fecha_inicio_convenio: p.fecha_inicio_convenio || '',
      fecha_fin_convenio: p.fecha_fin_convenio || '',
      poblacion_objetivo: p.poblacion_objetivo ?? '',
      actividades_semestre_actual: p.actividades_semestre_actual ?? '',
      monto_pasaje_fijo: Number(p.monto_pasaje_fijo),
      cupo_maximo_voluntarios: p.cupo_maximo_voluntarios,
      catolider_titular_id: p.catolider_titular_id ?? null,
      catolider_aprendiz_id: p.catolider_aprendiz_id ?? null,
      horarios_disponibles: horarios,
      horariosDisponibles: horarios,
      modalidad_asistencia: modalidad,
      modalidadAsistencia: modalidad,
      activo: p.activo,
      cupo_ocupado: activos,
      total_asignados_activos: activos,
      cupos_disponibles: cuposDisponibles,
      porcentaje_ocupacion: porcentaje,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  }

  private async contarActivosProyecto(
    idProyecto: number,
    semestre: string,
  ): Promise<number> {
    return await this.asignacionRepository.count({
      where: {
        idProyecto,
        semestre,
        estado: EstadoAsignacion.ACTIVO,
        activo: true,
      },
    });
  }

  async create(
    createDto: CreateProyectoReceptorDto,
  ): Promise<ProyectoReceptorEntity> {
    const semestre = await this.obtenerGestionActiva(
      createDto.semestre,
      createDto.gestion,
    );

    let institucion: InstitucionEntity | null = null;
    if (createDto.id_institucion) {
      institucion = await this.institucionRepository.findOne({
        where: { id: createDto.id_institucion },
      });
      if (!institucion) {
        throw new NotFoundException(
          `Institución con id ${createDto.id_institucion} no encontrada`,
        );
      }
      if (!institucion.activo) {
        throw new BadRequestException(
          `La institución "${institucion.nombre}" se encuentra inactiva`,
        );
      }
    } else {
      const encontrada = await this.institucionRepository.findOne({
        where: { nombre: createDto.nombre_proyecto.trim() },
      });
      if (encontrada) {
        institucion = encontrada;
      } else {
        const nuevaInst = this.institucionRepository.create({
          nombre: createDto.nombre_proyecto.trim(),
          direccion_exacta: createDto.direccion_exacta || '',
          macrodistrito_zona: createDto.macrodistrito_zona?.trim() || null,
          nombre_supervisor_centro:
            createDto.nombre_supervisor_centro?.trim() || null,
          telefono_contacto: createDto.telefono_contacto?.trim() || null,
          correo: createDto.correo?.trim() || null,
          fecha_inicio_convenio: createDto.fecha_inicio_convenio || null,
          fecha_fin_convenio: createDto.fecha_fin_convenio || null,
          activo: true,
        });
        institucion = await this.institucionRepository.save(nuevaInst);
      }
    }

    const existeEnSemestre = await this.proyectoRepository.findOne({
      where: {
        id_institucion: institucion.id,
        nombre_proyecto: createDto.nombre_proyecto.trim(),
        semestre,
      },
    });
    if (existeEnSemestre) {
      throw new ConflictException(
        `Ya existe el Proyecto Receptor "${createDto.nombre_proyecto}" para la institución en la gestión ${semestre}`,
      );
    }

    const direccion =
      createDto.direccion_exacta ?? institucion.direccion_exacta;
    const zona = createDto.macrodistrito_zona ?? institucion.macrodistrito_zona;
    const supervisor =
      createDto.nombre_supervisor_centro ??
      institucion.nombre_supervisor_centro;
    const telefono =
      createDto.telefono_contacto ?? institucion.telefono_contacto;
    const correo = createDto.correo?.trim() ?? institucion.correo ?? null;
    const fechaInicio =
      createDto.fecha_inicio_convenio ??
      institucion.fecha_inicio_convenio ??
      undefined;
    const fechaFin =
      createDto.fecha_fin_convenio ??
      institucion.fecha_fin_convenio ??
      undefined;

    const horariosEntrada =
      createDto.horarios_disponibles ?? createDto.horariosDisponibles;
    const horariosDisponibles =
      horariosEntrada !== undefined
        ? this.normalizarYValidarHorarios(horariosEntrada)
        : [];
    const modalidadAsistencia = this.resolverModalidad(
      createDto.modalidad_asistencia,
      createDto.modalidadAsistencia,
      ModalidadAsistencia.DIGITAL,
    );

    const nuevoProyecto = this.proyectoRepository.create({
      id_institucion: institucion.id,
      institucion,
      semestre,
      nombre_proyecto: createDto.nombre_proyecto.trim(),
      direccion_exacta: direccion,
      macrodistrito_zona: zona,
      supervisor_nombre: supervisor,
      supervisor_telefono: telefono,
      correo,
      fecha_inicio_convenio: fechaInicio,
      fecha_fin_convenio: fechaFin,
      poblacion_objetivo: createDto.poblacion_objetivo,
      actividades_semestre_actual: createDto.actividades_semestre_actual,
      monto_pasaje_por_dia: Number(createDto.monto_pasaje_fijo),
      cupo_maximo: createDto.cupo_maximo_voluntarios,
      cupoOcupado: 0,
      catolider_titular_id: createDto.catolider_titular_id ?? null,
      catolider_aprendiz_id: createDto.catolider_aprendiz_id ?? null,
      horarios_disponibles: horariosDisponibles,
      modalidad_asistencia: modalidadAsistencia,
      activo: true,
    });

    const proyectoGuardado = await this.proyectoRepository.save(nuevoProyecto);

    const encargadoExterno =
      createDto.encargado_externo ?? createDto.encargadoExterno;
    if (
      modalidadAsistencia === ModalidadAsistencia.DIGITAL &&
      encargadoExterno &&
      this.userRepository
    ) {
      await this.registrarEncargadoExterno(
        proyectoGuardado,
        encargadoExterno,
        semestre,
      );
    }

    return proyectoGuardado;
  }

  private async registrarEncargadoExterno(
    proyecto: ProyectoReceptorEntity,
    datos: EncargadoExternoDto,
    semestre: string,
  ): Promise<void> {
    if (!this.userRepository) return;

    const emailNorm = datos.correo.trim().toLowerCase();
    const nombres = datos.nombres.trim();
    const primerApellido = datos.primerApellido.trim();
    const segundoApellido = datos.segundoApellido?.trim() || undefined;
    const cargo = datos.cargo.trim();
    const telefono = datos.telefono.trim();

    const existente = await this.userRepository.findOne({
      where: { email: emailNorm },
    });

    if (existente && existente.rol !== Role.ENCARGADO_RECEPTOR) {
      throw new ConflictException(
        `El correo ${emailNorm} ya está registrado con el rol ${existente.rol}. Usa otro correo para el encargado externo.`,
      );
    }

    if (existente) {
      existente.nombres = nombres;
      existente.primerApellido = primerApellido;
      existente.segundoApellido = segundoApellido;
      existente.cargo = cargo;
      existente.telefono = telefono;
      existente.proyectoReceptorAsignadoId = proyecto.id;
      existente.activo = true;

      if (!existente.credencialesEnviadasEn) {
        const passwordTemporal = generarPasswordTemporal();
        const salt = await bcrypt.genSalt(10);
        existente.passwordHash = await bcrypt.hash(passwordTemporal, salt);
        existente.debeCambiarPassword = true;
        await this.userRepository.save(existente);

        const enviado = this.mailService
          ? await this.mailService.sendBienvenidaEncargadoExternoEmail({
              email: emailNorm,
              nombres: `${nombres} ${primerApellido}`,
              cargo,
              proyectoNombre: proyecto.nombre_proyecto,
              passwordTemporal,
            })
          : false;

        if (enviado) {
          existente.credencialesEnviadasEn = new Date();
          await this.userRepository.save(existente);
        }
      } else {
        await this.userRepository.save(existente);
      }
      return;
    }

    const passwordTemporal = generarPasswordTemporal();
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(passwordTemporal, salt);
    const ciSintetico = `EXT-${Date.now().toString().slice(-8)}-${Math.floor(Math.random() * 90 + 10)}`;

    const nuevoEncargado = this.userRepository.create({
      tipoDocumento: 'CI',
      ci: ciSintetico,
      email: emailNorm,
      passwordHash,
      nombres,
      primerApellido,
      segundoApellido,
      cargo,
      telefono,
      rol: Role.ENCARGADO_RECEPTOR,
      semestreIngreso: semestre,
      activo: true,
      debeCambiarPassword: true,
      proyectoReceptorAsignadoId: proyecto.id,
    });

    const guardado = await this.userRepository.save(nuevoEncargado);

    const enviado = this.mailService
      ? await this.mailService.sendBienvenidaEncargadoExternoEmail({
          email: emailNorm,
          nombres: `${nombres} ${primerApellido}`,
          cargo,
          proyectoNombre: proyecto.nombre_proyecto,
          passwordTemporal,
        })
      : false;

    if (enviado) {
      guardado.credencialesEnviadasEn = new Date();
      await this.userRepository.save(guardado);
    } else {
      this.logger.warn(
        `No se pudo enviar el correo de credenciales al encargado externo ${emailNorm} del proyecto ${proyecto.nombre_proyecto}.`,
      );
    }
  }

  async findAll(filter: FilterProyectoDto): Promise<{
    data: ProyectoConOcupacion[];
    total: number;
    page: number;
    limit: number;
    semestre_activo: string;
  }> {
    const page = filter.page || 1;
    const limit = filter.limit || 10;
    const skip = (page - 1) * limit;
    const semestreFiltro = filter.todos_semestres
      ? undefined
      : await this.obtenerGestionActiva(filter.semestre, filter.gestion);

    const queryBuilder = this.proyectoRepository
      .createQueryBuilder('proyecto')
      .leftJoinAndSelect('proyecto.institucion', 'institucion')
      .where('1=1');

    if (semestreFiltro) {
      queryBuilder.andWhere('proyecto.semestre = :semestre', {
        semestre: semestreFiltro,
      });
    }

    if (filter.id_institucion) {
      queryBuilder.andWhere('proyecto.id_institucion = :idInstitucion', {
        idInstitucion: filter.id_institucion,
      });
    }

    if (filter.activo !== undefined) {
      queryBuilder.andWhere('proyecto.activo = :activo', {
        activo: filter.activo,
      });
    } else if (!filter.incluirInactivos && !filter.incluir_inactivos) {
      const soloActivos =
        filter.solo_activos !== undefined && filter.solo_activos !== null
          ? filter.solo_activos
          : true;
      queryBuilder.andWhere('proyecto.activo = :activo', {
        activo: soloActivos,
      });
    }

    if (filter.macrodistrito_zona) {
      queryBuilder.andWhere(
        'LOWER(proyecto.macrodistrito_zona) LIKE LOWER(:macrodistrito)',
        {
          macrodistrito: `%${filter.macrodistrito_zona}%`,
        },
      );
    }

    if (filter.buscar) {
      queryBuilder.andWhere(
        "(LOWER(proyecto.nombre_proyecto) LIKE LOWER(:buscar) OR LOWER(proyecto.supervisor_nombre) LIKE LOWER(:buscar) OR LOWER(COALESCE(institucion.nombre, '')) LIKE LOWER(:buscar))",
        { buscar: `%${filter.buscar}%` },
      );
    }

    queryBuilder.orderBy('proyecto.id', 'ASC');

    const [proyectos, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const gestionFallback =
      semestreFiltro || (await this.obtenerGestionActiva());
    const data: ProyectoConOcupacion[] = await Promise.all(
      proyectos.map(async (p) => {
        const activos = await this.contarActivosProyecto(
          p.id,
          p.semestre || gestionFallback,
        );
        return this.mapProyectoConOcupacion(p, activos);
      }),
    );

    return {
      data,
      total,
      page,
      limit,
      semestre_activo: gestionFallback,
    };
  }

  async findReutilizables(
    semestreDestino?: string,
    gestionDestino?: string,
  ): Promise<{
    semestre_destino: string;
    proyectos: ProyectoReceptorEntity[];
  }> {
    const semestreObjetivo = await this.obtenerGestionActiva(
      semestreDestino,
      gestionDestino,
    );

    const todos = await this.proyectoRepository
      .createQueryBuilder('proyecto')
      .leftJoinAndSelect('proyecto.institucion', 'institucion')
      .orderBy('proyecto.semestre', 'DESC')
      .addOrderBy('proyecto.nombre_proyecto', 'ASC')
      .getMany();

    const clavesActivasEnDestino = new Set(
      todos
        .filter((p) => p.semestre === semestreObjetivo && p.activo)
        .map(
          (p) =>
            `${p.id_institucion ?? 'none'}::${p.nombre_proyecto.toLowerCase()}`,
        ),
    );

    const reutilizables = todos.filter((p) => {
      const clave = `${p.id_institucion ?? 'none'}::${p.nombre_proyecto.toLowerCase()}`;
      if (p.semestre === semestreObjetivo) {
        return !p.activo;
      }
      return !clavesActivasEnDestino.has(clave);
    });

    return {
      semestre_destino: semestreObjetivo,
      proyectos: reutilizables,
    };
  }

  async findOne(id: number): Promise<ProyectoConOcupacion> {
    const p = await this.proyectoRepository.findOne({
      where: { id },
      relations: { institucion: true },
    });
    if (!p) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${id} no encontrado`,
      );
    }

    const activos = await this.contarActivosProyecto(
      p.id,
      p.semestre || (await this.obtenerGestionActiva()),
    );
    return this.mapProyectoConOcupacion(p, activos);
  }

  async update(
    id: number,
    updateDto: UpdateProyectoReceptorDto,
  ): Promise<ProyectoReceptorEntity> {
    const proyecto = await this.proyectoRepository.findOne({
      where: { id },
      relations: { institucion: true },
    });
    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${id} no encontrado`,
      );
    }

    const semestreObjetivo =
      updateDto.semestre?.trim() ||
      updateDto.gestion?.trim() ||
      proyecto.semestre ||
      (await this.obtenerGestionActiva());

    let idInstitucionObjetivo = proyecto.id_institucion;
    if (updateDto.id_institucion !== undefined) {
      const inst = await this.institucionRepository.findOne({
        where: { id: updateDto.id_institucion },
      });
      if (!inst) {
        throw new NotFoundException(
          `Institución con id ${updateDto.id_institucion} no encontrada`,
        );
      }
      idInstitucionObjetivo = inst.id;
      proyecto.institucion = inst;
    }

    const nombreObjetivo =
      updateDto.nombre_proyecto?.trim() || proyecto.nombre_proyecto;

    if (
      nombreObjetivo !== proyecto.nombre_proyecto ||
      semestreObjetivo !== proyecto.semestre ||
      idInstitucionObjetivo !== proyecto.id_institucion
    ) {
      const repetido = await this.proyectoRepository.findOne({
        where: {
          id_institucion: idInstitucionObjetivo ?? undefined,
          nombre_proyecto: nombreObjetivo,
          semestre: semestreObjetivo,
        },
      });
      if (repetido && repetido.id !== id) {
        throw new ConflictException(
          `Ya existe el Proyecto Receptor "${nombreObjetivo}" en la gestión ${semestreObjetivo}`,
        );
      }
    }

    if (updateDto.cupo_maximo_voluntarios !== undefined) {
      const asignadosActivos = await this.contarActivosProyecto(
        id,
        proyecto.semestre || semestreObjetivo,
      );

      if (updateDto.cupo_maximo_voluntarios < asignadosActivos) {
        throw new BadRequestException(
          `No se puede reducir el cupo a ${updateDto.cupo_maximo_voluntarios} porque actualmente existen ${asignadosActivos} voluntarios activos ubicados`,
        );
      }
    }

    const horariosUpdate =
      updateDto.horarios_disponibles ?? updateDto.horariosDisponibles;
    const horariosValidados =
      horariosUpdate !== undefined
        ? this.normalizarYValidarHorarios(horariosUpdate)
        : undefined;

    const {
      horariosDisponibles: _hd,
      horarios_disponibles: _hs,
      modalidadAsistencia: _ma,
      modalidad_asistencia: _ms,
      ...restUpdateDto
    } = updateDto;
    void _hd;
    void _hs;
    void _ma;
    void _ms;

    Object.assign(proyecto, restUpdateDto);
    proyecto.semestre = semestreObjetivo;
    proyecto.id_institucion = idInstitucionObjetivo;
    if (updateDto.nombre_proyecto) {
      proyecto.nombre_proyecto = nombreObjetivo;
    }
    if (updateDto.nombre_supervisor_centro) {
      proyecto.supervisor_nombre = updateDto.nombre_supervisor_centro;
    }
    if (updateDto.telefono_contacto) {
      proyecto.supervisor_telefono = updateDto.telefono_contacto;
    }
    if (updateDto.cupo_maximo_voluntarios !== undefined) {
      proyecto.cupo_maximo = updateDto.cupo_maximo_voluntarios;
    }
    if (updateDto.monto_pasaje_fijo !== undefined) {
      proyecto.monto_pasaje_por_dia = Number(updateDto.monto_pasaje_fijo);
    }
    if (updateDto.activo !== undefined) {
      proyecto.activo = updateDto.activo;
    }
    if (horariosValidados !== undefined) {
      proyecto.horarios_disponibles = horariosValidados;
    }
    if (
      updateDto.modalidad_asistencia !== undefined ||
      updateDto.modalidadAsistencia !== undefined
    ) {
      proyecto.modalidad_asistencia = this.resolverModalidad(
        updateDto.modalidad_asistencia,
        updateDto.modalidadAsistencia,
        proyecto.modalidad_asistencia || ModalidadAsistencia.DIGITAL,
      );
    }

    return await this.proyectoRepository.save(proyecto);
  }

  async reactivar(
    id: number,
    dto: ReactivarProyectoDto,
  ): Promise<ProyectoReceptorEntity> {
    const origen = await this.proyectoRepository.findOne({
      where: { id },
      relations: { institucion: true },
    });
    if (!origen) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${id} no encontrado`,
      );
    }

    const semestreDestino = await this.obtenerGestionActiva(
      dto.semestre,
      dto.gestion,
    );

    const horariosReactivarRaw =
      dto.horarios_disponibles ?? dto.horariosDisponibles;
    const horariosReactivar =
      horariosReactivarRaw !== undefined
        ? this.normalizarYValidarHorarios(horariosReactivarRaw)
        : undefined;
    const tieneModalidadDto =
      dto.modalidad_asistencia !== undefined ||
      dto.modalidadAsistencia !== undefined;

    if (origen.semestre === semestreDestino) {
      if (origen.institucion && !origen.institucion.activo) {
        origen.institucion.activo = true;
        await this.institucionRepository.save(origen.institucion);
      }

      origen.activo = true;
      if (dto.nombre_proyecto) {
        origen.nombre_proyecto = dto.nombre_proyecto.trim();
      }
      if (dto.poblacion_objetivo) {
        origen.poblacion_objetivo = dto.poblacion_objetivo;
      }
      if (dto.actividades_semestre_actual) {
        origen.actividades_semestre_actual = dto.actividades_semestre_actual;
      }
      if (dto.monto_pasaje_fijo !== undefined) {
        origen.monto_pasaje_por_dia = Number(dto.monto_pasaje_fijo);
      }
      if (dto.cupo_maximo_voluntarios !== undefined) {
        origen.cupo_maximo = dto.cupo_maximo_voluntarios;
      }
      if (dto.catolider_titular_id !== undefined) {
        origen.catolider_titular_id = dto.catolider_titular_id;
      }
      if (dto.catolider_aprendiz_id !== undefined) {
        origen.catolider_aprendiz_id = dto.catolider_aprendiz_id;
      }
      if (horariosReactivar !== undefined) {
        origen.horarios_disponibles = horariosReactivar;
      }
      if (tieneModalidadDto) {
        origen.modalidad_asistencia = this.resolverModalidad(
          dto.modalidad_asistencia,
          dto.modalidadAsistencia,
          origen.modalidad_asistencia || ModalidadAsistencia.DIGITAL,
        );
      }

      return await this.proyectoRepository.save(origen);
    }

    const nombreDestino = dto.nombre_proyecto?.trim() || origen.nombre_proyecto;
    const existenteDestino = await this.proyectoRepository.findOne({
      where: {
        id_institucion: origen.id_institucion ?? undefined,
        nombre_proyecto: nombreDestino,
        semestre: semestreDestino,
      },
    });
    if (existenteDestino) {
      if (!existenteDestino.activo) {
        existenteDestino.activo = true;
        if (dto.actividades_semestre_actual) {
          existenteDestino.actividades_semestre_actual =
            dto.actividades_semestre_actual;
        }
        if (dto.cupo_maximo_voluntarios !== undefined) {
          existenteDestino.cupo_maximo = dto.cupo_maximo_voluntarios;
        }
        if (dto.monto_pasaje_fijo !== undefined) {
          existenteDestino.monto_pasaje_por_dia = Number(dto.monto_pasaje_fijo);
        }
        if (horariosReactivar !== undefined) {
          existenteDestino.horarios_disponibles = horariosReactivar;
        }
        if (tieneModalidadDto) {
          existenteDestino.modalidad_asistencia = this.resolverModalidad(
            dto.modalidad_asistencia,
            dto.modalidadAsistencia,
            existenteDestino.modalidad_asistencia ||
              ModalidadAsistencia.DIGITAL,
          );
        }
        return await this.proyectoRepository.save(existenteDestino);
      }
      throw new ConflictException(
        `El Proyecto Receptor "${nombreDestino}" ya se encuentra activo en la gestión ${semestreDestino}`,
      );
    }

    const inst = origen.institucion;
    if (inst && !inst.activo) {
      inst.activo = true;
      await this.institucionRepository.save(inst);
    }

    const clon = this.proyectoRepository.create({
      id_institucion: origen.id_institucion,
      institucion: inst ?? null,
      semestre: semestreDestino,
      nombre_proyecto: nombreDestino,
      direccion_exacta: inst?.direccion_exacta ?? origen.direccion_exacta,
      macrodistrito_zona: inst?.macrodistrito_zona ?? origen.macrodistrito_zona,
      supervisor_nombre:
        inst?.nombre_supervisor_centro ?? origen.supervisor_nombre,
      supervisor_telefono:
        inst?.telefono_contacto ?? origen.supervisor_telefono,
      correo: inst?.correo ?? origen.correo,
      fecha_inicio_convenio:
        inst?.fecha_inicio_convenio ?? origen.fecha_inicio_convenio,
      fecha_fin_convenio: inst?.fecha_fin_convenio ?? origen.fecha_fin_convenio,
      poblacion_objetivo: dto.poblacion_objetivo ?? origen.poblacion_objetivo,
      actividades_semestre_actual:
        dto.actividades_semestre_actual ?? origen.actividades_semestre_actual,
      monto_pasaje_por_dia:
        dto.monto_pasaje_fijo !== undefined
          ? Number(dto.monto_pasaje_fijo)
          : Number(origen.monto_pasaje_fijo),
      cupo_maximo:
        dto.cupo_maximo_voluntarios ?? origen.cupo_maximo_voluntarios,
      cupoOcupado: 0,
      catolider_titular_id:
        dto.catolider_titular_id !== undefined
          ? dto.catolider_titular_id
          : null,
      catolider_aprendiz_id:
        dto.catolider_aprendiz_id !== undefined
          ? dto.catolider_aprendiz_id
          : null,
      horarios_disponibles:
        horariosReactivar ?? this.parseHorarios(origen.horarios_disponibles),
      modalidad_asistencia: tieneModalidadDto
        ? this.resolverModalidad(
            dto.modalidad_asistencia,
            dto.modalidadAsistencia,
            ModalidadAsistencia.DIGITAL,
          )
        : origen.modalidad_asistencia || ModalidadAsistencia.DIGITAL,
      activo: true,
    });

    return await this.proyectoRepository.save(clon);
  }

  async remove(id: number): Promise<{ message: string }> {
    const proyecto = await this.proyectoRepository.findOne({
      where: { id },
    });
    if (!proyecto) {
      throw new NotFoundException(
        `Proyecto Receptor con id ${id} no encontrado`,
      );
    }

    const asignadosActivos = await this.contarActivosProyecto(
      id,
      proyecto.semestre || (await this.obtenerGestionActiva()),
    );

    if (asignadosActivos > 0) {
      throw new BadRequestException(
        `No se puede eliminar el Proyecto Receptor porque cuenta con ${asignadosActivos} voluntarios activos asignados. Realice las reasignaciones o bajas antes de proceder`,
      );
    }

    proyecto.activo = false;
    await this.proyectoRepository.save(proyecto);

    return {
      message: `Proyecto Receptor "${proyecto.nombre_proyecto}" desactivado exitosamente`,
    };
  }
}
