import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { SemaforosService } from './semaforos.service';
import { CreateReporteSemaforoDto } from './dtos/create-reporte-semaforo.dto';
import { CreatePremioHistoricoDto } from './dtos/create-premio-historico.dto';
import { CreateFeedbackProyectoDto } from './dtos/create-feedback-proyecto.dto';
import { FilterBaseMadreDto } from './dtos/filter-base-madre.dto';
import { FilterSemaforoDto } from './dtos/filter-semaforo.dto';
import type { UsuarioM07 } from './certificados-oficiales.service';
import { CreatePlanillaSemaforoDto } from './dtos/create-planilla-semaforo.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Role } from '../../common/enums/role.enum';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class SemaforosController {
  constructor(private readonly semaforosService: SemaforosService) {}

  // =========================================================================
  // 1. ENDPOINTS DE REPORTES MENSUALES Y SEMÁFOROS (P-19)
  // =========================================================================

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Post('semaforos/reporte-mensual')
  async guardarReporte(
    @Body() dto: CreateReporteSemaforoDto,
    @CurrentUser() user?: UsuarioM07,
  ) {
    const evaluadorId = user?.id || dto.catoliderEvaluadorId;
    return await this.semaforosService.guardarReporteSemaforo(dto, evaluadorId);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Post('semaforos/planilla-mensual')
  guardarPlanilla(
    @Body() dto: CreatePlanillaSemaforoDto,
    @CurrentUser() user: UsuarioM07,
  ) {
    return this.semaforosService.guardarPlanillaSemaforo(dto, user.id);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Get('semaforos/proyecto/:proyectoId')
  async obtenerPorProyecto(
    @Param('proyectoId', ParseIntPipe) proyectoId: number,
    @Query() filter: FilterSemaforoDto,
  ) {
    return await this.semaforosService.obtenerReportesPorProyecto(
      proyectoId,
      filter.mes,
      filter.anio,
      filter.semestre,
    );
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Get('semaforos/resumen-mes')
  async obtenerResumenMes(@Query() filter: FilterSemaforoDto) {
    return await this.semaforosService.obtenerResumenGeneralSemaforos(
      filter.mes,
      filter.anio,
    );
  }

  // =========================================================================
  // 2. ENDPOINTS DE BASE MADRE, PREMIOS Y RANKING RF-22 (P-20)
  // =========================================================================

  @Roles(Role.ADMIN_PASTORAL)
  @Get('base-madre')
  async obtenerBaseMadre(@Query() filter: FilterBaseMadreDto) {
    return await this.semaforosService.obtenerBaseMadre(filter);
  }

  /** RF-21: recalcula y guarda horas validadas y nivel de cada voluntario. */
  @Roles(Role.ADMIN_PASTORAL)
  @Post('base-madre/recalcular-niveles')
  async recalcularNiveles() {
    return await this.semaforosService.recalcularNiveles();
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Post('base-madre/premios')
  async crearPremio(@Body() dto: CreatePremioHistoricoDto) {
    return await this.semaforosService.crearPremio(dto);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.VOLUNTARIO)
  @Get('base-madre/premios/:usuarioId')
  async obtenerPremiosUsuario(
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
  ) {
    return await this.semaforosService.obtenerPremiosPorUsuario(usuarioId);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Get('base-madre/ranking')
  async obtenerRanking(
    @Query('semestre') semestre?: string,
    @CurrentUser() user?: UsuarioM07,
  ) {
    return this.semaforosService.obtenerRankingDestacados(
      semestre,
      user?.rol !== Role.ADMIN_PASTORAL,
    );
  }

  // =========================================================================
  // 3. ENDPOINTS DE FEEDBACK SEMESTRAL Y CERTIFICADOS (P-21)
  // =========================================================================

  @Roles(Role.ENCARGADO_RECEPTOR)
  @Post('proyectos/feedback-semestral')
  registrarFeedback(
    @Body() dto: CreateFeedbackProyectoDto,
    @CurrentUser() user: UsuarioM07,
  ) {
    return this.semaforosService.registrarFeedbackProyecto(dto, user.id);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Get('proyectos/:id/feedback-semestral')
  async obtenerFeedbackProyecto(
    @Param('id', ParseIntPipe) id: number,
    @Query('semestre') semestre?: string,
  ) {
    return await this.semaforosService.obtenerFeedbackProyecto(id, semestre);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.VOLUNTARIO, Role.CATOLIDER)
  @Get('certificados/plantilla-datos/:usuarioId')
  async generarPlantillaCertificado(
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @Query('semestre') semestre?: string,
    @CurrentUser() user?: UsuarioM07,
    @Query('proyectoId', new ParseIntPipe({ optional: true }))
    proyectoId?: number,
  ) {
    this.verificarPropietario(usuarioId, user);
    return await this.semaforosService.generarPlantillaCertificado(
      usuarioId,
      semestre,
      proyectoId,
    );
  }

  @Roles(Role.ADMIN_PASTORAL, Role.VOLUNTARIO, Role.CATOLIDER)
  @Get('certificados/oficial/:usuarioId')
  async obtenerCertificadoOficial(
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @Query('semestre') semestre?: string,
    @CurrentUser() user?: UsuarioM07,
  ) {
    this.verificarPropietario(usuarioId, user);
    return await this.semaforosService.generarPlantillaCertificado(
      usuarioId,
      semestre,
    );
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('certificados/lote')
  async obtenerCertificadosLote(
    @Query('proyectoId') proyectoId?: string,
    @Query('semestre') semestre?: string,
  ) {
    const id = proyectoId ? parseInt(proyectoId, 10) : undefined;
    return await this.semaforosService.obtenerPlantillasLote(id, semestre);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('certificados/oficial/lote')
  async obtenerCertificadosOficialesLote(
    @Query('proyectoId') proyectoId?: string,
    @Query('semestre') semestre?: string,
  ) {
    const id = proyectoId ? parseInt(proyectoId, 10) : undefined;
    return await this.semaforosService.obtenerPlantillasLote(id, semestre);
  }

  // =========================================================================
  // 4. CERTIFICADOS DE FUNDACIÓN (Subida de PDF por Encargado de Centro)
  // =========================================================================

  @Roles(Role.ADMIN_PASTORAL, Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO)
  @Get('certificados/fundacion/mi-proyecto')
  async obtenerMiProyectoCertificadosFundacion(
    @CurrentUser() user: UsuarioM07,
    @Query('semestre') semestre?: string,
    @Query('proyectoId') proyectoId?: string,
  ) {
    const userId = user.id;
    const pId = proyectoId ? parseInt(proyectoId, 10) : undefined;
    return await this.semaforosService.obtenerPanelReceptorCertificados(
      userId,
      semestre || '2/2026',
      Number.isFinite(pId) ? pId : undefined,
    );
  }

  @Roles(Role.ADMIN_PASTORAL, Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO)
  @Post('certificados/fundacion/upload')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  async subirCertificadoFundacion(
    @UploadedFile() file: Express.Multer.File,
    @Body('proyectoId') proyectoIdRaw: string,
    @Body('usuarioId', ParseIntPipe) usuarioId: number,
    @CurrentUser() user: UsuarioM07,
    @Body('semestre') semestre?: string,
    @Body('observaciones') observaciones?: string,
    @Body('calificacionInstitucion') calificacionRaw?: string,
  ) {
    const subidoPor = user.id;
    // Multipart llega como texto: '' o ausente = sin calificar; el servicio valida 1–5.
    const calificacion =
      calificacionRaw === undefined || calificacionRaw === ''
        ? undefined
        : Number(calificacionRaw);
    const proyectoId = proyectoIdRaw ? parseInt(proyectoIdRaw, 10) : 0;
    return await this.semaforosService.subirCertificadoFundacion(
      file,
      Number.isFinite(proyectoId) ? proyectoId : 0,
      usuarioId,
      semestre || '2/2026',
      subidoPor,
      observaciones,
      calificacion,
    );
  }

  @Roles(
    Role.ADMIN_PASTORAL,
    Role.ENCARGADO_RECEPTOR,
    Role.SUPERVISOR_CENTRO,
    Role.CATOLIDER,
  )
  @Get('certificados/fundacion/proyecto/:proyectoId')
  async obtenerCertificadosFundacionProyecto(
    @Param('proyectoId', ParseIntPipe) proyectoId: number,
    @Query('semestre') semestre?: string,
    @CurrentUser() user?: UsuarioM07,
  ) {
    if (
      user?.rol === Role.ENCARGADO_RECEPTOR ||
      user?.rol === Role.SUPERVISOR_CENTRO
    ) {
      await this.semaforosService.verificarProyectoSupervisor(
        proyectoId,
        user.id,
      );
    }
    return await this.semaforosService.obtenerCertificadosFundacionPorProyecto(
      proyectoId,
      semestre,
    );
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.VOLUNTARIO)
  @Get('certificados/fundacion/usuario/:usuarioId')
  async obtenerCertificadosFundacionUsuario(
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @Query('semestre') semestre?: string,
    @CurrentUser() user?: UsuarioM07,
  ) {
    this.verificarPropietario(usuarioId, user);
    return await this.semaforosService.obtenerCertificadosFundacionPorUsuario(
      usuarioId,
      semestre,
    );
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('certificados/fundacion')
  async listarCertificadosFundacion(
    @Query('semestre') semestre?: string,
    @Query('proyectoId') proyectoId?: string,
  ) {
    const pId = proyectoId ? parseInt(proyectoId, 10) : undefined;
    return await this.semaforosService.listarTodosCertificadosFundacion(
      semestre,
      pId,
    );
  }

  @Roles(Role.ADMIN_PASTORAL, Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO)
  @Delete('certificados/fundacion/:id')
  async eliminarCertificadoFundacion(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: UsuarioM07,
  ) {
    return this.semaforosService.eliminarCertificadoFundacion(
      id,
      user.rol === Role.ADMIN_PASTORAL ? undefined : user.id,
    );
  }

  private verificarPropietario(usuarioId: number, user?: UsuarioM07) {
    if (user?.rol !== Role.ADMIN_PASTORAL && user?.id !== usuarioId) {
      throw new ForbiddenException(
        'Solo puedes consultar tus propios certificados.',
      );
    }
  }
}
