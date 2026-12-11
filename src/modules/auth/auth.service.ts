import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { LoginDto } from './dtos/login.dto';
import { ForgotPasswordDto } from './dtos/forgot-password.dto';
import { ResetPasswordDto } from './dtos/reset-password.dto';
import { RegisterDto } from './dtos/register.dto';
import { ChangeInitialPasswordDto } from './dtos/change-initial-password.dto';
import { UpdatePerfilDto } from './dtos/update-perfil.dto';
import { ChangePasswordDto } from './dtos/change-password.dto';
import { Role } from '../../common/enums/role.enum';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly dataSource: DataSource,
  ) {}

  async login(loginDto: LoginDto) {
    const { email, password } = loginDto;
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Credenciales incorrectas o usuario no registrado');
    }

    if (await this.esPostulanteNoApto(user.id, user.rol)) {
      throw new UnauthorizedException(
        'Tu postulación fue marcada como No Apto en el proceso de evaluación. No tienes acceso al sistema.',
      );
    }

    if (!user.activo) {
      throw new UnauthorizedException('Tu cuenta ha sido desactivada temporalmente por Pastoral UCB');
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciales incorrectas o contraseña no válida');
    }

    if (user.rol === Role.POSTULANTE || (user.rol as string) === 'INTERESADO') {
      throw new UnauthorizedException(
        'Tu postulación se encuentra registrada, pero el acceso al sistema solo se habilita una vez que seas aprobado como Catovoluntario.',
      );
    }

    const proyectoInfo = await this.usersService.getProyectoAsignadoInfo(user);

    const payload = {
      sub: user.id,
      email: user.email,
      rol: user.rol,
      nombres: `${user.nombres} ${user.primerApellido}`,
      ci: user.ci,
    };

    const token = this.jwtService.sign(payload);

    return {
      accessToken: token,
      tokenType: 'Bearer',
      expiresIn: '7d',
      user: {
        id: user.id,
        ci: user.ci,
        email: user.email,
        rol: user.rol,
        nombres: user.nombres,
        primerApellido: user.primerApellido,
        segundoApellido: user.segundoApellido,
        carrera: user.carrera,
        cargo: user.cargo,
        telefono: user.telefono,
        debeCambiarPassword: Boolean(user.debeCambiarPassword),
        ...proyectoInfo,
      },
    };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const { email } = forgotPasswordDto;
    const user = await this.usersService.findByEmail(email);

    if (
      !user ||
      !user.activo ||
      user.rol === Role.POSTULANTE ||
      (user.rol as string) === 'INTERESADO' ||
      (await this.esPostulanteNoApto(user.id, user.rol))
    ) {
      // Por seguridad evitamos revelar si el email existe o está bloqueado
      return {
        success: true,
        message:
          'Si el correo está registrado en Pastoral, se ha enviado un correo con las instrucciones de recuperación (válido por 15 minutos).',
      };
    }

    // Token temporal firmado para reseteo (15 min)
    const resetToken = this.jwtService.sign(
      { sub: user.id, purpose: 'reset_password', email: user.email },
      { expiresIn: '15m' },
    );

    // Envío del correo institucional mediante el servicio de correo
    await this.mailService.sendPasswordResetEmail(
      user.email,
      user.nombres,
      resetToken,
    );

    return {
      success: true,
      message:
        'Se ha enviado un correo electrónico con tu enlace seguro de recuperación de contraseña.',
      resetToken,
    };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;

    let payload: { sub: number; purpose?: string };
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw new BadRequestException('El token de reseteo es inválido o ha expirado');
    }

    if (payload.purpose !== 'reset_password') {
      throw new BadRequestException('Token no válido para restablecimiento de contraseña');
    }

    const user = await this.usersService.findById(payload.sub);
    if (
      !user ||
      !user.activo ||
      user.rol === Role.POSTULANTE ||
      (user.rol as string) === 'INTERESADO' ||
      (await this.esPostulanteNoApto(user.id, user.rol))
    ) {
      throw new UnauthorizedException('Tu cuenta no tiene acceso habilitado al sistema');
    }

    await this.usersService.updatePassword(payload.sub, newPassword);

    return {
      success: true,
      message: 'Contraseña actualizada exitosamente. Ahora puedes iniciar sesión con tu nueva clave.',
    };
  }

  async cambiarPasswordInicial(userId: number, dto: ChangeInitialPasswordDto) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    const coincideActual = await bcrypt.compare(dto.passwordActual, user.passwordHash);
    if (!coincideActual) {
      throw new BadRequestException('La contraseña temporal actual no es correcta.');
    }

    if (dto.passwordActual === dto.nuevaPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a tu contraseña temporal.',
      );
    }

    await this.usersService.updatePassword(user.id, dto.nuevaPassword);

    return {
      success: true,
      debeCambiarPassword: false,
      message: 'Tu contraseña personal ha sido actualizada. Ya puedes usar el sistema normalmente.',
    };
  }

  async obtenerMiPerfil(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }
    const proyectoInfo = await this.usersService.getProyectoAsignadoInfo(user);
    const zonaRows: { zona_residencia: string }[] = await this.dataSource.query(
      'SELECT zona_residencia FROM postulaciones WHERE user_id = $1 ORDER BY id DESC LIMIT 1',
      [userId],
    );

    return {
      id: user.id,
      tipoDocumento: user.tipoDocumento,
      ci: user.ci,
      ciComplemento: user.ciComplemento ?? '',
      ciExpedido: user.ciExpedido ?? '',
      email: user.email,
      rol: user.rol,
      nombres: user.nombres,
      primerApellido: user.primerApellido,
      segundoApellido: user.segundoApellido ?? '',
      telefono: user.telefono ?? '',
      zonaResidencia: zonaRows[0]?.zona_residencia ?? '',
      carrera: user.carrera ?? '',
      cargo: user.cargo ?? '',
      debeCambiarPassword: Boolean(user.debeCambiarPassword),
      ...proyectoInfo,
    };
  }

  async actualizarMiPerfil(userId: number, dto: UpdatePerfilDto) {
    const actualizado = await this.usersService.updatePerfil(userId, dto);
    const proyectoInfo = await this.usersService.getProyectoAsignadoInfo(actualizado);

    if (dto.zonaResidencia !== undefined && dto.zonaResidencia.trim()) {
      await this.dataSource.query(
        `UPDATE postulaciones
         SET zona_residencia = $1
         WHERE id = (
           SELECT id FROM postulaciones WHERE user_id = $2 ORDER BY id DESC LIMIT 1
         )`,
        [dto.zonaResidencia.trim(), userId],
      );
    }

    return {
      success: true,
      message: 'Datos personales actualizados correctamente.',
      user: {
        id: actualizado.id,
        ci: actualizado.ci,
        email: actualizado.email,
        rol: actualizado.rol,
        nombres: actualizado.nombres,
        primerApellido: actualizado.primerApellido,
        segundoApellido: actualizado.segundoApellido ?? '',
        carrera: actualizado.carrera ?? '',
        telefono: actualizado.telefono ?? '',
        zonaResidencia: dto.zonaResidencia?.trim() ?? '',
        debeCambiarPassword: Boolean(actualizado.debeCambiarPassword),
        ...proyectoInfo,
      },
    };
  }

  async cambiarPassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    const coincideActual = await bcrypt.compare(dto.passwordActual, user.passwordHash);
    if (!coincideActual) {
      throw new BadRequestException('La contraseña anterior no es correcta.');
    }

    if (dto.nuevaPassword !== dto.confirmacionPassword) {
      throw new BadRequestException('Las dos nuevas contraseñas no coinciden.');
    }

    if (dto.passwordActual === dto.nuevaPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser diferente a tu contraseña anterior.',
      );
    }

    await this.usersService.updatePassword(user.id, dto.nuevaPassword);

    return {
      success: true,
      debeCambiarPassword: false,
      message: 'Contraseña actualizada correctamente.',
    };
  }

  async register(registerDto: RegisterDto) {
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(registerDto.password, salt);

    const newUser = await this.usersService.create({
      ci: registerDto.ci,
      email: registerDto.email,
      passwordHash,
      nombres: registerDto.nombres,
      primerApellido: registerDto.primerApellido,
      segundoApellido: registerDto.segundoApellido,
      rol: registerDto.rol || Role.POSTULANTE,
      telefono: registerDto.telefono,
      carrera: registerDto.carrera,
      activo: true,
    });

    const payload = {
      sub: newUser.id,
      email: newUser.email,
      rol: newUser.rol,
      nombres: `${newUser.nombres} ${newUser.primerApellido}`,
      ci: newUser.ci,
    };

    const token = this.jwtService.sign(payload);

    return {
      accessToken: token,
      user: {
        id: newUser.id,
        ci: newUser.ci,
        email: newUser.email,
        rol: newUser.rol,
        nombres: newUser.nombres,
        primerApellido: newUser.primerApellido,
        carrera: newUser.carrera,
      },
    };
  }

  /**
   * Verifica si el usuario quedó marcado como No Apto en su última postulación
   * (descartado tras postular, No Apto en entrevista o Rechazado en psicología).
   */
  private async esPostulanteNoApto(userId: number, rol: Role): Promise<boolean> {
    if (
      rol !== Role.POSTULANTE &&
      (rol as string) !== 'INTERESADO' &&
      rol !== Role.VOLUNTARIO
    ) {
      return false;
    }

    const rows: { no_apto: boolean }[] = await this.dataSource.query(
      `SELECT (
         p.estado_postulacion::text = 'DESCARTADO'
         OR EXISTS (
           SELECT 1
             FROM entrevistas e
            WHERE e.postulacion_id = p.id
              AND e.ficha_finalizada_en IS NOT NULL
              AND e.dictamen::text = 'NO_RECOMENDADO'
         )
         OR EXISTS (
           SELECT 1
             FROM evaluaciones_psicologicas ep
            WHERE ep.postulacion_id = p.id
              AND ep.dictamen::text = 'NO_HABILITADO'
         )
       ) AS no_apto
       FROM postulaciones p
       WHERE p.user_id = $1
       ORDER BY p.id DESC
       LIMIT 1`,
      [userId],
    );

    return Boolean(rows[0]?.no_apto);
  }
}
