import { Injectable } from '@nestjs/common';
import { NotificacionesService } from '../../notificaciones/notificaciones.service';

export type TipoNotificacionCita =
  | 'CITA_AGENDADA'
  | 'CITA_REPROGRAMADA'
  | 'CITA_POR_REPROGRAMAR'
  | 'CITA_LIBERADA';

/** Datos de un aviso de cita. Coinciden con las columnas de la tabla `notificaciones_sistema`. */
export interface NotificacionCita {
  /** usuarios.id del destinatario (postulante o Catolíder). */
  destinatarioId: number;
  titulo: string;
  mensaje: string;
  tipo: TipoNotificacionCita;
  /** Ruta del frontend a la que lleva el aviso. */
  enlace: string;
  /** Código de gestión, p. ej. '2/2026'. */
  gestion: string;
}

/**
 * Adaptador M03 → M01: los avisos de citas (agendada, reprogramada, por
 * reprogramar, liberada) se guardan en `notificaciones_sistema` a través de
 * NotificacionesService, y el destinatario los ve en su campana.
 */
@Injectable()
export class NotificadorCitasService {
  constructor(private readonly notificaciones: NotificacionesService) {}

  async notificar(notificacion: NotificacionCita): Promise<void> {
    await this.notificaciones.crear({
      userId: notificacion.destinatarioId,
      titulo: notificacion.titulo,
      mensaje: notificacion.mensaje,
      tipo: notificacion.tipo,
      enlaceDestino: notificacion.enlace,
      semestre: notificacion.gestion,
    });
  }
}
