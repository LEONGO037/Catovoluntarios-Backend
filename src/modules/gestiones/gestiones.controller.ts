import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CreateGestionDto } from './dtos/create-gestion.dto';
import { UpdateGestionDto } from './dtos/update-gestion.dto';
import { GestionesService } from './gestiones.service';

@Controller('gestiones')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GestionesController {
  constructor(private readonly gestionesService: GestionesService) {}

  @Public()
  @Get('convocatoria-actual')
  obtenerConvocatoriaActual() {
    return this.gestionesService.obtenerConvocatoriaActual();
  }

  @Get('opciones')
  @Roles(
    Role.ADMIN_PASTORAL,
    Role.CATOLIDER,
    Role.VOLUNTARIO,
    Role.ENCARGADO_RECEPTOR,
    Role.POSTULANTE,
  )
  obtenerOpciones() {
    return this.gestionesService.obtenerOpciones();
  }

  @Get('activa')
  @Roles(
    Role.ADMIN_PASTORAL,
    Role.CATOLIDER,
    Role.VOLUNTARIO,
    Role.ENCARGADO_RECEPTOR,
    Role.POSTULANTE,
  )
  obtenerActiva() {
    return this.gestionesService.obtenerActiva();
  }

  @Get()
  @Roles(Role.ADMIN_PASTORAL)
  listar() {
    return this.gestionesService.listar();
  }

  @Post()
  @Roles(Role.ADMIN_PASTORAL)
  crear(@Body() dto: CreateGestionDto) {
    return this.gestionesService.crear(dto);
  }

  @Patch(':id')
  @Roles(Role.ADMIN_PASTORAL)
  actualizar(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateGestionDto) {
    return this.gestionesService.actualizar(id, dto);
  }

  @Patch(':id/activar')
  @Roles(Role.ADMIN_PASTORAL)
  activar(@Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.activar(id);
  }

  @Post(':id/finalizar-ubicacion')
  @Roles(Role.ADMIN_PASTORAL)
  finalizarUbicacion(@Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.finalizarUbicacion(id);
  }

  @Post(':id/reabrir-ubicacion')
  @Roles(Role.ADMIN_PASTORAL)
  reabrirUbicacion(@Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.reabrirUbicacion(id);
  }

  @Post(':id/cerrar-convocatoria')
  @Roles(Role.ADMIN_PASTORAL)
  cerrarConvocatoria(@Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.cerrarConvocatoria(id);
  }

  @Post(':id/reabrir-convocatoria')
  @Roles(Role.ADMIN_PASTORAL)
  reabrirConvocatoria(@Param('id', ParseIntPipe) id: number) {
    return this.gestionesService.reabrirConvocatoria(id);
  }
}
