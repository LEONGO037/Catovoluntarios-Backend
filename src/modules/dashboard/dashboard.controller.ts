import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import {
  FiltroGestionDashboardDto,
  FiltroMesDashboardDto,
  FiltroMetricasDashboardDto,
} from './dto/filtro-dashboard.dto';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('metrics')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  async getMetrics(@Query() filtro: FiltroMetricasDashboardDto) {
    return this.dashboardService.getExecutiveMetrics(filtro);
  }

  @Get('cupos-proyectos')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  async getCupos(@Query() filtro: FiltroGestionDashboardDto) {
    return this.dashboardService.getCuposProyectos(filtro.semestre);
  }

  @Get('semaforo-operativo')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  async getSemaforo(@Query() filtro: FiltroMesDashboardDto) {
    return this.dashboardService.getSemaforoOperativo(filtro);
  }

  @Get('notificaciones-urgentes')
  @Roles(Role.ADMIN_PASTORAL, Role.CATOLIDER)
  async getNotificaciones() {
    return this.dashboardService.getNotificacionesUrgentes();
  }
}
