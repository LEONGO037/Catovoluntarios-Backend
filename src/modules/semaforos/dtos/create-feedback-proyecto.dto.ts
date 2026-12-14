import {
  IsInt,
  IsNotEmpty,
  IsString,
  IsBoolean,
  IsIn,
  IsOptional,
  Min,
  Max,
  Matches,
  MaxLength,
  IsUrl,
  ValidateIf,
} from 'class-validator';
import { FORMATO_GESTION } from './filtro-gestion.dto';

export class CreateFeedbackProyectoDto {
  @IsInt()
  @Min(1)
  proyectoId: number;

  @IsString()
  @Matches(FORMATO_GESTION)
  semestre: string;

  @IsOptional()
  @IsIn(['BORRADOR', 'ENVIADO'])
  estado?: 'BORRADOR' | 'ENVIADO';

  @ValidateIf((o: CreateFeedbackProyectoDto) => o.estado !== 'BORRADOR')
  @IsInt()
  @Min(0)
  voluntariosRecibidos?: number;

  @ValidateIf((o: CreateFeedbackProyectoDto) => o.estado !== 'BORRADOR')
  @IsInt()
  @Min(0)
  voluntariosCulminados?: number;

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

  @ValidateIf((o: CreateFeedbackProyectoDto) => o.estado !== 'BORRADOR')
  @IsBoolean()
  solicitaContinuidadConvenio?: boolean;

  @ValidateIf(
    (o: CreateFeedbackProyectoDto) =>
      o.estado !== 'BORRADOR' && o.solicitaContinuidadConvenio === true,
  )
  @IsInt()
  @Min(1)
  cuposSolicitadosProximoSemestre?: number | null;

  @ValidateIf((o: CreateFeedbackProyectoDto) => o.estado !== 'BORRADOR')
  @IsString()
  @IsNotEmpty({
    message:
      'La justificación sobre la continuidad del voluntariado es obligatoria',
  })
  justificacionContinuidad?: string;

  @ValidateIf((o: CreateFeedbackProyectoDto) => o.estado !== 'BORRADOR')
  @IsString()
  @IsNotEmpty({
    message:
      'El Bloque 4 de observaciones, sugerencias y testimonio libre del centro es obligatorio',
  })
  bloque4ObservacionesSugerenciasLibres?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  nombreResponsableLlenado?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  cargoResponsable?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(1000)
  documentoRespaldoUrl?: string;
}
