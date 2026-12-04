import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  AgendarEntrevistaDto,
  CambiarEstadoCitaDto,
  CitasDelDiaQueryDto,
  DisponibilidadQueryDto,
  FichasQueryDto,
  ReprogramarEntrevistaDto,
} from './dtos/agenda.dto';
import { GestionQueryDto } from './dtos/gestion.dto';
import {
  FinalizarFichaEntrevistaDto,
  RegistrarFichaEntrevistaDto,
} from './dtos/ficha-entrevista.dto';
import { EntrevistasService } from './entrevistas.service';
import { ProyectoReceptorOpcion } from './lecturas/lecturas-m03.service';
import {
  CitaVista,
  CitasDelDia,
  DetalleEntrevista,
  DisponibilidadSemanal,
  MiEntrevista,
  PostulanteAsignable,
} from './types/respuestas.types';
import type { UsuarioAutenticado } from './types/usuario-autenticado';

/** M03 — P-07 (agenda) y P-08 (ficha de entrevista). `?semestre=` = gestión del Sidebar. */
@Controller('entrevistas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EntrevistasController {
  constructor(private readonly entrevistasService: EntrevistasService) {}

  @Get('disponibilidad')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.POSTULANTE)
  disponibilidad(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: DisponibilidadQueryDto,
  ): Promise<DisponibilidadSemanal> {
    return this.entrevistasService.disponibilidad(
      usuario,
      query.semana,
      query.semestre,
    );
  }

  @Get('postulantes-asignables')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  postulantesAsignables(
    @Query() query: GestionQueryDto,
  ): Promise<PostulanteAsignable[]> {
    return this.entrevistasService.postulantesAsignables(query.semestre);
  }

  @Get('proyectos-receptores')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  proyectosReceptores(
    @Query() query: GestionQueryDto,
  ): Promise<ProyectoReceptorOpcion[]> {
    return this.entrevistasService.proyectosReceptores(query.semestre);
  }

  @Post('agendar')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.POSTULANTE)
  agendar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body() dto: AgendarEntrevistaDto,
    @Query() query: GestionQueryDto,
  ): Promise<CitaVista> {
    return this.entrevistasService.agendar(usuario, dto, query.semestre);
  }

  @Get('mi-entrevista')
  @Roles(Role.POSTULANTE)
  miEntrevista(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<MiEntrevista> {
    return this.entrevistasService.miEntrevista(usuario);
  }

  @Get('fichas')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  listarFichas(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: FichasQueryDto,
  ): Promise<CitaVista[]> {
    return this.entrevistasService.listarFichas(
      usuario,
      query.semestre,
      query.buscar,
    );
  }

  @Get()
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  citasDelDia(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() query: CitasDelDiaQueryDto,
  ): Promise<CitasDelDia> {
    return this.entrevistasService.citasDelDia(
      usuario,
      query.fecha,
      query.semestre,
    );
  }

  @Get(':id')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  detalle(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<DetalleEntrevista> {
    return this.entrevistasService.detalle(usuario, id);
  }

  @Patch(':id/estado')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  cambiarEstado(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CambiarEstadoCitaDto,
  ): Promise<CitaVista> {
    return this.entrevistasService.cambiarEstado(usuario, id, dto);
  }

  @Patch(':id/reprogramar')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER, Role.POSTULANTE)
  reprogramar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReprogramarEntrevistaDto,
  ): Promise<CitaVista> {
    return this.entrevistasService.reprogramar(usuario, id, dto);
  }

  /** Botón "Entrevistar": asigna al usuario actual como entrevistador y abre la ficha. */
  @Post(':id/entrevistar')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  entrevistar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
  ): Promise<DetalleEntrevista> {
    return this.entrevistasService.entrevistar(usuario, id);
  }

  /** "Guardar borrador" de la ficha P-08. */
  @Post(':id/ficha')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  registrarFicha(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RegistrarFichaEntrevistaDto,
  ): Promise<DetalleEntrevista> {
    return this.entrevistasService.registrarFicha(usuario, id, dto);
  }

  /** "Finalizar Entrevista": bloquea la ficha. */
  @Post(':id/finalizar')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  finalizarFicha(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FinalizarFichaEntrevistaDto,
  ): Promise<DetalleEntrevista> {
    return this.entrevistasService.finalizarFicha(usuario, id, dto);
  }
}
