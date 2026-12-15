import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private resend: Resend | null = null;
  private readonly fromEmail: string;
  private readonly frontendUrl: string;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('RESEND_API_KEY');
    this.fromEmail =
      this.configService.get<string>('RESEND_FROM_EMAIL') ||
      'Catovoluntarios UCB <onboarding@resend.dev>';
    this.frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5173';

    if (apiKey && apiKey !== 're_tu_api_key_aqui' && apiKey.startsWith('re_')) {
      this.resend = new Resend(apiKey);
      this.logger.log('📧 Servicio Resend inicializado correctamente con API Key.');
    } else if (this.configService.get<string>('NODE_ENV') === 'production') {
      this.logger.error(
        '❌ RESEND_API_KEY no configurada en producción. El envío de correos fallará hasta configurarla.',
      );
    } else {
      this.logger.warn(
        '⚠️ RESEND_API_KEY no configurada o en modo local. Los correos se simularán en los logs de consola.',
      );
    }
  }

  private manejarModoSinResend(
    contexto: string,
    destinatario: string,
    detalles: string[] = [],
  ): boolean {
    if (this.configService.get<string>('NODE_ENV') === 'production') {
      this.logger.error(
        `No se pudo enviar "${contexto}" a [${destinatario}]: RESEND_API_KEY no configurada en producción.`,
      );
      throw new ServiceUnavailableException(
        'El servicio de correo electrónico no está configurado en producción.',
      );
    }
    this.logger.log('----------------------------------------------------');
    this.logger.log(`[SIMULACIÓN RESEND] ${contexto} a: ${destinatario}`);
    for (const detalle of detalles) {
      this.logger.log(`[SIMULACIÓN RESEND] ${detalle}`);
    }
    this.logger.log('----------------------------------------------------');
    return true;
  }

  async sendPasswordResetEmail(
    email: string,
    nombres: string,
    resetToken: string,
  ): Promise<boolean> {
    const resetUrl = `${this.frontendUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Recuperación de Contraseña — Catovoluntarios UCB</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F4F7FA; margin: 0; padding: 24px; color: #1E293B; }
    .container { max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0, 64, 119, 0.08); border: 1px solid #DCE4EE; }
    .header { background-color: #004077; padding: 32px 24px; text-align: center; }
    .logo-badge { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 900; font-size: 18px; padding: 6px 14px; border-radius: 8px; margin-bottom: 8px; }
    .header h1 { color: #FFFFFF; font-size: 20px; margin: 0; font-weight: 800; letter-spacing: 0.5px; }
    .header p { color: #DBEAFE; font-size: 12px; margin: 4px 0 0; }
    .content { padding: 32px 24px; }
    .greeting { font-size: 16px; font-weight: 700; color: #004077; margin-bottom: 12px; }
    .text { font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 24px; }
    .btn-container { text-align: center; margin: 32px 0; }
    .btn-reset { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 800; text-decoration: none; padding: 14px 28px; border-radius: 10px; font-size: 15px; box-shadow: 0 2px 6px rgba(255, 204, 0, 0.4); }
    .alert-box { background-color: #FEF3C7; border: 1px solid #F59E0B; border-radius: 10px; padding: 12px 16px; font-size: 12px; color: #92400E; margin-bottom: 24px; }
    .token-box { background-color: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; font-family: monospace; font-size: 12px; word-break: break-all; color: #475569; }
    .footer { background-color: #F8FAFC; padding: 20px 24px; text-align: center; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-badge">CATOVOLUNTARIOS</div>
      <h1>Pastoral Universitaria UCB</h1>
      <p>Regional La Paz — Sistema Web de Voluntariado</p>
    </div>
    
    <div class="content">
      <div class="greeting">Estimado/a ${nombres},</div>
      <p class="text">
        Hemos recibido una solicitud para restablecer la contraseña de acceso a tu cuenta en el Sistema de Catovoluntarios.
      </p>
      
      <div class="btn-container">
        <a href="${resetUrl}" target="_blank" class="btn-reset">
          Restablecer mi Contraseña
        </a>
      </div>
      
      <div class="alert-box">
        <strong>⚠️ Importante por seguridad:</strong> Este enlace tiene una validez estricta de <strong>15 minutos</strong>. Si tú no realizaste esta solicitud, puedes ignorar este correo de forma segura; tu contraseña actual continuará protegida.
      </div>

      <p class="text" style="font-size: 12px; color: #64748B;">
        Si tienes problemas con el botón, copia y pega el siguiente enlace directo en tu navegador:
      </p>
      <div class="token-box">${resetUrl}</div>
    </div>
    
    <div class="footer">
      <p style="margin: 0 0 6px;">Universidad Católica Boliviana "San Pablo" — Regional La Paz</p>
      <p style="margin: 0;">Oficina de Pastoral Universitaria | Soporte: pastoral.lapaz@ucb.edu.bo</p>
    </div>
  </div>
</body>
</html>
    `;

    if (this.resend) {
      try {
        const result = await this.resend.emails.send({
          from: this.fromEmail,
          to: [email],
          subject: 'Recuperación de Contraseña — Catovoluntarios Pastoral UCB',
          html: htmlContent,
        });

        if (result.error) {
          this.logger.error(
            `Error devuelto por la API de Resend para [${email}]: ${JSON.stringify(result.error)}`,
          );
          return false;
        }

        this.logger.log(`✅ Correo de reseteo enviado con Resend a [${email}]. ID: ${result.data?.id}`);
        return true;
      } catch (error) {
        this.logger.error(`Error de red o excepción al llamar a Resend para [${email}]:`, error);
        return false;
      }
    } else {
      return this.manejarModoSinResend('Reseteo de contraseña', email, [
        `Enlace de reseteo: ${resetUrl}`,
        `Token temporal: ${resetToken}`,
      ]);
    }
  }

  async sendBienvenidaVoluntarioEmail(datos: {
    email: string;
    nombres: string;
    passwordTemporal: string;
    observado?: boolean;
  }): Promise<boolean> {
    const loginUrl = `${this.frontendUrl}/login`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>¡Bienvenido/a a Catovoluntarios UCB!</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F4F7FA; margin: 0; padding: 24px; color: #1E293B; }
    .container { max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 8px 24px rgba(0, 64, 119, 0.10); border: 1px solid #DCE4EE; }
    .header { background: linear-gradient(135deg, #004077 0%, #002B52 100%); padding: 36px 24px 28px; text-align: center; border-bottom: 4px solid #FFCC00; }
    .logo-badge { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 900; font-size: 13px; letter-spacing: 0.08em; padding: 6px 14px; border-radius: 999px; margin-bottom: 14px; }
    .welcome-wave { font-size: 42px; line-height: 1; margin-bottom: 10px; }
    .header h1 { color: #FFFFFF; font-size: 28px; margin: 0; font-weight: 900; letter-spacing: -0.02em; }
    .header p { color: #DBEAFE; font-size: 13px; margin: 6px 0 0; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 20px; font-weight: 800; color: #004077; margin-bottom: 12px; }
    .text { font-size: 15px; line-height: 1.65; color: #334155; margin-bottom: 18px; }
    .cred-box { background-color: #F8FAFC; border: 1px solid #CBD5E1; border-left: 4px solid #004077; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 14px; }
    .cred-row { margin: 8px 0; }
    .alert-box { background-color: #FEF9C3; border: 1px solid #FDE047; border-radius: 12px; padding: 14px 16px; font-size: 13px; color: #854D0E; margin-bottom: 24px; line-height: 1.5; }
    .btn-container { text-align: center; margin: 28px 0 12px; }
    .btn-login { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 800; text-decoration: none; padding: 15px 32px; border-radius: 12px; font-size: 15px; box-shadow: 0 4px 10px rgba(255, 204, 0, 0.35); }
    .footer { background-color: #F8FAFC; padding: 20px 24px; text-align: center; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-badge">CATOVOLUNTARIOS · PASTORAL UCB</div>
      <div class="welcome-wave">👋</div>
      <h1>¡BIENVENIDO/A!</h1>
      <p>Nos alegra muchísimo recibirte en nuestra familia de servicio solidario</p>
    </div>
    <div class="content">
      <div class="greeting">¡Hola, ${datos.nombres}! Qué alegría tenerte con nosotros</div>
      <p class="text">
        Tu proceso de admisión ha sido completado con éxito y tu cuenta oficial como <strong>Catovoluntario</strong> ya está habilitada. Desde hoy eres parte de una comunidad que transforma vidas desde el servicio, la empatía y la solidaridad.
      </p>
      <div class="cred-box">
        <div class="cred-row"><strong>Correo de acceso:</strong> ${datos.email}</div>
        <div class="cred-row"><strong>Contraseña temporal:</strong> <code>${datos.passwordTemporal}</code></div>
      </div>
      <div class="alert-box">
        <strong>Cambio obligatorio de contraseña:</strong> Por tu seguridad, al ingresar por primera vez el sistema te pedirá crear una contraseña personal nueva.
      </div>
      <div class="btn-container">
        <a href="${loginUrl}" target="_blank" class="btn-login">Ingresar a Catovoluntarios</a>
      </div>
    </div>
    <div class="footer">
      <p style="margin: 0 0 6px;">Universidad Católica Boliviana "San Pablo" — Regional La Paz</p>
      <p style="margin: 0;">Pastoral Universitaria | ¡Gracias por sumarte a servir!</p>
    </div>
  </div>
</body>
</html>
    `;

    if (this.resend) {
      try {
        const result = await this.resend.emails.send({
          from: this.fromEmail,
          to: [datos.email],
          subject: '👋 ¡Bienvenido/a a Catovoluntarios UCB! — Tus Credenciales de Acceso',
          html: htmlContent,
        });

        if (result.error) {
          this.logger.error(
            `Error devuelto por Resend en bienvenida a [${datos.email}]: ${JSON.stringify(result.error)}`,
          );
          return false;
        }

        this.logger.log(`✅ Correo de bienvenida enviado con Resend a [${datos.email}]. ID: ${result.data?.id}`);
        return true;
      } catch (error) {
        this.logger.error(`Error al enviar correo de bienvenida a [${datos.email}]:`, error);
        return false;
      }
    }

    return this.manejarModoSinResend('Bienvenida Catovoluntario', datos.email, [
      `Enlace de ingreso: ${loginUrl}`,
      'Contraseña temporal generada (requiere cambio al primer ingreso)',
    ]);
  }

  async sendBienvenidaEncargadoExternoEmail(datos: {
    email: string;
    nombres: string;
    cargo?: string;
    proyectoNombre: string;
    passwordTemporal: string;
  }): Promise<boolean> {
    const loginUrl = `${this.frontendUrl}/login`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>¡Bienvenido/a a Catovoluntarios UCB! — Encargado de Proyecto Receptor</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F4F7FA; margin: 0; padding: 24px; color: #1E293B; }
    .container { max-width: 580px; margin: 0 auto; background-color: #FFFFFF; border-radius: 20px; overflow: hidden; box-shadow: 0 8px 24px rgba(0, 64, 119, 0.10); border: 1px solid #DCE4EE; }
    .header { background: linear-gradient(135deg, #004077 0%, #002B52 100%); padding: 36px 24px 28px; text-align: center; border-bottom: 4px solid #FFCC00; }
    .logo-badge { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 900; font-size: 13px; letter-spacing: 0.08em; padding: 6px 14px; border-radius: 999px; margin-bottom: 14px; }
    .welcome-wave { font-size: 40px; line-height: 1; margin-bottom: 10px; }
    .header h1 { color: #FFFFFF; font-size: 26px; margin: 0; font-weight: 900; }
    .header p { color: #DBEAFE; font-size: 13px; margin: 6px 0 0; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 19px; font-weight: 800; color: #004077; margin-bottom: 12px; }
    .text { font-size: 15px; line-height: 1.65; color: #334155; margin-bottom: 18px; }
    .cred-box { background-color: #F8FAFC; border: 1px solid #CBD5E1; border-left: 4px solid #004077; border-radius: 12px; padding: 18px; margin: 20px 0; font-size: 14px; }
    .cred-row { margin: 8px 0; }
    .alert-box { background-color: #FEF9C3; border: 1px solid #FDE047; border-radius: 12px; padding: 14px 16px; font-size: 13px; color: #854D0E; margin-bottom: 24px; line-height: 1.5; }
    .btn-container { text-align: center; margin: 28px 0 12px; }
    .btn-login { display: inline-block; background-color: #FFCC00; color: #004077; font-weight: 800; text-decoration: none; padding: 15px 32px; border-radius: 12px; font-size: 15px; }
    .footer { background-color: #F8FAFC; padding: 20px 24px; text-align: center; border-top: 1px solid #E2E8F0; font-size: 11px; color: #64748B; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="logo-badge">CATOVOLUNTARIOS · PASTORAL UCB</div>
      <div class="welcome-wave">👋</div>
      <h1>¡BIENVENIDO/A!</h1>
      <p>Portal para Encargados de Proyectos Receptores</p>
    </div>
    <div class="content">
      <div class="greeting">Estimado/a ${datos.nombres},</div>
      <p class="text">
        Es un gusto darle la bienvenida. Se ha habilitado su cuenta como <strong>Encargado Externo</strong> del proyecto receptor <strong>${datos.proyectoNombre}</strong>${datos.cargo ? ` (${datos.cargo})` : ''} en el Sistema Web de Catovoluntarios.
      </p>
      <div class="cred-box">
        <div class="cred-row"><strong>Correo de acceso:</strong> ${datos.email}</div>
        <div class="cred-row"><strong>Contraseña temporal:</strong> <code>${datos.passwordTemporal}</code></div>
      </div>
      <div class="alert-box">
        <strong>Cambio obligatorio de contraseña:</strong> Por seguridad, el sistema le solicitará cambiar esta contraseña temporal por una nueva la primera vez que inicie sesión.
      </div>
      <div class="btn-container">
        <a href="${loginUrl}" target="_blank" class="btn-login">Ingresar al Sistema</a>
      </div>
    </div>
    <div class="footer">
      <p style="margin: 0 0 6px;">Universidad Católica Boliviana "San Pablo" — Regional La Paz</p>
      <p style="margin: 0;">Pastoral Universitaria UCB | ¡Gracias por caminar junto a nuestros voluntarios!</p>
    </div>
  </div>
</body>
</html>
    `;

    if (this.resend) {
      try {
        const result = await this.resend.emails.send({
          from: this.fromEmail,
          to: [datos.email],
          subject: `Credenciales de Acceso — Proyecto ${datos.proyectoNombre} | Catovoluntarios UCB`,
          html: htmlContent,
        });

        if (result.error) {
          this.logger.error(
            `Error devuelto por Resend en bienvenida a encargado externo [${datos.email}]: ${JSON.stringify(result.error)}`,
          );
          return false;
        }

        this.logger.log(`✅ Correo de credenciales enviado a encargado externo [${datos.email}]. ID: ${result.data?.id}`);
        return true;
      } catch (error) {
        this.logger.error(`Error al enviar correo a encargado externo [${datos.email}]:`, error);
        return false;
      }
    }

    return this.manejarModoSinResend('Bienvenida Encargado Externo', datos.email, [
      `Proyecto: ${datos.proyectoNombre}`,
      `Enlace de ingreso: ${loginUrl}`,
    ]);
  }
}
