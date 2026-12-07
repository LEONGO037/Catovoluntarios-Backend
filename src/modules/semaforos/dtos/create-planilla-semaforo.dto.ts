import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, Matches, Min, ValidateNested } from 'class-validator';
import { CreateReporteSemaforoDto } from './create-reporte-semaforo.dto';
import { FORMATO_GESTION } from './filtro-gestion.dto';

export class CreatePlanillaSemaforoDto {
  @IsInt()
  @Min(1)
  proyectoId: number;

  @Matches(FORMATO_GESTION)
  semestre: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateReporteSemaforoDto)
  reportes: CreateReporteSemaforoDto[];
}
