import {
  Controller,
  Post,
  Patch,
  Body,
  Get,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dtos/login.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { RegisterDto } from './dtos/register.dto';
import { ChangeInitialPasswordDto } from './dtos/change-initial-password.dto';
import { UpdatePerfilDto } from './dtos/update-perfil.dto';
import { ChangePasswordDto } from './dtos/change-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body() forgotPasswordDto: ForgotPasswordDto) {
    return this.authService.forgotPassword(forgotPasswordDto);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Body() resetPasswordDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetPasswordDto);
  }

  @Public()
  @Post('register')
  async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  async getProfile(@CurrentUser() user: unknown) {
    return user;
  }

  @UseGuards(JwtAuthGuard)
  @Post('cambiar-password-inicial')
  @HttpCode(HttpStatus.OK)
  async cambiarPasswordInicial(
    @CurrentUser('id') userId: number,
    @Body() dto: ChangeInitialPasswordDto,
  ) {
    return this.authService.cambiarPasswordInicial(userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('mi-perfil')
  async obtenerMiPerfil(@CurrentUser('id') userId: number) {
    return this.authService.obtenerMiPerfil(userId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('mi-perfil')
  async actualizarMiPerfil(
    @CurrentUser('id') userId: number,
    @Body() dto: UpdatePerfilDto,
  ) {
    return this.authService.actualizarMiPerfil(userId, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('cambiar-password')
  @HttpCode(HttpStatus.OK)
  async cambiarPassword(
    @CurrentUser('id') userId: number,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.cambiarPassword(userId, dto);
  }
}
