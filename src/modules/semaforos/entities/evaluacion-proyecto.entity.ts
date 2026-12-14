import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { ProyectoReceptorEntity } from '../../proyectos/entities/proyecto-receptor.entity';

@Entity('evaluaciones_proyectos_receptores')
export class EvaluacionProyectoEntity extends BaseEntity {
  @Column({ type: 'int', name: 'proyecto_id' })
  proyectoId: number;

  @ManyToOne(() => ProyectoReceptorEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'proyecto_id' })
  proyecto: ProyectoReceptorEntity;

  @Column({ type: 'varchar', length: 20 })
  semestre: string;

  @Column({ type: 'int', name: 'voluntarios_recibidos', default: 0 })
  voluntariosRecibidos: number;

  @Column({ type: 'int', name: 'voluntarios_culminados', default: 0 })
  voluntariosCulminados: number;

  @Column({ type: 'int', name: 'calificacion_grupo', nullable: true })
  calificacionGrupo: number | null; // 1 a 5

  @Column({ type: 'int', name: 'calificacion_catolider', nullable: true })
  calificacionCatolider: number | null; // 1 a 5

  @Column({
    type: 'boolean',
    name: 'solicita_continuidad_convenio',
    default: true,
  })
  solicitaContinuidadConvenio: boolean;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'SIN_ENVIAR',
  })
  estado: 'SIN_ENVIAR' | 'BORRADOR' | 'ENVIADO';

  @Column({
    type: 'int',
    name: 'cupos_solicitados_proximo_semestre',
    nullable: true,
  })
  cuposSolicitadosProximoSemestre: number | null;

  @Column({ type: 'text', name: 'justificacion_continuidad', nullable: true })
  justificacionContinuidad: string | null;

  @Column({
    type: 'text',
    name: 'bloque4_observaciones_sugerencias_libres',
    nullable: true,
  })
  bloque4ObservacionesSugerenciasLibres: string | null;

  @Column({ type: 'varchar', length: 150, name: 'nombre_responsable_llenado' })
  nombreResponsableLlenado: string;

  @Column({
    type: 'varchar',
    length: 100,
    name: 'cargo_responsable',
    nullable: true,
  })
  cargoResponsable: string | null;

  @Column({
    type: 'varchar',
    length: 1000,
    name: 'documento_respaldo_url',
    nullable: true,
  })
  documentoRespaldoUrl: string | null;

  @Column({
    type: 'date',
    name: 'fecha_evaluacion',
    default: () => 'CURRENT_DATE',
  })
  fechaEvaluacion: Date;
}
