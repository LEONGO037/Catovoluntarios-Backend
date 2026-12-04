import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Tabla `citas_psicologia` (migración 1795392000014): postulante Apto citado a un día psicológico. */
@Entity({ name: 'citas_psicologia', synchronize: false })
export class CitaPsicologiaEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int', name: 'postulacion_id', unique: true })
  postulacionId: number;

  @Column({ type: 'int', name: 'dia_psicologia_id' })
  diaPsicologiaId: number;

  @Column({ type: 'int', name: 'asignado_por', nullable: true })
  asignadoPorId: number | null;

  @CreateDateColumn({ type: 'timestamp with time zone', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp with time zone', name: 'updated_at' })
  updatedAt: Date;
}
