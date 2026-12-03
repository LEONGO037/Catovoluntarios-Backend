import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('semestres')
export class SemestreEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 20, unique: true })
  codigo: string;

  @Column({ type: 'varchar', length: 100 })
  nombre: string;

  @Column({ name: 'fecha_inicio', type: 'date' })
  fechaInicio: string;

  @Column({ name: 'fecha_fin', type: 'date' })
  fechaFin: string;

  @Column({ name: 'fecha_inicio_convocatoria', type: 'date', nullable: true })
  fechaInicioConvocatoria: string | null;

  @Column({ name: 'fecha_fin_convocatoria', type: 'date', nullable: true })
  fechaFinConvocatoria: string | null;

  @Column({ name: 'convocatoria_activa', type: 'boolean', default: false })
  convocatoriaActiva: boolean;

  @Column({ type: 'boolean', default: false })
  activo: boolean;

  @Column({ name: 'ubicacion_finalizada', type: 'boolean', default: false })
  ubicacionFinalizada: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
