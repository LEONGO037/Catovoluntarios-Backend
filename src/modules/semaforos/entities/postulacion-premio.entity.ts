import { Entity, Column, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { UserEntity } from '../../users/entities/user.entity';
import { ProyectoReceptorEntity } from '../../proyectos/entities/proyecto-receptor.entity';

export type EstadoPostulacionPremio = 'POSTULADO' | 'OTORGADO' | 'NO_OTORGADO';

@Entity('postulaciones_premio')
@Unique(['idUsuario', 'semestre'])
export class PostulacionPremioEntity extends BaseEntity {
  @Column({ type: 'int', name: 'id_usuario' })
  idUsuario: number;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_usuario' })
  usuario: UserEntity;

  @Column({ type: 'int', name: 'proyecto_id' })
  proyectoId: number;

  @ManyToOne(() => ProyectoReceptorEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'proyecto_id' })
  proyecto: ProyectoReceptorEntity;

  @Column({ type: 'varchar', length: 20 })
  semestre: string;

  @Column({ type: 'int', name: 'postulado_por_id' })
  postuladoPorId: number;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postulado_por_id' })
  postuladoPor: UserEntity;

  @Column({ type: 'varchar', length: 20, default: 'POSTULADO' })
  estado: EstadoPostulacionPremio;

  @Column({ type: 'text', nullable: true })
  observacion?: string | null;
}
