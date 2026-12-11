import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { SemestreEntity } from './entities/semestre.entity';
import { CreateGestionDto } from './dtos/create-gestion.dto';
import { UpdateGestionDto } from './dtos/update-gestion.dto';

export interface ConvocatoriaActualResponse {
  abierta: boolean;
  codigo: string | null;
  nombre: string | null;
  fechaInicioConvocatoria: string | null;
  fechaFinConvocatoria: string | null;
  mensaje: string;
}

const INTERVALO_CIERRE_AUTOMATICO_MS = 5 * 60 * 1000;

@Injectable()
export class GestionesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(GestionesService.name);
  private temporizadorCierre: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectRepository(SemestreEntity)
    private readonly semestreRepo: Repository<SemestreEntity>,
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    void this.cerrarConvocatoriasVencidas().catch((error) => {
      this.logger.error(
        `Error al verificar convocatorias vencidas al iniciar: ${(error as Error)?.message ?? error}`,
      );
    });
    this.temporizadorCierre = setInterval(() => {
      void this.cerrarConvocatoriasVencidas().catch((error) => {
        this.logger.error(
          `Error en cierre automático de convocatorias: ${(error as Error)?.message ?? error}`,
        );
      });
    }, INTERVALO_CIERRE_AUTOMATICO_MS);
    this.temporizadorCierre.unref?.();
  }

  onModuleDestroy(): void {
    if (this.temporizadorCierre) {
      clearInterval(this.temporizadorCierre);
      this.temporizadorCierre = null;
    }
  }

  /** Fecha actual (YYYY-MM-DD) en zona horaria de Bolivia (America/La_Paz). */
  private obtenerFechaHoyLocal(): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/La_Paz',
    }).format(new Date());
  }

  /**
   * Cierra automáticamente en BD cualquier convocatoria cuya fecha límite ya pasó.
   */
  async cerrarConvocatoriasVencidas(): Promise<number> {
    const hoy = this.obtenerFechaHoyLocal();
    const gestiones = await this.semestreRepo.find();
    const vencidas = gestiones.filter(
      (g) =>
        g.convocatoriaActiva &&
        Boolean(g.fechaFinConvocatoria) &&
        hoy > String(g.fechaFinConvocatoria).slice(0, 10),
    );

    if (!vencidas.length) return 0;

    for (const gestion of vencidas) {
      gestion.convocatoriaActiva = false;
      await this.semestreRepo.save(gestion);
      this.logger.log(
        `Convocatoria de Gestión ${gestion.codigo} cerrada automáticamente (fecha límite: ${String(gestion.fechaFinConvocatoria).slice(0, 10)}).`,
      );
    }

    return vencidas.length;
  }

  async listar(): Promise<SemestreEntity[]> {
    await this.cerrarConvocatoriasVencidas();
    return this.semestreRepo.find({
      order: { fechaInicio: 'DESC', id: 'DESC' },
    });
  }

  async obtenerOpciones(): Promise<{
    opciones: string[];
    activa: string;
    ubicacionFinalizada: boolean;
    ubicacionFinalizadaPorCodigo: Record<string, boolean>;
  }> {
    const gestiones = await this.listar();
    if (!gestiones.length) {
      return {
        opciones: ['2/2026'],
        activa: '2/2026',
        ubicacionFinalizada: false,
        ubicacionFinalizadaPorCodigo: { '2/2026': false },
      };
    }

    const opciones = gestiones.map((g) => g.codigo);
    const gestionActiva = gestiones.find((g) => g.activo) ?? gestiones[0];
    const ubicacionFinalizadaPorCodigo: Record<string, boolean> = {};
    for (const g of gestiones) {
      ubicacionFinalizadaPorCodigo[g.codigo] = Boolean(g.ubicacionFinalizada);
    }

    return {
      opciones,
      activa: gestionActiva.codigo,
      ubicacionFinalizada: Boolean(gestionActiva.ubicacionFinalizada),
      ubicacionFinalizadaPorCodigo,
    };
  }

  async obtenerActiva(): Promise<SemestreEntity | null> {
    const gestiones = await this.semestreRepo.find({
      order: { activo: 'DESC', fechaInicio: 'DESC', id: 'DESC' },
    });
    return gestiones.find((g) => g.activo) ?? gestiones[0] ?? null;
  }

  async estaUbicacionFinalizada(codigoSemestre?: string): Promise<boolean> {
    const gestion = codigoSemestre
      ? await this.semestreRepo.findOne({ where: { codigo: codigoSemestre } })
      : await this.obtenerActiva();
    return Boolean(gestion?.ubicacionFinalizada);
  }

  async obtenerConvocatoriaActual(): Promise<ConvocatoriaActualResponse> {
    await this.cerrarConvocatoriasVencidas();
    const hoy = this.obtenerFechaHoyLocal();

    const gestiones = await this.semestreRepo.find({
      order: { activo: 'DESC', fechaInicio: 'DESC' },
    });

    // Si existe una gestión marcada como activa, manda su estado de convocatoria
    // (así al cerrarla manualmente no salta a otra gestión inactiva).
    const gestionActiva = gestiones.find((g) => g.activo) ?? null;
    const candidata =
      gestionActiva ??
      gestiones.find((g) => g.convocatoriaActiva) ??
      gestiones[0] ??
      null;

    if (!candidata || !candidata.convocatoriaActiva) {
      return {
        abierta: false,
        codigo: candidata?.codigo ?? null,
        nombre: candidata?.nombre ?? null,
        fechaInicioConvocatoria: candidata?.fechaInicioConvocatoria ?? null,
        fechaFinConvocatoria: candidata?.fechaFinConvocatoria ?? null,
        mensaje:
          'Se cerraron las postulaciones por este periodo. Quédate atento a nuestras redes y canales oficiales para la próxima convocatoria, o acércate a hablar con Pastoral Universitaria UCB si deseas más información.',
      };
    }

    const inicio = candidata.fechaInicioConvocatoria;
    const fin = candidata.fechaFinConvocatoria;

    if (inicio && hoy < inicio) {
      return {
        abierta: false,
        codigo: candidata.codigo,
        nombre: candidata.nombre,
        fechaInicioConvocatoria: inicio,
        fechaFinConvocatoria: fin,
        mensaje: `Las postulaciones para la Gestión ${candidata.codigo} aún no están abiertas (inician el ${inicio}). Quédate atento para esa fecha o acércate a hablar con Pastoral Universitaria UCB.`,
      };
    }

    if (fin && hoy > fin) {
      return {
        abierta: false,
        codigo: candidata.codigo,
        nombre: candidata.nombre,
        fechaInicioConvocatoria: inicio,
        fechaFinConvocatoria: fin,
        mensaje: `Se cerraron las postulaciones para la Gestión ${candidata.codigo} (el plazo finalizó el ${fin}). Quédate atento para la próxima convocatoria o acércate a hablar con Pastoral Universitaria UCB.`,
      };
    }

    return {
      abierta: true,
      codigo: candidata.codigo,
      nombre: candidata.nombre,
      fechaInicioConvocatoria: inicio,
      fechaFinConvocatoria: fin,
      mensaje: `Convocatoria abierta para la Gestión ${candidata.codigo}.`,
    };
  }

  async crear(dto: CreateGestionDto): Promise<SemestreEntity> {
    this.validarRangosFechas(
      dto.fechaInicio,
      dto.fechaFin,
      dto.fechaInicioConvocatoria ?? null,
      dto.fechaFinConvocatoria ?? null,
    );

    const existente = await this.semestreRepo.findOne({
      where: { codigo: dto.codigo.trim() },
    });
    if (existente) {
      throw new ConflictException(`Ya existe una gestión registrada con el código ${dto.codigo}`);
    }

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(SemestreEntity);
      if (dto.activo) {
        await repo.update({}, { activo: false });
      }

      const nueva = repo.create({
        codigo: dto.codigo.trim(),
        nombre: dto.nombre.trim(),
        fechaInicio: dto.fechaInicio,
        fechaFin: dto.fechaFin,
        fechaInicioConvocatoria: dto.fechaInicioConvocatoria ?? null,
        fechaFinConvocatoria: dto.fechaFinConvocatoria ?? null,
        convocatoriaActiva: dto.convocatoriaActiva ?? false,
        activo: dto.activo ?? false,
      });

      return repo.save(nueva);
    });
  }

  async actualizar(id: number, dto: UpdateGestionDto): Promise<SemestreEntity> {
    const actual = await this.semestreRepo.findOne({ where: { id } });
    if (!actual) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }

    const fechaInicio = dto.fechaInicio ?? actual.fechaInicio;
    const fechaFin = dto.fechaFin ?? actual.fechaFin;
    const fechaInicioConv =
      dto.fechaInicioConvocatoria !== undefined
        ? dto.fechaInicioConvocatoria
        : actual.fechaInicioConvocatoria;
    const fechaFinConv =
      dto.fechaFinConvocatoria !== undefined
        ? dto.fechaFinConvocatoria
        : actual.fechaFinConvocatoria;

    this.validarRangosFechas(fechaInicio, fechaFin, fechaInicioConv, fechaFinConv);

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(SemestreEntity);
      if (dto.activo) {
        await repo.update({}, { activo: false });
      }

      Object.assign(actual, {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre.trim() } : {}),
        fechaInicio,
        fechaFin,
        fechaInicioConvocatoria: fechaInicioConv,
        fechaFinConvocatoria: fechaFinConv,
        ...(dto.convocatoriaActiva !== undefined
          ? { convocatoriaActiva: dto.convocatoriaActiva }
          : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
        ...(dto.ubicacionFinalizada !== undefined
          ? { ubicacionFinalizada: dto.ubicacionFinalizada }
          : {}),
      });

      return repo.save(actual);
    });
  }

  async activar(id: number): Promise<SemestreEntity> {
    const gestion = await this.semestreRepo.findOne({ where: { id } });
    if (!gestion) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }

    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(SemestreEntity);
      await repo.update({}, { activo: false });
      gestion.activo = true;
      return repo.save(gestion);
    });
  }

  async finalizarUbicacion(id: number): Promise<SemestreEntity> {
    const gestion = await this.semestreRepo.findOne({ where: { id } });
    if (!gestion) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }
    gestion.ubicacionFinalizada = true;
    return this.semestreRepo.save(gestion);
  }

  async reabrirUbicacion(id: number): Promise<SemestreEntity> {
    const gestion = await this.semestreRepo.findOne({ where: { id } });
    if (!gestion) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }
    gestion.ubicacionFinalizada = false;
    return this.semestreRepo.save(gestion);
  }

  async cerrarConvocatoria(id: number): Promise<SemestreEntity> {
    const gestion = await this.semestreRepo.findOne({ where: { id } });
    if (!gestion) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }
    gestion.convocatoriaActiva = false;
    return this.semestreRepo.save(gestion);
  }

  async reabrirConvocatoria(id: number): Promise<SemestreEntity> {
    const gestion = await this.semestreRepo.findOne({ where: { id } });
    if (!gestion) {
      throw new NotFoundException(`No se encontró la gestión con id ${id}`);
    }
    const hoy = this.obtenerFechaHoyLocal();
    gestion.convocatoriaActiva = true;
    // Si la fecha de cierre ya pasó o la de inicio aún no llegó, las ajustamos para que quede abierta de inmediato.
    if (gestion.fechaInicioConvocatoria && hoy < gestion.fechaInicioConvocatoria) {
      gestion.fechaInicioConvocatoria = hoy;
    }
    if (gestion.fechaFinConvocatoria && hoy > gestion.fechaFinConvocatoria) {
      gestion.fechaFinConvocatoria = null;
    }
    return this.semestreRepo.save(gestion);
  }

  private validarRangosFechas(
    fechaInicio: string,
    fechaFin: string,
    fechaInicioConv: string | null,
    fechaFinConv: string | null,
  ): void {
    if (fechaInicio > fechaFin) {
      throw new BadRequestException(
        'La fecha de inicio académica no puede ser posterior a la fecha de fin.',
      );
    }

    if (fechaInicioConv && fechaFinConv && fechaInicioConv > fechaFinConv) {
      throw new BadRequestException(
        'La fecha de inicio de convocatoria no puede ser posterior a la fecha de cierre.',
      );
    }
  }
}
