import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsBoolean,
  IsOptional,
  Min,
  Max,
  Matches,
  MaxLength,
  IsUrl,
} from 'class-validator';
import { FORMATO_GESTION } from './filtro-gestion.dto';

export class CreateFeedbackProyectoDto {
  @IsInt()
  @Min(1)
  proyectoId: number;

  @IsString()
  @Matches(FORMATO_GESTION)
  semestre: string;

  @IsInt()
  @Min(0)
  voluntariosRecibidos: number;

  @IsInt()
  @Min(0)
  voluntariosCulminados: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  calificacionGrupo?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  calificacionCatolider?: number;

  @IsBoolean()
  solicitaContinuidadConvenio: boolean;

  @IsInt()
  @Min(1)
  cuposSolicitadosProximoSemestre: number;

  @IsString()
  @IsNotEmpty({
    message:
      'El Bloque 4 de observaciones, sugerencias y testimonio libre del centro es obligatorio',
  })
  bloque4ObservacionesSugerenciasLibres: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre del responsable de llenado es obligatorio' })
  @MaxLength(150)
  nombreResponsableLlenado: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  cargoResponsable?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  documentoRespaldoUrl?: string;
}
