import { IsString, Matches, MinLength } from 'class-validator';
import {
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_POLICY_REGEX,
} from '../../../common/validators/password-policy';

export class ChangeInitialPasswordDto {
  @IsString()
  @MinLength(1, { message: 'Debes ingresar tu contraseña temporal actual.' })
  passwordActual: string;

  @IsString()
  @Matches(PASSWORD_POLICY_REGEX, { message: PASSWORD_POLICY_MESSAGE })
  nuevaPassword: string;
}
