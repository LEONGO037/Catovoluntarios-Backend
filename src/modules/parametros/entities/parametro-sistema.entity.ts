import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity';

/**
 * Configuración editable por Administración Pastoral (clave → valor), para valores
 * que hoy están fijos en el código: firmante del certificado, modelo de carta para
 * menores, enlace del grupo de WhatsApp, datos de contacto del portal, meta semanal.
 *
 * Claves previstas:
 *  - certificado.firmante_nombre / certificado.firmante_cargo
 *  - documentos.modelo_carta_menores_url
 *  - postulacion.whatsapp_grupo_url
 *  - portal.contacto_correo / portal.contacto_telefono / portal.contacto_direccion
 *  - asistencia.meta_semanal_horas
 *
 * El diseño no trae filas: el código debe tolerar una clave ausente.
 */
@Entity('parametros_sistema')
export class ParametroSistemaEntity {
  @PrimaryColumn({ type: 'varchar', length: 80 })
  clave: string;

  @Column({ type: 'text' })
  valor: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  descripcion: string | null;

  @Column({ type: 'int', name: 'actualizado_por_id', nullable: true })
  actualizadoPorId: number | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actualizado_por_id' })
  actualizadoPor?: UserEntity | null;

  @CreateDateColumn({ type: 'timestamp with time zone', name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp with time zone', name: 'updated_at' })
  updatedAt: Date;
}
