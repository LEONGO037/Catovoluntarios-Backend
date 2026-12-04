import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { DiasPsicologiaService } from './dias-psicologia.service';
import {
  CitarPostulanteDto,
  GuardarDiaPsicologiaDto,
} from './dtos/dias-psicologia.dto';
import { GestionQueryDto } from './dtos/gestion.dto';
import {
  FiltroEvaluacionesDto,
  GuardarInformePsicologicoDto,
  PostulantesPsicologiaQueryDto,
} from './dtos/informe-psicologico.dto';
import { PsicologiaService, TAMANO_MAXIMO_INFORME } from './psicologia.service';
import type { ArchivoSubido } from './psicologia.service';
import {
  DiaPsicologiaVista,
  DiasPsicologia,
  EvaluacionListado,
  PostulantePsicologia,
  ResultadoDictamen,
} from './types/respuestas.types';
import type { UsuarioAutenticado } from './types/usuario-autenticado';

const subidaInforme = FileInterceptor('informe', {
  limits: { fileSize: TAMANO_MAXIMO_INFORME, files: 1 },
});

/** Content-Disposition con nombre seguro (ASCII) y nombre original en UTF-8. */
function disposicion(tipo: 'inline' | 'attachment', nombre: string): string {
  const ascii = nombre.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${tipo}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

/**
 * M03 — P-09 Evaluación psicológica: días psicológicos e informes con dictamen.
 * Solo Administración Pastoral y Catolíderes; VOLUNTARIO y POSTULANTE no tienen acceso
 * (incluido el archivo del informe).
 */
@Controller('psicologia')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
export class PsicologiaController {
  constructor(
    private readonly psicologiaService: PsicologiaService,
    private readonly diasService: DiasPsicologiaService,
  ) {}

  // ---------- Agenda de días psicológicos ----------

  @Get('dias')
  listarDias(@Query() query: GestionQueryDto): Promise<DiasPsicologia> {
    return this.diasService.listarDias(query.semestre);
  }

  /** Crea o edita el día 1 o 2 de la gestión. Solo Administración Pastoral. */
  @Put('dias/:numero')
  @Roles(Role.ADMIN_PASTORAL)
  guardarDia(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('numero', ParseIntPipe) numero: number,
    @Body() dto: GuardarDiaPsicologiaDto,
    @Query() query: GestionQueryDto,
  ): Promise<DiaPsicologiaVista> {
    return this.diasService.guardarDia(usuario, numero, dto, query.semestre);
  }

  @Post('dias/:diaId/citas')
  @HttpCode(HttpStatus.OK)
  citar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('diaId', ParseIntPipe) diaId: number,
    @Body() dto: CitarPostulanteDto,
  ): Promise<DiaPsicologiaVista> {
    return this.diasService.citar(usuario, diaId, dto);
  }

  @Delete('citas/:postulacionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  quitarCita(
    @Param('postulacionId', ParseIntPipe) postulacionId: number,
  ): Promise<void> {
    return this.diasService.quitarCita(postulacionId);
  }

  @Get('dias/:diaId/citados.pdf')
  async listaCitadosPdf(
    @Param('diaId', ParseIntPipe) diaId: number,
  ): Promise<StreamableFile> {
    const { contenido, nombre } = await this.diasService.listaCitadosPdf(diaId);
    return new StreamableFile(contenido, {
      type: 'application/pdf',
      disposition: disposicion('attachment', nombre),
    });
  }

  // ---------- Informes y dictamen ----------

  @Get('postulantes')
  listarPostulantes(
    @Query() query: PostulantesPsicologiaQueryDto,
  ): Promise<PostulantePsicologia[]> {
    return this.psicologiaService.listarPostulantes(
      query.semestre,
      query.buscar,
    );
  }

  /** Sube o reemplaza el informe (Word o PDF, campo `informe`) y guarda el dictamen. */
  @Put('evaluacion/:postulacionId')
  @UseInterceptors(subidaInforme)
  guardarInforme(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('postulacionId', ParseIntPipe) postulacionId: number,
    @Body() dto: GuardarInformePsicologicoDto,
    @UploadedFile() archivo?: ArchivoSubido,
  ): Promise<ResultadoDictamen> {
    return this.psicologiaService.guardarInforme(
      usuario,
      postulacionId,
      dto,
      archivo,
    );
  }

  @Get('evaluacion/:id/informe')
  async descargarInforme(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<StreamableFile> {
    const { contenido, nombre, mime } =
      await this.psicologiaService.leerInforme(id);
    return new StreamableFile(contenido, {
      type: mime,
      disposition: disposicion(
        mime === 'application/pdf' ? 'inline' : 'attachment',
        nombre,
      ),
    });
  }

  /** Consulta por población sugerida y/o dictamen (insumo para Ubicación). */
  @Get('evaluaciones')
  listarEvaluaciones(
    @Query() filtro: FiltroEvaluacionesDto,
  ): Promise<EvaluacionListado[]> {
    return this.psicologiaService.listarEvaluaciones(filtro);
  }
}
