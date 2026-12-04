import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  ValueTransformer,
} from 'typeorm';
import {
  DictamenPsicologico,
  PoblacionSugerida,
} from '../enums/entrevistas.enums';

/** Legado E-SRE: se conserva para no perder los datos ya registrados. */
export interface SubdimensionesEsre {
  socializacion: number;
  eficacia: number;
  proactividad: number;
  gestionPersonal: number;
}

/** PostgreSQL devuelve DECIMAL como string; lo exponemos como number. */
const decimalANumero: ValueTransformer = {
  to: (valor?: number | null) => valor,
  from: (valor?: string | null) =>
    valor === null || valor === undefined ? null : Number(valor),
};

/**
 * Tabla `evaluaciones_psicologicas` (P-09): informe psicológico (Word o PDF) y dictamen.
 * - psicologo_id: id del usuario (Administración Pastoral o Catolíder) que registra el dictamen.
 * - dictamen: APROBADO | OBSERVADO | NO_HABILITADO (en la interfaz: Rechazado).
 * - informe_pdf_url: referencia privada al archivo (el nombre de la columna se conserva).
 * - puntaje_global_esre, subdimensiones_esre y poblaciones_sugeridas: legado E-SRE.
 *   Ubicación todavía lee poblaciones_sugeridas, por eso la columna se mantiene.
 */
@Entity({ name: 'evaluaciones_psicologicas', synchronize: false })
export class EvaluacionPsicologicaEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int', name: 'postulacion_id', unique: true })
  postulacionId: number;

  @Column({ type: 'int', name: 'psicologo_id', nullable: true })
  registradoPorId: number | null;

  @Column({
    type: 'decimal',
    precision: 5,
    scale: 2,
    name: 'puntaje_global_esre',
    nullable: true,
    transformer: decimalANumero,
  })
  puntajeGlobalEsre: number | null;

  @Column({ type: 'jsonb', name: 'subdimensiones_esre', nullable: true })
  subdimensionesEsre: SubdimensionesEsre | null;

  @Column({
    type: 'enum',
    enum: DictamenPsicologico,
    enumName: 'dictamen_psicologico_enum',
  })
  dictamen: DictamenPsicologico;

  @Column({
    type: 'enum',
    enum: PoblacionSugerida,
    enumName: 'poblacion_sugerida_enum',
    array: true,
    name: 'poblaciones_sugeridas',
    default: () => "'{}'",
  })
  poblacionesSugeridas: PoblacionSugerida[];

  @Column({
    type: 'text',
    name: 'observaciones_confidenciales',
    nullable: true,
  })
  observacionesConfidenciales: string | null;

  @Column({ type: 'varchar', length: 1000, name: 'informe_pdf_url' })
  informePdfUrl: string;

  // ---- Migración 1795392000014 ----
  @Column({
    type: 'varchar',
    length: 255,
    name: 'informe_nombre_original',
    nullable: true,
  })
  informeNombreOriginal: string | null;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'informe_mime',
    nullable: true,
  })
  informeMime: string | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'dictaminado_en',
    nullable: true,
  })
  dictaminadoEn: Date | null;

  @Column({
    type: 'timestamp with time zone',
    name: 'alta_notificada_en',
    nullable: true,
  })
  altaNotificadaEn: Date | null;
}
