import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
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

@Injectable()
export class GestionesService {
  constructor(
    @InjectRepository(SemestreEntity)
    private readonly semestreRepo: Repository<SemestreEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async listar(): Promise<SemestreEntity[]> {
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
    const hoy = new Date().toISOString().slice(0, 10);

    // Prioriza la gestión marcada como activa, o busca cualquier gestión con convocatoria_activa = true
    const gestiones = await this.semestreRepo.find({
      order: { activo: 'DESC', fechaInicio: 'DESC' },
    });

    const candidata =
      gestiones.find((g) => g.activo && g.convocatoriaActiva) ??
      gestiones.find((g) => g.convocatoriaActiva);

    if (!candidata) {
      const gestionActiva = gestiones.find((g) => g.activo) ?? gestiones[0] ?? null;
      return {
        abierta: false,
        codigo: gestionActiva?.codigo ?? null,
        nombre: gestionActiva?.nombre ?? null,
        fechaInicioConvocatoria: gestionActiva?.fechaInicioConvocatoria ?? null,
        fechaFinConvocatoria: gestionActiva?.fechaFinConvocatoria ?? null,
        mensaje:
          'Actualmente no existe una convocatoria abierta para postulación. Te invitamos a estar atento a los comunicados oficiales de Pastoral Universitaria UCB.',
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
        mensaje: `La convocatoria para la Gestión ${candidata.codigo} iniciará el ${inicio}.`,
      };
    }

    if (fin && hoy > fin) {
      return {
        abierta: false,
        codigo: candidata.codigo,
        nombre: candidata.nombre,
        fechaInicioConvocatoria: inicio,
        fechaFinConvocatoria: fin,
        mensaje: `El periodo de postulación para la Gestión ${candidata.codigo} cerró el ${fin}.`,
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
