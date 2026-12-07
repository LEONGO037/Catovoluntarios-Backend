import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { ProyectoReceptorEntity } from '../../proyectos/entities/proyecto-receptor.entity';
import { UserEntity } from '../../users/entities/user.entity';

@Entity('solicitudes_certificados')
@Index('uq_solicitud_certificado', ['usuarioId', 'semestre', 'proyectoId'], { unique: true })
export class SolicitudCertificadoEntity extends BaseEntity {
  @Column({ type: 'int', name: 'usuario_id' })
  usuarioId: number;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'usuario_id' })
  usuario: UserEntity;

  @Column({ type: 'varchar', length: 20 })
  semestre: string;

  @Column({ type: 'int', name: 'proyecto_id' })
  proyectoId: number;

  @ManyToOne(() => ProyectoReceptorEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proyecto_id' })
  proyecto: ProyectoReceptorEntity;

  @Column({ type: 'varchar', length: 12, default: 'SOLICITADO' })
  estado: 'SOLICITADO' | 'EMITIDO';

  @Column({ type: 'varchar', length: 1000, name: 'certificado_pdf_url', nullable: true })
  certificadoPdfUrl: string | null;

  @Column({ type: 'timestamptz', name: 'fecha_solicitud', default: () => 'CURRENT_TIMESTAMP' })
  fechaSolicitud: Date;

  @Column({ type: 'timestamptz', name: 'fecha_emision', nullable: true })
  fechaEmision: Date | null;
}
