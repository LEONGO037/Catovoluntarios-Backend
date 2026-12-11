import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Role } from '../../../common/enums/role.enum';
import { UsersService } from '../../users/users.service';

export interface JwtPayload {
  sub: number;
  email: string;
  rol: Role;
  nombres: string;
  ci: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:
        configService.get<string>('JWT_SECRET') ||
        'super_secret_catovoluntarios_jwt_key_ucb_2026',
    });
  }

  async validate(payload: JwtPayload) {
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('Token de acceso inválido o expirado');
    }
    const user = await this.usersService.findById(payload.sub);
    if (
      !user ||
      !user.activo ||
      user.rol === Role.POSTULANTE ||
      (user.rol as string) === 'INTERESADO'
    ) {
      throw new UnauthorizedException('Tu cuenta no tiene acceso habilitado al sistema');
    }
    return {
      id: user.id,
      email: user.email,
      rol: user.rol,
      nombres: `${user.nombres} ${user.primerApellido}`,
      ci: user.ci,
    };
  }
}
