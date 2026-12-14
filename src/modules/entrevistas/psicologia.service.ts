import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { UsersService } from '../users/users.service';
import { InformesPsicologicosStorage } from './almacenamiento/informes-psicologicos.storage';
import { DiasPsicologiaService } from './dias-psicologia.service';
import {
  FiltroEvaluacionesDto,
  GuardarInformePsicologicoDto,
} from './dtos/informe-psicologico.dto';
import { EvaluacionPsicologicaEntity } from './entities/evaluacion-psicologica.entity';
import { DictamenPsicologico } from './enums/entrevistas.enums';
import { aPostulanteCita, coincideBusqueda } from './entrevistas.service';
import { LecturasM03Service } from './lecturas/lecturas-m03.service';
import {
  EstadoAlta,
  EvaluacionListado,
  EvaluacionVista,
  PostulantePsicologia,
  ResultadoDictamen,
} from './types/respuestas.types';
import { UsuarioAutenticado } from './types/usuario-autenticado';
import { generarPasswordTemporal } from './utils/password-temporal.util';

/** Archivo recibido por multer (solo los campos que se usan). */
export interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export const TAMANO_MAXIMO_INFORME = 10 * 1024 * 1024;

interface TipoInforme {
  mime: string;
  firma: Buffer;
}

/** Formatos aceptados: extensión → MIME y firma binaria del archivo. */
export const TIPOS_INFORME: Record<string, TipoInforme> = {
  pdf: { mime: 'application/pdf', firma: Buffer.from('%PDF-', 'latin1') },
  doc: {
    mime: 'application/msword',
    firma: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
  },
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    firma: Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  },
};

/** Algunos navegadores envían Word como binario genérico; se acepta si la firma coincide. */
const MIME_GENERICOS = ['application/octet-stream', ''];

/** Roles que reciben el alta de Catovoluntario (la cuenta del postulante). */
const ROLES_PREVIOS_AL_ALTA = ['POSTULANTE', 'INTERESADO'];

/** Dictámenes que aceptan al postulante como Catovoluntario (Observado = con alerta). */
export function aceptaComoVoluntario(dictamen: DictamenPsicologico): boolean {
  return (
    dictamen === DictamenPsicologico.APROBADO ||
    dictamen === DictamenPsicologico.OBSERVADO
  );
}

/** Valida extensión, MIME y firma del informe. Devuelve la extensión normalizada. */
export function validarInforme(archivo: ArchivoSubido): {
  extension: string;
  mime: string;
} {
  if (archivo.size > TAMANO_MAXIMO_INFORME) {
    throw new BadRequestException('El informe no puede superar los 10 MB');
  }
  const extension = (archivo.originalname.split('.').pop() ?? '').toLowerCase();
  const tipo = TIPOS_INFORME[extension];
  if (!tipo || archivo.originalname.indexOf('.') === -1) {
    throw new BadRequestException(
      'El informe debe ser un archivo Word (.doc, .docx) o PDF',
    );
  }
  const mimeValido =
    archivo.mimetype === tipo.mime || MIME_GENERICOS.includes(archivo.mimetype);
  const firmaValida = archivo.buffer
    .subarray(0, tipo.firma.length)
    .equals(tipo.firma);
  if (!mimeValido || !firmaValida) {
    throw new BadRequestException(`El archivo no es un .${extension} válido`);
  }
  return { extension, mime: tipo.mime };
}

function esViolacionUnica(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}

function nombreDeReferencia(referencia: string): string {
  const partes = referencia.split('/');
  return partes[partes.length - 1];
}

/**
 * P-09 — Informe psicológico (Word o PDF) y dictamen por postulante Apto.
 * Aprobado u Observado dan de alta al Catovoluntario (rol VOLUNTARIO, clave temporal,
 * notificación interna y correo). Rechazado (NO_HABILITADO) no otorga acceso.
 */
@Injectable()
export class PsicologiaService {
  private readonly logger = new Logger(PsicologiaService.name);

  constructor(
    @InjectRepository(EvaluacionPsicologicaEntity)
    private readonly evaluaciones: Repository<EvaluacionPsicologicaEntity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly lecturas: LecturasM03Service,
    private readonly almacenamiento: InformesPsicologicosStorage,
    private readonly diasPsicologia: DiasPsicologiaService,
    private readonly usersService: UsersService,
    private readonly notificacionesService: NotificacionesService,
  ) {}

  /** Postulantes Aptos de la gestión, con su día psicológico y su evaluación. */
  async listarPostulantes(
    semestre?: string,
    buscar?: string,
  ): Promise<PostulantePsicologia[]> {
    const gestion = (await this.lecturas.resolverGestion(semestre)).codigo;
    const aptos = (await this.diasPsicologia.postulantesAptos(gestion)).filter(
      (a) => coincideBusqueda(aPostulanteCita(a.postulante), buscar),
    );
    const ids = aptos.map((a) => a.postulante.postulacionId);
    const [citas, evaluaciones] = await Promise.all([
      this.diasPsicologia.citasPorPostulacion(ids),
      ids.length > 0
        ? this.evaluaciones.find({ where: { postulacionId: In(ids) } })
        : Promise.resolve([]),
    ]);
    const porPostulacion = new Map(
      evaluaciones.map((e) => [e.postulacionId, e]),
    );
    const registradores = await this.lecturas.obtenerNombresUsuarios([
      ...new Set(
        evaluaciones
          .map((e) => e.registradoPorId)
          .filter((v): v is number => v !== null),
      ),
    ]);

    return aptos.map(({ entrevista, postulante }) => {
      const evaluacion = porPostulacion.get(postulante.postulacionId);
      return {
        ...aPostulanteCita(postulante),
        entrevistaId: entrevista.id,
        dictamenEntrevista: entrevista.dictamen,
        fechaEntrevista: entrevista.fechaHoraProgramada.toISOString(),
        diaPsicologia: citas.get(postulante.postulacionId) ?? null,
        evaluacion: evaluacion ? this.aVista(evaluacion, registradores) : null,
      };
    });
  }

  /**
   * Sube o reemplaza el informe y guarda el dictamen. La primera vez el archivo es
   * obligatorio. La evaluación y el cambio de rol van en una transacción; la clave
   * temporal y los avisos se envían después del commit (sus servicios no aceptan un
   * EntityManager) y se reintentan al volver a guardar si fallan.
   */
  async guardarInforme(
    usuario: UsuarioAutenticado,
    postulacionId: number,
    dto: GuardarInformePsicologicoDto,
    archivo: ArchivoSubido | undefined,
  ): Promise<ResultadoDictamen> {
    const { postulante } =
      await this.diasPsicologia.verificarApto(postulacionId);
    const previa = await this.evaluaciones.findOne({
      where: { postulacionId },
    });
    if (!previa && !archivo) {
      throw new BadRequestException(
        'Adjunta el informe psicológico (Word o PDF) para registrar el dictamen',
      );
    }
    if (previa?.altaNotificadaEn && !aceptaComoVoluntario(dto.dictamen)) {
      throw new ConflictException(
        'El postulante ya fue dado de alta como Catovoluntario; su dictamen no puede pasar a Rechazado',
      );
    }
    const tipo = archivo ? validarInforme(archivo) : null;
    const referenciaNueva =
      archivo && tipo
        ? await this.almacenamiento.guardar(
            postulacionId,
            tipo.extension,
            archivo.buffer,
          )
        : null;
    const cuenta = await this.lecturas.obtenerCuentaPostulante(postulacionId);

    let guardada: EvaluacionPsicologicaEntity;
    // Objeto (no `let`) porque se asigna dentro del callback de la transacción.
    const reemplazo: { anterior: string | null } = { anterior: null };
    try {
      guardada = await this.dataSource.transaction(async (manager) => {
        const evaluacion =
          (await manager.findOne(EvaluacionPsicologicaEntity, {
            where: { postulacionId },
            lock: { mode: 'pessimistic_write' },
          })) ??
          manager.create(EvaluacionPsicologicaEntity, {
            postulacionId,
            poblacionesSugeridas: [],
          });
        if (
          evaluacion.altaNotificadaEn &&
          !aceptaComoVoluntario(dto.dictamen)
        ) {
          throw new ConflictException(
            'El postulante ya fue dado de alta como Catovoluntario; su dictamen no puede pasar a Rechazado',
          );
        }
        if (referenciaNueva && archivo && tipo) {
          reemplazo.anterior = evaluacion.informePdfUrl ?? null;
          evaluacion.informePdfUrl = referenciaNueva;
          evaluacion.informeNombreOriginal = archivo.originalname.slice(0, 255);
          evaluacion.informeMime = tipo.mime;
        }
        evaluacion.dictamen = dto.dictamen;
        evaluacion.registradoPorId = usuario.id;
        evaluacion.dictaminadoEn = new Date();
        const resultado = await manager.save(evaluacion);

        if (aceptaComoVoluntario(dto.dictamen)) {
          await manager.query(
            `UPDATE usuarios
                SET rol = 'VOLUNTARIO', activo = true, updated_at = now()
              WHERE id = $1 AND rol::text = ANY($2::text[])`,
            [cuenta.userId, ROLES_PREVIOS_AL_ALTA],
          );
        } else {
          await manager.query(
            `UPDATE usuarios
                SET activo = false, updated_at = now()
              WHERE id = $1 AND rol::text = ANY($2::text[])`,
            [cuenta.userId, ROLES_PREVIOS_AL_ALTA],
          );
        }
        return resultado;
      });
    } catch (error) {
      if (referenciaNueva) await this.almacenamiento.eliminar(referenciaNueva);
      if (esViolacionUnica(error)) {
        throw new ConflictException(
          'Este postulante ya tiene una evaluación; vuelve a cargar la lista',
        );
      }
      throw error;
    }
    if (reemplazo.anterior)
      await this.almacenamiento.eliminar(reemplazo.anterior);

    const alta = await this.darDeAlta(guardada, cuenta, postulante.gestion);
    const registradores = await this.lecturas.obtenerNombresUsuarios([
      usuario.id,
    ]);
    return { evaluacion: this.aVista(guardada, registradores), alta };
  }

  /** Lee el informe. Si era una referencia antigua en ./uploads, queda movido a privado. */
  async leerInforme(
    id: number,
  ): Promise<{ contenido: Buffer; nombre: string; mime: string }> {
    const evaluacion = await this.buscar(id);
    const { contenido, referencia } = await this.almacenamiento.leer(
      evaluacion.informePdfUrl,
    );
    if (referencia !== evaluacion.informePdfUrl) {
      await this.evaluaciones.update(evaluacion.id, {
        informePdfUrl: referencia,
      });
    }
    return {
      contenido,
      nombre:
        evaluacion.informeNombreOriginal ??
        nombreDeReferencia(evaluacion.informePdfUrl),
      mime: evaluacion.informeMime ?? 'application/pdf',
    };
  }

  /** Consulta por población sugerida y/o dictamen (insumo para Ubicación). Forma conservada. */
  async listarEvaluaciones(
    filtro: FiltroEvaluacionesDto,
  ): Promise<EvaluacionListado[]> {
    const consulta = this.evaluaciones
      .createQueryBuilder('ev')
      .orderBy('ev.id', 'ASC');
    if (filtro.poblacion) {
      consulta.andWhere(
        'CAST(:poblacion AS poblacion_sugerida_enum) = ANY(ev.poblaciones_sugeridas)',
        {
          poblacion: filtro.poblacion,
        },
      );
    }
    if (filtro.dictamen) {
      consulta.andWhere('ev.dictamen = :dictamen', {
        dictamen: filtro.dictamen,
      });
    }
    const filas = await consulta.getMany();
    const gestion = (await this.lecturas.resolverGestion(filtro.semestre))
      .codigo;
    const postulantes = await this.lecturas.obtenerPostulantes(
      filas.map((f) => f.postulacionId),
    );
    return filas.flatMap((f) => {
      const postulante = postulantes.get(f.postulacionId);
      if (!postulante || postulante.gestion !== gestion) return [];
      return [
        {
          id: f.id,
          postulante: aPostulanteCita(postulante),
          puntajeGlobalEsre: f.puntajeGlobalEsre,
          dictamen: f.dictamen,
          poblacionesSugeridas: f.poblacionesSugeridas,
        },
      ];
    });
  }

  // ---------- Auxiliares ----------

  /**
   * Alta del Catovoluntario (después del commit): clave temporal + notificación y
   * correo mediante NotificacionesService.altaCatovoluntarioAprobada. Idempotente por
   * alta_notificada_en: no se reenvía una vez confirmada.
   */
  private async darDeAlta(
    evaluacion: EvaluacionPsicologicaEntity,
    cuenta: {
      userId: number;
      email: string;
      nombres: string;
      rol: string;
      credencialesEnviadasEn?: Date | null;
    },
    gestion: string,
  ): Promise<EstadoAlta> {
    if (!aceptaComoVoluntario(evaluacion.dictamen)) return 'NO_APLICA';
    if (evaluacion.altaNotificadaEn) return 'YA_NOTIFICADA';
    if (cuenta.credencialesEnviadasEn) {
      evaluacion.altaNotificadaEn = cuenta.credencialesEnviadasEn;
      await this.evaluaciones.update(evaluacion.id, {
        altaNotificadaEn: evaluacion.altaNotificadaEn,
      });
      return 'YA_NOTIFICADA';
    }
    if (![...ROLES_PREVIOS_AL_ALTA, 'VOLUNTARIO'].includes(cuenta.rol)) {
      this.logger.warn(
        `La cuenta ${cuenta.userId} tiene rol ${cuenta.rol}; no se envía el alta de Catovoluntario`,
      );
      return 'NO_APLICA';
    }
    try {
      const passwordTemporal = generarPasswordTemporal();
      await this.usersService.setTemporalPassword(
        cuenta.userId,
        passwordTemporal,
      );
      const resultado = await this.notificacionesService.altaCatovoluntarioAprobada({
        userId: cuenta.userId,
        email: cuenta.email,
        nombres: cuenta.nombres,
        semestre: gestion,
        passwordTemporal,
        observado: evaluacion.dictamen === DictamenPsicologico.OBSERVADO,
      });
      if (resultado.yaEnviadas) {
        evaluacion.altaNotificadaEn = new Date();
        await this.evaluaciones.update(evaluacion.id, {
          altaNotificadaEn: evaluacion.altaNotificadaEn,
        });
        return 'YA_NOTIFICADA';
      }
      if (!resultado.correoEnviado) {
        this.logger.warn(
          `No se pudo enviar el correo de credenciales al usuario ${cuenta.userId} (${cuenta.email}); el alta queda pendiente de notificación`,
        );
        return 'PENDIENTE_NOTIFICACION';
      }
      evaluacion.altaNotificadaEn = new Date();
      await this.evaluaciones.update(evaluacion.id, {
        altaNotificadaEn: evaluacion.altaNotificadaEn,
      });
      return 'NOTIFICADA';
    } catch (error) {
      this.logger.error(
        `No se pudo completar el alta del usuario ${cuenta.userId}: ${(error as Error)?.message ?? error}`,
      );
      return 'PENDIENTE_NOTIFICACION';
    }
  }

  private async buscar(id: number): Promise<EvaluacionPsicologicaEntity> {
    const evaluacion = await this.evaluaciones.findOne({ where: { id } });
    if (!evaluacion) {
      throw new NotFoundException(`Evaluación ${id} no encontrada`);
    }
    return evaluacion;
  }

  private aVista(
    e: EvaluacionPsicologicaEntity,
    nombres: Map<number, string>,
  ): EvaluacionVista {
    return {
      id: e.id,
      postulacionId: e.postulacionId,
      dictamen: e.dictamen,
      informeNombre:
        e.informeNombreOriginal ?? nombreDeReferencia(e.informePdfUrl),
      informeMime: e.informeMime ?? 'application/pdf',
      dictaminadoEn: e.dictaminadoEn ? e.dictaminadoEn.toISOString() : null,
      registradoPorId: e.registradoPorId,
      registradoPorNombre:
        e.registradoPorId !== null
          ? (nombres.get(e.registradoPorId) ?? null)
          : null,
      altaNotificada:
        e.altaNotificadaEn !== null && e.altaNotificadaEn !== undefined,
    };
  }
}
