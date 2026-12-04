import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Tabla `dias_psicologia` (migración 1795392000014): los 2 días psicológicos de una gestión. */
@Entity({ name: 'dias_psicologia', synchronize: false })
export class DiaPsicologiaEntity {
  @PrimaryGeneratedColumn()
  id: number;

  /** Código de la gestión (semestres.codigo), p. ej. '2/2026'. */
  @Column({ type: 'varchar', length: 20 })
  gestion: string;

  /** 1 o 2. */
  @Column({ type: 'smallint' })
  numero: number;

  /** YYYY-MM-DD */
  @Column({ type: 'date' })
  fecha: string;

  /** HH:mm:ss tal como lo devuelve PostgreSQL. */
  @Column({ type: 'time', name: 'hora_inicio' })
  horaInicio: string;

  @Column({ type: 'time', name: 'hora_fin' })
  horaFin: string;

  @Column({ type: 'int', name: 'creado_por', nullable: true })
  creadoPorId: number | null;

  @CreateDateColumn({ type: 'timestamp with time zone', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp with time zone', name: 'updated_at' })
  updatedAt: Date;
}
