import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { GestionesService } from '../gestiones/gestiones.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { StorageService } from '../storage/storage.service';
import { AsignacionUbicacionEntity } from '../ubicacion/entities/asignacion-ubicacion.entity';
import { Role } from '../../common/enums/role.enum';
import { SolicitudCertificadoEntity } from './entities/solicitud-certificado.entity';
import { CertificadoFundacionEntity } from './entities/certificado-fundacion.entity';
import { SemaforosService } from './semaforos.service';

export interface UsuarioM07 {
  id: number;
  rol: Role;
}

@Injectable()
export class CertificadosOficialesService {
  constructor(
    @InjectRepository(SolicitudCertificadoEntity)
    private readonly solicitudes: Repository<SolicitudCertificadoEntity>,
    @InjectRepository(CertificadoFundacionEntity)
    private readonly certificadosCentro: Repository<CertificadoFundacionEntity>,
    private readonly gestiones: GestionesService,
    private readonly notificaciones: NotificacionesService,
    private readonly storage: StorageService,
    private readonly semaforos: SemaforosService,
  ) {}

  async misCertificados(usuarioId: number, semestre?: string) {
    const { activa } = await this.gestiones.obtenerOpciones();
    const where = semestre ? { semestre } : {};
    const [oficiales, centros, asignacionActiva] = await Promise.all([
      this.solicitudes.find({
        where: { usuarioId, ...where },
        relations: { proyecto: true },
        order: { fechaSolicitud: 'DESC' },
      }),
      this.certificadosCentro.find({
        where: { idUsuario: usuarioId, ...where },
        relations: { proyecto: true },
        order: { id: 'DESC' },
      }),
      activa
        ? this.buscarAsignacion(this.solicitudes.manager, usuarioId, activa)
        : Promise.resolve(null),
    ]);

    return {
      semestreActivo: activa,
      proyectoSolicitud: asignacionActiva?.proyecto.nombreProyecto ?? null,
      oficiales: oficiales.map((solicitud) => this.resumen(solicitud)),
      centros: centros.map((certificado) => ({
        id: certificado.id,
        semestre: certificado.semestre,
        proyectoNombre: certificado.proyecto.nombreProyecto,
        nombreArchivo: certificado.nombreArchivo,
        urlPdf: certificado.urlPdf,
      })),
    };
  }

  async solicitar(usuarioId: number, rol: Role, semestre?: string) {
    const { activa } = await this.gestiones.obtenerOpciones();
    if (!activa) {
      throw new BadRequestException('No existe una gestión activa configurada para solicitar certificado.');
    }
    if (semestre && semestre !== activa) {
      throw new BadRequestException('El certificado de Pastoral se solicita para la gestión activa.');
    }
    return this.solicitudes.manager.transaction(async (manager) => {
      const asignacion = await this.buscarAsignacion(manager, usuarioId, activa);
      if (!asignacion?.usuario) {
        throw new BadRequestException('No tienes un proyecto asignado en la gestión activa.');
      }
      const where = { usuarioId, semestre: activa, proyectoId: asignacion.idProyecto };
      const result = await manager.createQueryBuilder()
        .insert()
        .into(SolicitudCertificadoEntity)
        .values(where)
        .orIgnore()
        .returning('id')
        .execute();
      if (result.raw.length) {
        const usuario = asignacion.usuario;
        await this.notificaciones.solicitudCertificadoCreada({
          voluntarioNombre: [usuario.nombres, usuario.primerApellido, usuario.segundoApellido].filter(Boolean).join(' '),
          rolSolicitante: rol,
          proyectoNombre: asignacion.proyecto.nombreProyecto,
          semestre: activa,
        }, manager);
      }
      const solicitud = await manager.findOneByOrFail(SolicitudCertificadoEntity, where);
      solicitud.proyecto = asignacion.proyecto;
      return this.resumen(solicitud);
    });
  }

  async bandeja(semestre?: string) {
    const solicitudes = await this.solicitudes.find({
      where: semestre ? { semestre } : {},
      relations: { proyecto: true, usuario: true },
      order: { fechaSolicitud: 'DESC' },
    });
    return solicitudes.map((solicitud) => ({
      ...this.resumen(solicitud),
      nombreCompleto: [
        solicitud.usuario.nombres, solicitud.usuario.primerApellido, solicitud.usuario.segundoApellido,
      ].filter(Boolean).join(' '),
    }));
  }

  async subirFirmado(id: number, file?: Express.Multer.File) {
    this.semaforos.validarPdf(file);
    const solicitud = await this.solicitudes.findOne({
      where: { id },
      relations: { proyecto: true },
    });
    if (!solicitud) throw new NotFoundException('Solicitud de certificado no encontrada.');
    const upload = await this.storage.uploadFile(
      file, 'documentos/usuario_' + solicitud.usuarioId + '/certificados', true,
    );
    let anterior: string | null;
    try {
      anterior = await this.solicitudes.manager.transaction(async (manager) => {
        const actual = await manager.findOne(SolicitudCertificadoEntity, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!actual) throw new NotFoundException('Solicitud de certificado no encontrada.');
        await manager.update(SolicitudCertificadoEntity, id, {
          estado: 'EMITIDO', certificadoPdfUrl: upload.url, fechaEmision: new Date(),
        });
        await this.notificaciones.certificadoOficialEmitido(
          {
            usuarioId: actual.usuarioId,
            proyectoNombre: solicitud.proyecto?.nombreProyecto,
            semestre: actual.semestre,
          },
          manager,
        );
        return actual.certificadoPdfUrl;
      });
    } catch (error) {
      await this.storage.deleteFile(upload.url);
      throw error;
    }
    if (anterior) await this.storage.deleteFile(anterior);
    return { id, estado: 'EMITIDO' };
  }

  async descargar(id: number, user: UsuarioM07): Promise<Buffer> {
    const solicitud = await this.solicitudes.findOneBy({
      id,
      ...(user.rol === Role.ADMIN_PASTORAL ? {} : { usuarioId: user.id }),
      estado: 'EMITIDO',
    });
    if (!solicitud?.certificadoPdfUrl) throw new NotFoundException('Certificado firmado no disponible.');
    return this.storage.leerDocumento(solicitud.certificadoPdfUrl, solicitud.usuarioId);
  }

  private buscarAsignacion(manager: EntityManager, idUsuario: number, semestre: string) {
    return manager.findOne(AsignacionUbicacionEntity, {
      where: { idUsuario, semestre, activo: true },
      relations: { usuario: true, proyecto: true },
      order: { id: 'DESC' },
    });
  }

  private resumen(solicitud: SolicitudCertificadoEntity) {
    return {
      id: solicitud.id,
      usuarioId: solicitud.usuarioId,
      semestre: solicitud.semestre,
      proyectoId: solicitud.proyectoId,
      proyectoNombre: solicitud.proyecto.nombreProyecto,
      estado: solicitud.estado,
      fechaSolicitud: solicitud.fechaSolicitud,
      fechaEmision: solicitud.fechaEmision,
    };
  }
}
