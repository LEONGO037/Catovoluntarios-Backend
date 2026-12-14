import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ParametroSistemaEntity } from './entities/parametro-sistema.entity';

/** Lectura y escritura de parámetros del sistema (tabla parametros_sistema). */
@Injectable()
export class ParametrosService {
  constructor(
    @InjectRepository(ParametroSistemaEntity)
    private readonly parametros: Repository<ParametroSistemaEntity>,
  ) {}

  /** Valor de la clave, o `porDefecto` si no está configurada. */
  async obtener(
    clave: string,
    porDefecto: string | null = null,
  ): Promise<string | null> {
    const fila = await this.parametros.findOne({ where: { clave } });
    return fila?.valor ?? porDefecto;
  }

  listar(): Promise<ParametroSistemaEntity[]> {
    return this.parametros.find({ order: { clave: 'ASC' } });
  }

  async guardar(
    clave: string,
    valor: string,
    usuarioId: number | null,
    descripcion?: string,
  ): Promise<ParametroSistemaEntity> {
    await this.parametros.upsert(
      {
        clave,
        valor,
        actualizadoPorId: usuarioId,
        ...(descripcion !== undefined ? { descripcion } : {}),
      },
      ['clave'],
    );
    return this.parametros.findOneOrFail({ where: { clave } });
  }
}
