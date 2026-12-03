import { IsString, Matches, MinLength } from 'class-validator';
import {
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_POLICY_REGEX,
} from '../../../common/validators/password-policy';

export class ChangePasswordDto {
  @IsString()
  @MinLength(1, { message: 'Debes ingresar tu contraseña actual.' })
  passwordActual: string;

  @IsString()
  @Matches(PASSWORD_POLICY_REGEX, { message: PASSWORD_POLICY_MESSAGE })
  nuevaPassword: string;

  @IsString()
  @MinLength(1, { message: 'Debes confirmar tu nueva contraseña.' })
  confirmacionPassword: string;
}
