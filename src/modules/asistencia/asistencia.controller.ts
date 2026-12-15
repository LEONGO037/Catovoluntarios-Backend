import {
  Body,
  Controller,
  FileTypeValidator,
  Get,
  MaxFileSizeValidator,
  Optional,
  Param,
  ParseFilePipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ParametrosService } from '../parametros/parametros.service';
import { FileInterceptor } from '@nestjs/platform-express';
import { GetUser } from '../../common/decorators/get-user.decorator';
import type { RequestUser } from '../../common/decorators/get-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { AsistenciaService } from './asistencia.service';
import { PasajesService } from './pasajes.service';
import { PortalVoluntarioService } from './portal-voluntario.service';
import { PlanillaExcelService } from './planilla-excel.service';
import type { DatosVoluntarioPlanilla } from './planilla-excel.service';
import type { HojaIndividual } from './pasajes.service';
import {
  ActualizarActividadEmergenteDto,
  ActualizarEstadoPagoDto,
  AprobarAsistenciaDto,
  ConciliarMesDto,
  CrearActividadEmergenteDto,
  FiltroMesDto,
  FiltroMesProyectoOpcionalDto,
  FiltroProyectoMesDto,
  MarcarAsistenciaDto,
  ParticiparActividadEmergenteDto,
} from './dtos/asistencia.dto';

const XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function mesActual(f: FiltroMesDto): { mes: number; anio: number } {
  const hoy = new Date();
  return {
    mes: f.mes ?? hoy.getMonth() + 1,
    anio: f.anio ?? hoy.getFullYear(),
  };
}

function archivoExcel(buffer: Buffer, nombre: string): StreamableFile {
  const seguro = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_');
  return new StreamableFile(buffer, {
    type: XLSX,
    disposition: `attachment; filename="${seguro}.xlsx"`,
    length: buffer.length,
  });
}

/** M06 · P-16: registro de jornadas, aprobación del Catolíder, vista del receptor y conciliación. */
@Controller('asistencia')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AsistenciaController {
  constructor(private readonly asistencia: AsistenciaService) {}

  @Post('marcar')
  @Roles(Role.VOLUNTARIO, Role.CATOLIDER)
  marcar(@GetUser() user: RequestUser, @Body() dto: MarcarAsistenciaDto) {
    return this.asistencia.marcar(user, dto);
  }

  @Get('mis-registros')
  @Roles(Role.VOLUNTARIO, Role.CATOLIDER)
  misRegistros(@GetUser() user: RequestUser, @Query() filtro: FiltroMesDto) {
    return this.asistencia.misRegistros(
      user.id,
      filtro.mes,
      filtro.anio,
      filtro.semestre,
    );
  }

  @Get('proyectos')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  proyectos(@GetUser() user: RequestUser) {
    return this.asistencia.proyectosVisibles(user);
  }

  @Get('proyecto')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  registrosProyecto(
    @GetUser() user: RequestUser,
    @Query() filtro: FiltroProyectoMesDto,
  ) {
    const { mes, anio } = mesActual(filtro);
    return this.asistencia.registrosProyecto(
      user,
      filtro.proyectoId,
      mes,
      anio,
      filtro.semestre,
    );
  }

  /** Encargado del Proyecto Receptor: consulta y aprueba/observa las jornadas de su centro. */
  @Get('receptor')
  @Roles(Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO)
  receptor(@GetUser() user: RequestUser, @Query() filtro: FiltroMesDto) {
    const { mes, anio } = mesActual(filtro);
    return this.asistencia.asistenciaReceptor(user, mes, anio, filtro.semestre);
  }

  @Patch(':id/aprobar')
  @Roles(Role.ADMIN_PASTORAL, Role.ENCARGADO_RECEPTOR, Role.SUPERVISOR_CENTRO)
  aprobar(
    @GetUser() user: RequestUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AprobarAsistenciaDto,
  ) {
    return this.asistencia.aprobar(user, id, dto);
  }

  @Post('conciliar')
  @Roles(Role.ADMIN_PASTORAL)
  @UseInterceptors(FileInterceptor('reporte'))
  conciliar(
    @GetUser() user: RequestUser,
    @Body() dto: ConciliarMesDto,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }),
          new FileTypeValidator({ fileType: /(pdf|jpg|jpeg|png|webp)$/i }),
        ],
        fileIsRequired: false,
      }),
    )
    reporte?: Express.Multer.File,
  ) {
    return this.asistencia.conciliar(user, dto, reporte);
  }

  @Get('actividades-emergentes')
  @Roles(Role.ADMIN_PASTORAL)
  listarEmergentes() {
    return this.asistencia.listarEmergentes();
  }

  @Post('actividades-emergentes')
  @Roles(Role.ADMIN_PASTORAL)
  crearEmergente(
    @GetUser() user: RequestUser,
    @Body() dto: CrearActividadEmergenteDto,
  ) {
    return this.asistencia.crearEmergente(user, dto);
  }

  @Patch('actividades-emergentes/:id')
  @Roles(Role.ADMIN_PASTORAL)
  actualizarEmergente(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarActividadEmergenteDto,
  ) {
    return this.asistencia.actualizarEmergente(id, dto);
  }
}

/** M06 · P-17: planillas contables de reposición de pasajes. */
@Controller('pasajes')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PasajesController {
  constructor(
    private readonly pasajes: PasajesService,
    private readonly excel: PlanillaExcelService,
    @Optional() private readonly parametros?: ParametrosService,
  ) {}

  @Get('resumen')
  @Roles(Role.ADMIN_PASTORAL)
  resumen(@Query() filtro: FiltroMesDto) {
    const { mes, anio } = mesActual(filtro);
    return this.pasajes.resumenMes(mes, anio, filtro.semestre);
  }

  @Get('planilla-macro')
  @Roles(Role.ADMIN_PASTORAL)
  planillaMacro(@Query() filtro: FiltroProyectoMesDto) {
    const { mes, anio } = mesActual(filtro);
    return this.pasajes.planillaMacro(
      filtro.proyectoId,
      mes,
      anio,
      filtro.semestre,
    );
  }

  /** Descarga la planilla macro del proyecto con una hoja individual por voluntario (.xlsx). */
  @Get('planilla-macro/excel')
  @Roles(Role.ADMIN_PASTORAL)
  async planillaMacroExcel(
    @Query() filtro: FiltroProyectoMesDto,
  ): Promise<StreamableFile> {
    const { mes, anio } = mesActual(filtro);
    const macro = await this.pasajes.planillaMacro(
      filtro.proyectoId,
      mes,
      anio,
      filtro.semestre,
    );
    const individuales: {
      voluntario: DatosVoluntarioPlanilla;
      hoja: HojaIndividual;
    }[] = [];
    for (const fila of macro.filas) {
      const ind = await this.pasajes.planillaIndividual(
        fila.voluntarioId,
        mes,
        anio,
        filtro.proyectoId,
        filtro.semestre,
      );
      const hoja =
        ind.hojas.find((h) => h.asignacionId === fila.asignacionId) ??
        ind.hojas[0];
      if (hoja) individuales.push({ voluntario: ind.voluntario, hoja });
    }
    const [entregaNombre, entregaCargo] = await Promise.all([
      this.parametros?.obtener('pasajes.entrega_nombre'),
      this.parametros?.obtener('pasajes.entrega_cargo'),
    ]);
    const buffer = await this.excel.macro(macro, individuales, {
      nombre: entregaNombre,
      cargo: entregaCargo,
    });
    return archivoExcel(
      buffer,
      `Planilla_Pasajes_${macro.proyecto.nombre}_${macro.mesNombre}_${anio}`,
    );
  }

  @Get('planilla-individual/:voluntarioId')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.ENCARGADO_RECEPTOR)
  planillaIndividual(
    @GetUser() user: RequestUser,
    @Param('voluntarioId', ParseIntPipe) voluntarioId: number,
    @Query() filtro: FiltroMesProyectoOpcionalDto,
  ) {
    const { mes, anio } = mesActual(filtro);
    return this.pasajes.planillaIndividual(
      voluntarioId,
      mes,
      anio,
      filtro.proyectoId,
      filtro.semestre,
      { id: user.id, rol: user.rol as Role },
    );
  }

  @Get('planilla-individual/:voluntarioId/excel')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.ENCARGADO_RECEPTOR)
  async planillaIndividualExcel(
    @GetUser() user: RequestUser,
    @Param('voluntarioId', ParseIntPipe) voluntarioId: number,
    @Query() filtro: FiltroMesProyectoOpcionalDto,
  ): Promise<StreamableFile> {
    const { mes, anio } = mesActual(filtro);
    const ind = await this.pasajes.planillaIndividual(
      voluntarioId,
      mes,
      anio,
      filtro.proyectoId,
      filtro.semestre,
      { id: user.id, rol: user.rol as Role },
    );
    const buffer = await this.excel.individual(
      ind.voluntario,
      ind.hojas,
      ind.mesNombre,
      anio,
    );
    return archivoExcel(
      buffer,
      `Recibi_Conforme_${ind.voluntario.nombre}_${ind.mesNombre}_${anio}`,
    );
  }

  /** Registra que la planilla del mes fue firmada (Recibí conforme) o desembolsada. */
  @Patch('estado-pago')
  @Roles(Role.ADMIN_PASTORAL)
  estadoPago(@Body() dto: ActualizarEstadoPagoDto) {
    return this.pasajes.actualizarEstadoPago(
      dto.proyectoId,
      dto.mes,
      dto.anio,
      dto.estado,
      dto.asignacionIds,
    );
  }
}

/** M06 · P-18: portal operativo del Catovoluntario (solo sus propios datos). */
@Controller('portal-voluntario')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.VOLUNTARIO, Role.CATOLIDER)
export class PortalVoluntarioController {
  constructor(
    private readonly portal: PortalVoluntarioService,
    private readonly asistencia: AsistenciaService,
    private readonly pasajes: PasajesService,
    private readonly excel: PlanillaExcelService,
  ) {}

  @Get('resumen')
  resumen(@GetUser() user: RequestUser, @Query() filtro: FiltroMesDto) {
    return this.portal.resumen(user, filtro.semestre);
  }

  @Get('actividades-emergentes')
  actividades(@GetUser() user: RequestUser) {
    return this.asistencia.listarEmergentes(user.id, true);
  }

  @Post('actividades-emergentes')
  participar(
    @GetUser() user: RequestUser,
    @Body() dto: ParticiparActividadEmergenteDto,
  ) {
    return this.asistencia.participarEmergente(user, dto.actividadId);
  }

  /** Mis pasajes: un renglón por mes y proyecto, solo del usuario autenticado. */
  @Get('mis-pasajes')
  misPasajes(@GetUser() user: RequestUser, @Query() filtro: FiltroMesDto) {
    return this.pasajes.misPasajes(user.id, filtro.semestre);
  }

  /** Mi planilla 'Recibí Conforme' del mes (solo la propia). */
  @Get('mi-planilla')
  miPlanilla(@GetUser() user: RequestUser, @Query() filtro: FiltroMesDto) {
    const { mes, anio } = mesActual(filtro);
    return this.pasajes.planillaIndividual(
      user.id,
      mes,
      anio,
      undefined,
      filtro.semestre,
    );
  }

  @Get('mi-planilla/excel')
  async miPlanillaExcel(
    @GetUser() user: RequestUser,
    @Query() filtro: FiltroMesDto,
  ): Promise<StreamableFile> {
    const { mes, anio } = mesActual(filtro);
    const ind = await this.pasajes.planillaIndividual(
      user.id,
      mes,
      anio,
      undefined,
      filtro.semestre,
    );
    const buffer = await this.excel.individual(
      ind.voluntario,
      ind.hojas,
      ind.mesNombre,
      anio,
    );
    return archivoExcel(buffer, `Mi_Planilla_Pasajes_${ind.mesNombre}_${anio}`);
  }
}
