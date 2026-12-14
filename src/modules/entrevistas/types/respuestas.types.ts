import {
  DictamenEntrevista,
  DictamenPsicologico,
  EstadoCitaEntrevista,
  PoblacionSugerida,
} from '../enums/entrevistas.enums';
import { HorarioDisponible } from '../entities/entrevista.entity';
import { CatoliderActivo } from '../lecturas/lecturas-m03.service';

// ---------- P-07 ----------
/** Entrevistador que ya tomó una cita en la franja (solo se informa al personal). */
export interface EntrevistadorOcupado {
  catoliderId: number;
  nombreCompleto: string;
  estado: EstadoCitaEntrevista;
}

export interface FranjaDisponible {
  inicio: string; // ISO 8601
  hora: string; // HH:mm local
  /** Citas que admite el bloque: min(entrevistadores activos de la gestión, 4). */
  capacidad: number;
  ocupadas: number;
  libres: number;
  pasada: boolean;
  disponible: boolean;
  /** Vacío para el Postulante (privacidad) y mientras nadie pulse "Entrevistar". */
  entrevistadoresOcupados: EntrevistadorOcupado[];
}

export interface DiaAgenda {
  fecha: string; // YYYY-MM-DD
  diaIso: number;
  franjas: FranjaDisponible[];
}

export interface DisponibilidadSemanal {
  gestion: string;
  /** Entrevistadores de la gestión. Vacío para el Postulante. */
  catolideres: CatoliderActivo[];
  semanaInicio: string;
  horaInicio: string;
  horaFin: string;
  duracionMinutos: number;
  zonaHoraria: string;
  dias: DiaAgenda[];
}

export interface PostulanteCita {
  postulacionId: number;
  codigoPostulacion: string;
  nombreCompleto: string;
  ci: string;
  carrera: string;
  edad: number;
  gestion: string;
}

/** Postulante que puede recibir turno en el modal de asignación (P-07). */
export interface PostulanteAsignable extends PostulanteCita {
  /** null: sin cita previa. NO_ASISTIO o REPROGRAMADA: se le da un turno nuevo sobre la misma fila. */
  estadoCitaPrevia:
    EstadoCitaEntrevista.NO_ASISTIO | EstadoCitaEntrevista.REPROGRAMADA | null;
  entrevistaId: number | null;
}

export interface CitaVista {
  id: number;
  fechaHora: string; // ISO 8601
  fecha: string; // YYYY-MM-DD local
  hora: string; // HH:mm local
  estado: EstadoCitaEntrevista;
  /** Entrevistador: null hasta que alguien pulsa "Entrevistar" (la interfaz muestra "Pendiente"). */
  catoliderId: number | null;
  catoliderNombre: string | null;
  postulante: PostulanteCita;
  /** La ficha tiene veredicto (dictamen) registrado. */
  fichaRegistrada: boolean;
  /** "Finalizar Entrevista" ya se pulsó: la ficha es de solo lectura. */
  fichaFinalizada: boolean;
  /** Veredicto de la entrevista: RECOMENDADO = Apto, RECOMENDADO_CON_OBSERVACION = Observado, NO_RECOMENDADO = No Apto. */
  dictamen: DictamenEntrevista | null;
  proyectoSugeridoId: number | null;
  proyectoSugeridoNombre: string | null;
  proyectosSugeridos: { id: number; nombre: string }[];
  /** Agendar, reprogramar y marcar estado: Administración Pastoral y cualquier Catolíder. */
  puedeGestionar: boolean;
  /** Botón "Entrevistar": la cita está libre o ya es del usuario, y la ficha no está finalizada. */
  puedeEntrevistar: boolean;
  /** Llenar la ficha: Administración Pastoral o el entrevistador asignado, mientras no esté finalizada. */
  puedeEditarFicha: boolean;
}

export interface CitasDelDia {
  fecha: string;
  gestion: string;
  catolideres: CatoliderActivo[];
  citas: CitaVista[];
}

export interface MiEntrevista {
  postulacion: {
    codigoPostulacion: string;
    estadoPostulacion: string;
    nombreCompleto: string;
  } | null;
  entrevista: CitaVista | null;
}

// ---------- P-08 ----------
export interface FichaEntrevista {
  observacionesMotivacion: string | null;
  manejoTransporte: string | null;
  tiempoSemanal: string | null;
  horariosDisponibles: HorarioDisponible[];
  observacionesCompromiso: string | null;
  observacionesTrabajoEquipo: string | null;
  aperturaReligiosaEscala: number | null;
  observacionesRecomendaciones: string | null;
  proyectoReceptorSugeridoId: number | null;
  proyectoReceptorSugeridoNombre: string | null;
  proyectosSugeridosIds: number[];
  proyectosSugeridos: { id: number; nombre: string }[];
  respuestasGuia: Record<string, string>;
  religion: string | null;
  dictamen: DictamenEntrevista | null;
  /** ISO 8601 o null (borrador). */
  finalizadaEn: string | null;
}

export interface DetalleEntrevista {
  cita: CitaVista;
  ficha: FichaEntrevista;
}

// ---------- P-09: días psicológicos ----------
export interface CitadoPsicologia extends PostulanteCita {
  contacto: string | null;
}

export interface DiaPsicologiaVista {
  id: number;
  numero: number;
  gestion: string;
  fecha: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  horaFin: string; // HH:mm
  citados: CitadoPsicologia[];
}

export interface DiasPsicologia {
  gestion: string;
  dias: DiaPsicologiaVista[];
}

// ---------- P-09: informes y dictamen ----------
export interface EvaluacionVista {
  id: number;
  postulacionId: number;
  /** APROBADO = Aprobado, OBSERVADO = Observado, NO_HABILITADO = Rechazado. */
  dictamen: DictamenPsicologico;
  informeNombre: string;
  informeMime: string;
  dictaminadoEn: string | null;
  registradoPorId: number | null;
  registradoPorNombre: string | null;
  /** El alta de Catovoluntario (clave temporal, notificación y correo) ya se envió. */
  altaNotificada: boolean;
}

/** Postulante con veredicto de entrevista Apto: entra a la etapa psicológica. */
export interface PostulantePsicologia extends PostulanteCita {
  entrevistaId: number;
  dictamenEntrevista: DictamenEntrevista | null;
  fechaEntrevista: string; // ISO 8601
  diaPsicologia: { id: number; numero: number; fecha: string } | null;
  evaluacion: EvaluacionVista | null;
}

/**
 * Resultado del alta tras guardar el dictamen:
 * - NO_APLICA: dictamen Rechazado.
 * - NOTIFICADA: se activó la cuenta y se envió la clave temporal ahora.
 * - YA_NOTIFICADA: el alta se había enviado antes; no se reenvía.
 * - PENDIENTE_NOTIFICACION: la cuenta quedó como VOLUNTARIO pero falló la clave o el aviso;
 *   volver a guardar el dictamen lo reintenta.
 */
export type EstadoAlta =
  'NO_APLICA' | 'NOTIFICADA' | 'YA_NOTIFICADA' | 'PENDIENTE_NOTIFICACION';

export interface ResultadoDictamen {
  evaluacion: EvaluacionVista;
  alta: EstadoAlta;
}

/** Consulta por población sugerida y/o dictamen (insumo para Ubicación). Forma conservada. */
export interface EvaluacionListado {
  id: number;
  postulante: PostulanteCita;
  puntajeGlobalEsre: number | null;
  dictamen: DictamenPsicologico;
  poblacionesSugeridas: PoblacionSugerida[];
}
