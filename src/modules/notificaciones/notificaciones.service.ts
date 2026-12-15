import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { Role } from '../../common/enums/role.enum';
import {
  DocumentoVoluntarioEntity,
  EstadoDocumento,
  TipoDocumento,
} from '../documentos/entities/documento-voluntario.entity';
import type { MailService } from '../mail/mail.service';
import { UserEntity } from '../users/entities/user.entity';
import {
  AsignacionUbicacionEntity,
  EstadoAsignacion,
} from '../ubicacion/entities/asignacion-ubicacion.entity';
import { NotificacionEntity } from './notificacion.entity';

const tipoDocumento = {
  [TipoDocumento.POLIZA_ACCIDENTES_APC7083]:
    'Póliza de Seguro contra Accidentes',
  [TipoDocumento.COMPROMISO_VOLUNTARIADO]: 'Carta de compromiso',
  [TipoDocumento.CI_ANVERSO_REVERSO]: 'Fotocopia de CI',
  [TipoDocumento.CARTA_AUTORIZACION_PADRES_MENOR]: 'Autorización para menor',
  [TipoDocumento.CI_PADRE_TUTOR_MENOR]: 'CI de padre, madre o tutor',
  [TipoDocumento.OTRO_RESPALDO]: 'Otro respaldo',
};

@Injectable()
export class NotificacionesService {
  constructor(
    @InjectRepository(NotificacionEntity)
    private readonly notificaciones: Repository<NotificacionEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @Optional()
    @Inject('MAIL_SERVICE')
    private readonly mailService?: MailService,
  ) {}

  async documentosEnviados(
    manager: EntityManager,
    userId: number,
    semestre: string,
    documentos: DocumentoVoluntarioEntity[],
  ) {
    if (!documentos.length) return;

    const voluntario = await manager.findOneByOrFail(UserEntity, {
      id: userId,
    });
    const asignaciones = await manager.find(AsignacionUbicacionEntity, {
      where: {
        idUsuario: userId,
        semestre,
        activo: true,
        estado: EstadoAsignacion.ACTIVO,
      },
      relations: { proyecto: true },
    });
    const idsLideres = [
      ...new Set(
        asignaciones
          .flatMap(({ proyecto }) => [
            proyecto.catolider_titular_id,
            proyecto.catolider_aprendiz_id,
          ])
          .filter((id): id is number => typeof id === 'number'),
      ),
    ];
    const idsProyectos = [
      ...new Set(asignaciones.map(({ idProyecto }) => idProyecto)),
    ];
    const destinatarios = await manager.find(UserEntity, {
      select: { id: true, rol: true },
      where: [
        { rol: Role.ADMIN_PASTORAL, activo: true },
        { rol: Role.CATOLIDER, activo: true, id: In(idsLideres) },
        {
          rol: Role.CATOLIDER,
          activo: true,
          esCatoliderVigente: true,
          semestreLiderazgo: semestre,
          proyectoReceptorAsignadoId: In(idsProyectos),
        },
      ],
    });
    if (!destinatarios.length) return;

    const nombre = [
      voluntario.nombres,
      voluntario.primerApellido,
      voluntario.segundoApellido,
    ]
      .filter(Boolean)
      .join(' ');
    const nombresDocumentos = documentos
      .map((d) => this.nombreDocumento(d))
      .join(', ');
    await manager.insert(
      NotificacionEntity,
      destinatarios.map(({ id, rol }) => ({
        userId: id,
        semestre,
        titulo: 'Documentos pendientes de revisión',
        mensaje: `${nombre} envió ${nombresDocumentos} para revisión en la gestión ${semestre}.`,
        tipo: 'DOCUMENTOS_ENVIADOS',
        enlaceDestino:
          rol === Role.ADMIN_PASTORAL || rol === Role.CATOLIDER
            ? '/validacion-documental'
            : null,
      })),
    );
  }

  async documentoValidado(
    manager: EntityManager,
    documento: DocumentoVoluntarioEntity,
  ) {
    const destinatario = await manager.findOne(UserEntity, {
      select: { id: true, rol: true },
      where: { id: documento.userId },
    });
    if (!destinatario || destinatario.rol === Role.ADMIN_PASTORAL) {
      return;
    }
    const estado = documento.estado.toLowerCase();
    const detalle = documento.observacionesValidacion;
    await manager.insert(NotificacionEntity, {
      userId: documento.userId,
      semestre: documento.semestre,
      titulo: `Resultado de revisión: ${estado}`,
      mensaje: `Tu archivo ${this.nombreDocumento(documento)} recibió el estado ${estado}.${
        detalle && documento.estado !== EstadoDocumento.APROBADO
          ? ` Motivo: ${detalle}`
          : ''
      }`,
      tipo: `DOCUMENTO_${documento.estado}`,
      enlaceDestino: '/documentos',
    });
  }

  async alertaSemaforoRojo(
    datos: {
      voluntarioNombre: string;
      proyectoNombre: string;
      mes: string;
      anio: number;
      observaciones?: string;
      semestre?: string;
    },
    manager?: EntityManager,
  ) {
    const admins = await (
      manager?.getRepository(UserEntity) ?? this.users
    ).find({
      where: { rol: Role.ADMIN_PASTORAL, activo: true },
    });
    if (!admins.length) return;

    const detalle = datos.observaciones
      ? ` Motivo: "${datos.observaciones}".`
      : '';
    const sem = datos.semestre?.trim() || '';

    await (
      manager?.getRepository(NotificacionEntity) ?? this.notificaciones
    ).insert(
      admins.map((admin) => ({
        userId: admin.id,
        semestre: sem,
        titulo: 'Alerta de Desempeño: Semáforo Rojo / Abandono',
        mensaje: `El Catolíder evaluó a ${datos.voluntarioNombre} con semáforo Rojo o alerta de abandono en el proyecto "${datos.proyectoNombre}" (${datos.mes}/${datos.anio}).${detalle}`,
        tipo: 'SEMAFORO_ROJO',
        enlaceDestino: '/semaforos',
      })),
    );
  }

  async certificadoFundacionSubido(datos: {
    proyectoNombre: string;
    voluntarioNombre: string;
    semestre: string;
  }) {
    const admins = await this.users.find({
      where: { rol: Role.ADMIN_PASTORAL, activo: true },
    });
    if (!admins.length) return;

    await this.notificaciones.insert(
      admins.map((admin) => ({
        userId: admin.id,
        semestre: datos.semestre,
        titulo: 'Nuevo Certificado de Fundación Subido',
        mensaje: `La institución del proyecto "${datos.proyectoNombre}" subió el certificado oficial para ${datos.voluntarioNombre} en la gestión ${datos.semestre}.`,
        tipo: 'CERTIFICADO_FUNDACION',
        enlaceDestino: '/certificados',
      })),
    );
  }

  /**
   * Aviso genérico para cualquier módulo: escribe una fila en `notificaciones_sistema`.
   * El tipo es libre (varchar 50) y el enlace es la ruta del frontend a la que lleva el aviso.
   */
  async crear(datos: {
    userId: number;
    titulo: string;
    mensaje: string;
    tipo: string;
    enlaceDestino?: string | null;
    semestre?: string | null;
  }): Promise<void> {
    await this.notificaciones.insert({
      userId: datos.userId,
      titulo: datos.titulo.slice(0, 150),
      mensaje: datos.mensaje,
      tipo: datos.tipo.slice(0, 50),
      enlaceDestino: datos.enlaceDestino ?? null,
      semestre: datos.semestre ?? null,
    });
  }

  async premioOtorgado(datos: {
    voluntarioId: number;
    nombrePremio: string;
    categoria?: string;
    semestre: string;
  }) {
    const cat = datos.categoria ? ` en la categoría "${datos.categoria}"` : '';
    await this.notificaciones.insert({
      userId: datos.voluntarioId,
      semestre: datos.semestre,
      titulo: '¡Felicidades por tu distinción en Catovoluntarios!',
      mensaje: `Has sido galardonado con el reconocimiento "${datos.nombrePremio}"${cat} en la gestión ${datos.semestre}. ¡Gracias por tu compromiso y vocación de servicio!`,
      tipo: 'PREMIO_OTORGADO',
      enlaceDestino: '/podio',
    });
  }

  async solicitudCertificadoCreada(
    datos: {
      voluntarioNombre: string;
      rolSolicitante?: string;
      proyectoNombre?: string;
      semestre: string;
    },
    manager?: EntityManager,
  ) {
    const admins = await (
      manager?.getRepository(UserEntity) ?? this.users
    ).find({
      where: { rol: Role.ADMIN_PASTORAL, activo: true },
    });
    if (!admins.length) return;

    const proyectoTxt = datos.proyectoNombre
      ? ` del proyecto "${datos.proyectoNombre}"`
      : '';
    const rolTxt =
      datos.rolSolicitante === Role.CATOLIDER ? 'Catolíder' : 'Catovoluntario';

    await (
      manager?.getRepository(NotificacionEntity) ?? this.notificaciones
    ).insert(
      admins.map((admin) => ({
        userId: admin.id,
        semestre: datos.semestre,
        titulo: 'Nueva Solicitud de Certificado Oficial',
        mensaje: `${datos.voluntarioNombre} (${rolTxt}${proyectoTxt}) solicitó su certificado oficial de Pastoral para la gestión ${datos.semestre}.`,
        tipo: 'SOLICITUD_CERTIFICADO',
        enlaceDestino: '/certificados?tab=solicitudes',
      })),
    );
  }

  async certificadoOficialEmitido(
    datos: {
      usuarioId: number;
      proyectoNombre?: string;
      semestre: string;
    },
    manager?: EntityManager,
  ) {
    const proyectoTxt = datos.proyectoNombre
      ? ` del proyecto "${datos.proyectoNombre}"`
      : '';
    await (
      manager?.getRepository(NotificacionEntity) ?? this.notificaciones
    ).insert({
      userId: datos.usuarioId,
      semestre: datos.semestre,
      titulo: '¡Tu certificado oficial está listo!',
      mensaje: `Administración Pastoral emitió y subió tu certificado oficial firmado${proyectoTxt} (${datos.semestre}). Ya puedes descargarlo en Mis Certificados.`,
      tipo: 'CERTIFICADO_EMITIDO',
      enlaceDestino: '/mis-certificados',
    });
  }

  async informeProyectoEnviado(
    datos: {
      proyectoNombre: string;
      supervisorNombre?: string;
      continuaConvenio?: boolean;
      justificacionContinuidad?: string | null;
      semestre: string;
    },
    manager?: EntityManager,
  ) {
    const admins = await (
      manager?.getRepository(UserEntity) ?? this.users
    ).find({
      where: { rol: Role.ADMIN_PASTORAL, activo: true },
    });
    if (!admins.length) return;

    const supervisorTxt = datos.supervisorNombre
      ? ` (${datos.supervisorNombre})`
      : '';
    const motivoTxt = datos.justificacionContinuidad?.trim()
      ? ` Motivo: "${datos.justificacionContinuidad.trim()}".`
      : '';
    const continuidadTxt =
      datos.continuaConvenio === true
        ? ' Solicita continuar el próximo semestre.'
        : datos.continuaConvenio === false
          ? ` Indicó no continuar el próximo semestre.${motivoTxt}`
          : '';

    await (
      manager?.getRepository(NotificacionEntity) ?? this.notificaciones
    ).insert(
      admins.map((admin) => ({
        userId: admin.id,
        semestre: datos.semestre,
        titulo: 'Informe de Proyecto Receptor Recibido',
        mensaje: `El encargado del proyecto "${datos.proyectoNombre}"${supervisorTxt} envió su informe semestral (${datos.semestre}).${continuidadTxt}`,
        tipo: 'INFORME_PROYECTO',
        enlaceDestino: '/informes-proyectos',
      })),
    );
  }

  async altaCatovoluntarioAprobada(datos: {
    userId: number;
    email: string;
    nombres: string;
    semestre: string;
    passwordTemporal: string;
    observado?: boolean;
  }): Promise<{
    notificado: boolean;
    correoEnviado: boolean;
    yaEnviadas?: boolean;
  }> {
    const usuarioExistente = this.users.findOne
      ? await this.users.findOne({
          where: { id: datos.userId },
          select: { id: true, credencialesEnviadasEn: true },
        })
      : null;

    if (usuarioExistente?.credencialesEnviadasEn) {
      return { notificado: false, correoEnviado: false, yaEnviadas: true };
    }

    await this.users.update(datos.userId, { debeCambiarPassword: true });

    const correoEnviado = this.mailService
      ? await this.mailService.sendBienvenidaVoluntarioEmail({
          email: datos.email,
          nombres: datos.nombres,
          passwordTemporal: datos.passwordTemporal,
          observado: datos.observado,
        })
      : false;

    if (correoEnviado) {
      await this.users.update(datos.userId, {
        credencialesEnviadasEn: new Date(),
      });
    }

    await this.notificaciones.insert({
      userId: datos.userId,
      semestre: datos.semestre,
      titulo: '¡Bienvenido/a a Catovoluntarios UCB!',
      mensaje: `Tu cuenta de Catovoluntario fue habilitada para la gestión ${datos.semestre}. Revisa tu correo para ver tu contraseña temporal y cámbiala en tu primer ingreso.`,
      tipo: 'ALTA_CATOVOLUNTARIO',
      enlaceDestino: '/portal-voluntario',
    });

    return { notificado: true, correoEnviado };
  }

  listar(userId: number, semestre?: string) {
    return this.notificaciones.find({
      where: semestre
        ? [
            { userId, semestre },
            { userId, semestre: IsNull() },
          ]
        : { userId },
      order: { leida: 'ASC', id: 'DESC' },
      take: 100,
    });
  }

  async marcarLeida(userId: number, id: number) {
    const resultado = await this.notificaciones.update(
      { id, userId },
      { leida: true },
    );
    if (!resultado.affected)
      throw new NotFoundException('Notificación no encontrada');
    return { id, leida: true };
  }

  private nombreDocumento(documento: DocumentoVoluntarioEntity) {
    const tipo =
      tipoDocumento[documento.tipoDocumento] ?? documento.tipoDocumento;
    return documento.nombreArchivoOriginal
      ? `${tipo} (${documento.nombreArchivoOriginal})`
      : tipo;
  }
}
