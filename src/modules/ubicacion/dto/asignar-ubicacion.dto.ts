import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsEnum,
  IsOptional,
} from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { CondicionVoluntario } from '../entities/asignacion-ubicacion.entity';

export class AsignarUbicacionDto {
  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  id_usuario: number;

  @Type(() => Number)
  @IsInt()
  @IsNotEmpty()
  id_proyecto: number;

  @IsOptional()
  @IsString()
  semestre?: string;

  @IsOptional()
  @IsString()
  gestion?: string;

  @Transform(({ value }: { value: unknown }) => {
    if (typeof value === 'string') {
      const v = value.toUpperCase();
      if (v.includes('ANTIGUO')) return CondicionVoluntario.ANTIGUO;
      if (v.includes('NUEVO')) return CondicionVoluntario.NUEVO;
    }
    return value;
  })
  @IsEnum(CondicionVoluntario)
  condicion: CondicionVoluntario;

  @IsString()
  @IsNotEmpty()
  horario_comprometido: string;

  // RF-07: póliza e inducción NO se reciben del cliente; el servicio las lee de la BD
  // (documento APC-7083 aprobado y asistencia a la inducción). Enviarlas da 400.

  @IsOptional()
  @IsString()
  motivo?: string;
}
