import { IsDateString, IsOptional, IsString } from 'class-validator';

export class BajaAbandonoDto {
  @IsOptional()
  @IsString()
  motivo?: string;

  @IsOptional()
  @IsString()
  observaciones?: string;

  @IsOptional()
  @IsDateString()
  fecha_baja?: string;
}
