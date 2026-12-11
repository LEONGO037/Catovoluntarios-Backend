import { IsInt, IsNotEmpty, IsString, IsOptional, Max, Min, Matches } from 'class-validator';

export class CreatePremioHistoricoDto {
  @IsInt()
  idUsuario: number;

  @IsString()
  @IsNotEmpty({ message: 'El semestre de premiación es obligatorio' })
  @Matches(/^[12]\/20\d{2}$/, { message: 'La gestión debe tener el formato 1/2027 o 2/2027' })
  semestre: string;

  @IsOptional()
  @IsInt()
  proyectoId?: number;

  @IsString()
  @IsNotEmpty({ message: 'El nombre del premio o reconocimiento es obligatorio' })
  nombrePremio: string;

  @IsOptional()
  @IsString()
  categoria?: string;

  @IsString()
  @IsNotEmpty({ message: 'La descripción del motivo del premio es obligatoria' })
  descripcion: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  puesto?: number;
}
