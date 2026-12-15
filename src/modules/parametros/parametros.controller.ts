import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsString, MaxLength, ValidateNested } from 'class-validator';
import { GetUser } from '../../common/decorators/get-user.decorator';
import type { RequestUser } from '../../common/decorators/get-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { ParametrosService } from './parametros.service';

class ItemParametroDto {
  @IsString()
  @MaxLength(80)
  clave: string;

  @IsString()
  @MaxLength(1000)
  valor: string;
}

class ActualizarParametrosDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ItemParametroDto)
  items: ItemParametroDto[];
}

@Controller('parametros')
export class ParametrosController {
  constructor(private readonly parametros: ParametrosService) {}

  @Public()
  @Get('publicos')
  obtenerPublicos() {
    return this.parametros.obtenerPublicos();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN_PASTORAL)
  @Get()
  listar() {
    return this.parametros.listarConfiguracion();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN_PASTORAL)
  @Put()
  actualizar(
    @Body() dto: ActualizarParametrosDto,
    @GetUser() user: RequestUser,
  ) {
    return this.parametros.guardarLote(dto.items, user.id);
  }
}
