import {
  Body, Controller, Get, Param, ParseIntPipe, Post, Query, StreamableFile,
  UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CertificadosOficialesService, type UsuarioM07 } from './certificados-oficiales.service';
import { crearCertificadoWord } from './certificado-word';
import { CreateFeedbackProyectoDto } from './dtos/create-feedback-proyecto.dto';
import { CreatePremioHistoricoDto } from './dtos/create-premio-historico.dto';
import { FiltroGestionDto } from './dtos/filtro-gestion.dto';
import { SemaforosService } from './semaforos.service';

@Controller('semaforos')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CierreSemestralController {
  constructor(
    private readonly certificados: CertificadosOficialesService,
    private readonly semaforos: SemaforosService,
  ) {}

  @Roles(Role.VOLUNTARIO, Role.CATOLIDER)
  @Get('mis-certificados')
  obtenerPropios(@CurrentUser() user: UsuarioM07, @Query() filtro: FiltroGestionDto) {
    return this.certificados.misCertificados(user.id, filtro.semestre);
  }

  @Roles(Role.VOLUNTARIO, Role.CATOLIDER)
  @Post('mis-certificados/solicitar')
  solicitar(@CurrentUser() user: UsuarioM07, @Body() dto: FiltroGestionDto) {
    return this.certificados.solicitar(user.id, user.rol, dto.semestre);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('certificados/solicitudes')
  obtenerSolicitudes(@Query() filtro: FiltroGestionDto) {
    return this.certificados.bandeja(filtro.semestre);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('certificados/:usuarioId/word')
  async descargarWord(
    @Param('usuarioId', ParseIntPipe) usuarioId: number,
    @Query('proyectoId', new ParseIntPipe({ optional: true })) proyectoId?: number,
    @Query('semestre') semestre?: string,
  ) {
    const plantilla = await this.semaforos.generarPlantillaCertificado(usuarioId, semestre, proyectoId);
    return new StreamableFile(await crearCertificadoWord(plantilla), {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      disposition: 'attachment; filename="certificado-ucb-' + usuarioId + '.docx"',
    });
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Post('certificados/:solicitudId/subir-pdf')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  subirPdf(@Param('solicitudId', ParseIntPipe) id: number, @UploadedFile() file?: Express.Multer.File) {
    return this.certificados.subirFirmado(id, file);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.VOLUNTARIO)
  @Get('certificados/:solicitudId/pdf')
  async descargarPdf(@Param('solicitudId', ParseIntPipe) id: number, @CurrentUser() user: UsuarioM07) {
    return new StreamableFile(await this.certificados.descargar(id, user), {
      type: 'application/pdf',
      disposition: 'attachment; filename="certificado-ucb-' + id + '.pdf"',
    });
  }

  @Roles(Role.ENCARGADO_RECEPTOR)
  @Get('feedback-proyecto')
  obtenerInforme(@CurrentUser() user: UsuarioM07, @Query() filtro: FiltroGestionDto) {
    return this.semaforos.obtenerInformeReceptor(user.id, filtro.semestre);
  }

  @Roles(Role.ENCARGADO_RECEPTOR)
  @Post('feedback-proyecto')
  enviarInforme(@CurrentUser() user: UsuarioM07, @Body() dto: CreateFeedbackProyectoDto) {
    return this.semaforos.registrarFeedbackProyecto(dto, user.id);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Get('feedback-proyectos')
  listarInformes(@Query() filtro: FiltroGestionDto) {
    return this.semaforos.listarFeedbackProyectos(filtro.semestre);
  }

  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  @Get('podio/postulaciones')
  obtenerPostulacionesPremio(
    @CurrentUser() user: UsuarioM07,
    @Query() filtro: FiltroGestionDto,
  ) {
    return this.semaforos.obtenerPostulacionesPremio(user, filtro.semestre);
  }

  @Roles(Role.CATOLIDER)
  @Post('podio/postular')
  postularVoluntario(
    @CurrentUser() user: UsuarioM07,
    @Body() body: { idUsuario: number; proyectoId: number; semestre: string; postulado: boolean },
  ) {
    return this.semaforos.postularVoluntarioPremio(user.id, body);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Post('podio/premiar')
  premiar(@Body() dto: CreatePremioHistoricoDto) {
    return this.semaforos.confirmarPremioPodio(dto);
  }

  @Roles(Role.ADMIN_PASTORAL)
  @Post('podio/descartar')
  descartarPostulacion(
    @Body() body: { idUsuario: number; semestre: string; observacion?: string },
  ) {
    return this.semaforos.descartarPostulacionPremio(body);
  }
}
