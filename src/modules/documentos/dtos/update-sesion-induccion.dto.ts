import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

export class UpdateSesionInduccionDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  titulo?: string;

  @IsOptional()
  @IsDateString({ strict: true })
  fechaHora?: string;

  @IsOptional()
  @IsIn(['PRESENCIAL', 'VIRTUAL'])
  modalidad?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  lugarEnlace?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(150)
  facilitador?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  proyectoId?: number | null;
}
