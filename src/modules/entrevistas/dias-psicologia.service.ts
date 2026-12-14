import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, QueryFailedError, Repository } from 'typeorm';
import {
  CitarPostulanteDto,
  GuardarDiaPsicologiaDto,
} from './dtos/dias-psicologia.dto';
import { CitaPsicologiaEntity } from './entities/cita-psicologia.entity';
import { DiaPsicologiaEntity } from './entities/dia-psicologia.entity';
import { EntrevistaEntity } from './entities/entrevista.entity';
import { DictamenEntrevista } from './enums/entrevistas.enums';
import { aPostulanteCita } from './entrevistas.service';
import {
  LecturasM03Service,
  PostulanteResumen,
} from './lecturas/lecturas-m03.service';
import { DiaPsicologiaVista, DiasPsicologia } from './types/respuestas.types';
import { UsuarioAutenticado } from './types/usuario-autenticado';
import { esFechaValida } from './utils/franjas.util';
import { generarListaCitadosPdf } from './utils/lista-citados-pdf.util';

export const DIAS_PSICOLOGICOS_POR_GESTION = 2;

/** Postulante elegible (veredicto RECOMENDADO u OBSERVADO en ficha finalizada) con su entrevista. */
export interface PostulanteApto {
  entrevista: EntrevistaEntity;
  postulante: PostulanteResumen;
}

function esViolacionUnica(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

/** 'HH:mm:ss' de PostgreSQL → 'HH:mm'. */
export function horaCorta(hora: string): string {
  return hora.slice(0, 5);
}

/** P-09 — Agenda de los 2 días psicológicos de la gestión y citación de postulantes Aptos. */
@Injectable()
export class DiasPsicologiaService {
  constructor(
    @InjectRepository(DiaPsicologiaEntity)
    private readonly dias: Repository<DiaPsicologiaEntity>,
    @InjectRepository(CitaPsicologiaEntity)
    private readonly citas: Repository<CitaPsicologiaEntity>,
    @InjectRepository(EntrevistaEntity)
    private readonly entrevistas: Repository<EntrevistaEntity>,
    private readonly lecturas: LecturasM03Service,
  ) {}

  /**
   * Postulantes elegibles de la gestión: entrevista finalizada con veredicto
   * Apto (RECOMENDADO) u Observado (RECOMENDADO_CON_OBSERVACION).
   * Solo No Apto queda bloqueado para la etapa psicológica.
   */
  async postulantesAptos(gestion: string): Promise<PostulanteApto[]> {
    const finalizadas = await this.entrevistas.find({
      where: {
        dictamen: In([
          DictamenEntrevista.RECOMENDADO,
          DictamenEntrevista.RECOMENDADO_CON_OBSERVACION,
        ]),
        fichaFinalizadaEn: Not(IsNull()),
      },
      order: { fechaHoraProgramada: 'ASC', id: 'ASC' },
    });
    const postulantes = await this.lecturas.obtenerPostulantes(
      finalizadas.map((e) => e.postulacionId),
    );
    return finalizadas.flatMap((entrevista) => {
      const postulante = postulantes.get(entrevista.postulacionId);
      return postulante && postulante.gestion === gestion
        ? [{ entrevista, postulante }]
        : [];
    });
  }

  /** Lanza 400 si la postulación no tiene veredicto Apto u Observado en una ficha finalizada. */
  async verificarApto(postulacionId: number): Promise<PostulanteApto> {
    const entrevista = await this.entrevistas.findOne({
      where: { postulacionId },
    });
    const dictamenValido =
      entrevista?.dictamen === DictamenEntrevista.RECOMENDADO ||
      entrevista?.dictamen === DictamenEntrevista.RECOMENDADO_CON_OBSERVACION;
    if (!entrevista || !dictamenValido || entrevista.fichaFinalizadaEn === null) {
      throw new BadRequestException(
        'Solo los postulantes con entrevista finalizada y veredicto Apto u Observado pasan a la etapa psicológica',
      );
    }
    return {
      entrevista,
      postulante: await this.lecturas.obtenerPostulante(postulacionId),
    };
  }

  /** Cita psicológica por postulación (para el listado de informes). */
  async citasPorPostulacion(
    postulacionIds: number[],
  ): Promise<Map<number, { id: number; numero: number; fecha: string }>> {
    const mapa = new Map<
      number,
      { id: number; numero: number; fecha: string }
    >();
    if (postulacionIds.length === 0) return mapa;
    const citas = await this.citas.find({
      where: { postulacionId: In(postulacionIds) },
    });
    if (citas.length === 0) return mapa;
    const dias = await this.dias.find({
      where: { id: In([...new Set(citas.map((c) => c.diaPsicologiaId))]) },
    });
    const porId = new Map(dias.map((d) => [d.id, d]));
    citas.forEach((c) => {
      const dia = porId.get(c.diaPsicologiaId);
      if (dia)
        mapa.set(c.postulacionId, {
          id: dia.id,
          numero: dia.numero,
          fecha: dia.fecha,
        });
    });
    return mapa;
  }

  async listarDias(semestre?: string): Promise<DiasPsicologia> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const dias = await this.dias.find({
      where: { gestion },
      order: { numero: 'ASC' },
    });
    return { gestion, dias: await this.aVistas(dias) };
  }

  /** Crea o edita el día 1 o 2 de la gestión. Solo Administración Pastoral (lo controla el controlador). */
  async guardarDia(
    usuario: UsuarioAutenticado,
    numero: number,
    dto: GuardarDiaPsicologiaDto,
    semestre?: string,
  ): Promise<DiaPsicologiaVista> {
    if (
      !Number.isInteger(numero) ||
      numero < 1 ||
      numero > DIAS_PSICOLOGICOS_POR_GESTION
    ) {
      throw new BadRequestException(
        `Solo existen los días psicológicos 1 y ${DIAS_PSICOLOGICOS_POR_GESTION}`,
      );
    }
    if (!esFechaValida(dto.fecha)) {
      throw new BadRequestException('fecha no es una fecha válida');
    }
    if (dto.horaFin <= dto.horaInicio) {
      throw new BadRequestException(
        'La hora de fin debe ser posterior a la hora de inicio',
      );
    }
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const existente = await this.dias.findOne({ where: { gestion, numero } });
    const dia =
      existente ??
      this.dias.create({ gestion, numero, creadoPorId: usuario.id });
    dia.fecha = dto.fecha;
    dia.horaInicio = dto.horaInicio;
    dia.horaFin = dto.horaFin;
    try {
      const guardado = await this.dias.save(dia);
      const [vista] = await this.aVistas([guardado]);
      return vista;
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException(
          'El otro día psicológico de la gestión ya usa esa fecha',
        );
      }
      throw error;
    }
  }

  /** Cita a un postulante Apto en el día indicado; si ya estaba en el otro día, lo mueve. */
  async citar(
    usuario: UsuarioAutenticado,
    diaId: number,
    dto: CitarPostulanteDto,
  ): Promise<DiaPsicologiaVista> {
    const dia = await this.buscarDia(diaId);
    const { postulante } = await this.verificarApto(dto.postulacionId);
    if (postulante.gestion !== dia.gestion) {
      throw new BadRequestException(
        `La postulación no pertenece a la gestión ${dia.gestion}`,
      );
    }
    const existente = await this.citas.findOne({
      where: { postulacionId: dto.postulacionId },
    });
    const cita =
      existente ?? this.citas.create({ postulacionId: dto.postulacionId });
    cita.diaPsicologiaId = dia.id;
    cita.asignadoPorId = usuario.id;
    try {
      await this.citas.save(cita);
    } catch (error) {
      if (esViolacionUnica(error)) {
        throw new ConflictException(
          'El postulante ya fue citado; vuelve a cargar la lista',
        );
      }
      throw error;
    }
    const [vista] = await this.aVistas([dia]);
    return vista;
  }

  async quitarCita(postulacionId: number): Promise<void> {
    const cita = await this.citas.findOne({ where: { postulacionId } });
    if (!cita) {
      throw new NotFoundException(
        'El postulante no está citado a ningún día psicológico',
      );
    }
    await this.citas.remove(cita);
  }

  /** Lista de citados de un día en PDF. */
  async listaCitadosPdf(
    diaId: number,
  ): Promise<{ contenido: Buffer; nombre: string }> {
    const dia = await this.buscarDia(diaId);
    const [vista] = await this.aVistas([dia]);
    const contenido = await generarListaCitadosPdf({
      gestion: vista.gestion,
      numeroDia: vista.numero,
      fecha: vista.fecha,
      horaInicio: vista.horaInicio,
      horaFin: vista.horaFin,
      citados: vista.citados,
    });
    const gestionArchivo = vista.gestion.replace('/', '-');
    return {
      contenido,
      nombre: `citados-psicologia-${gestionArchivo}-dia${vista.numero}.pdf`,
    };
  }

  private async buscarDia(id: number): Promise<DiaPsicologiaEntity> {
    const dia = await this.dias.findOne({ where: { id } });
    if (!dia) {
      throw new NotFoundException(`Día psicológico ${id} no encontrado`);
    }
    return dia;
  }

  private async aVistas(
    dias: DiaPsicologiaEntity[],
  ): Promise<DiaPsicologiaVista[]> {
    if (dias.length === 0) return [];
    const citas = await this.citas.find({
      where: { diaPsicologiaId: In(dias.map((d) => d.id)) },
      order: { id: 'ASC' },
    });
    const ids = citas.map((c) => c.postulacionId);
    const [postulantes, contactos] = await Promise.all([
      this.lecturas.obtenerPostulantes(ids),
      this.lecturas.obtenerContactos(ids),
    ]);
    return dias.map((d) => ({
      id: d.id,
      numero: d.numero,
      gestion: d.gestion,
      fecha: d.fecha,
      horaInicio: horaCorta(d.horaInicio),
      horaFin: horaCorta(d.horaFin),
      citados: citas
        .filter((c) => c.diaPsicologiaId === d.id)
        .flatMap((c) => {
          const p = postulantes.get(c.postulacionId);
          return p
            ? [
                {
                  ...aPostulanteCita(p),
                  contacto: contactos.get(c.postulacionId) ?? null,
                },
              ]
            : [];
        })
        .sort((a, b) => a.nombreCompleto.localeCompare(b.nombreCompleto, 'es')),
    }));
  }
}
