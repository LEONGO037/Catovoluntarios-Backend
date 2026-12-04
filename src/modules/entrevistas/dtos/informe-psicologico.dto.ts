import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  DictamenPsicologico,
  PoblacionSugerida,
} from '../enums/entrevistas.enums';
import { GestionQueryDto } from './gestion.dto';

/**
 * Dictamen del informe psicológico. Llega como multipart/form-data junto con el
 * archivo (campo `informe`, Word o PDF). La primera vez el archivo es obligatorio.
 * APROBADO = Aprobado, OBSERVADO = Observado, NO_HABILITADO = Rechazado.
 */
export class GuardarInformePsicologicoDto {
  @IsEnum(DictamenPsicologico, {
    message:
      'dictamen debe ser APROBADO (Aprobado), OBSERVADO (Observado) o NO_HABILITADO (Rechazado)',
  })
  dictamen: DictamenPsicologico;
}

/** Listado de postulantes Aptos de la etapa psicológica, con búsqueda por nombre o CI. */
export class PostulantesPsicologiaQueryDto extends GestionQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;
}

/** Consulta por población sugerida y/o dictamen (insumo para Ubicación). */
export class FiltroEvaluacionesDto extends GestionQueryDto {
  @IsOptional()
  @IsEnum(PoblacionSugerida, { message: 'Población sugerida no válida' })
  poblacion?: PoblacionSugerida;

  @IsOptional()
  @IsEnum(DictamenPsicologico, { message: 'Dictamen no válido' })
  dictamen?: DictamenPsicologico;
}
