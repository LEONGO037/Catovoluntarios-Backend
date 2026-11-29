import { Injectable } from '@nestjs/common';

export type TipoNotificacionCita = 'CITA_AGENDADA' | 'CITA_REPROGRAMADA' | 'CITA_POR_REPROGRAMAR' | 'CITA_LIBERADA';

/** Datos de un aviso de cita. Coinciden con las columnas de la tabla `notificaciones`. */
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
 * ⚠ ADAPTADOR PENDIENTE (M03 → M01).
 *
 * M03 avisa aquí cuando se agenda, reprograma o deja "por reprogramar" una cita.
 * TODO(M01 — Leonardo Delgado): conectar este método a NotificacionesService
 * (src/modules/notificaciones). Hoy ese servicio no tiene un método genérico ni
 * de citas, y M03 no puede modificarlo ni escribir en la tabla de otro módulo.
 * Mientras tanto no hace nada.
 */
@Injectable()
export class NotificadorCitasService {
  async notificar(notificacion: NotificacionCita): Promise<void> {
    void notificacion;
  }
}
