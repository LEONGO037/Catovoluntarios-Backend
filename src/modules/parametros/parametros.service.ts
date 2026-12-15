import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ParametroSistemaEntity } from './entities/parametro-sistema.entity';

export interface DefinicionParametro {
  clave: string;
  etiqueta: string;
  categoria: 'CERTIFICADOS' | 'PASAJES' | 'DOCUMENTOS' | 'PORTAL' | 'ASISTENCIA';
  valorPorDefecto: string;
  descripcion: string;
  publico: boolean;
}

export const DEFINICIONES_PARAMETROS: DefinicionParametro[] = [
  {
    clave: 'certificado.firmante_nombre',
    etiqueta: 'Nombre del firmante del certificado oficial',
    categoria: 'CERTIFICADOS',
    valorPorDefecto: 'Fr. Armando Roberto Sejas Escalera OCD',
    descripcion: 'Nombre completo que aparece al pie del certificado oficial de Pastoral.',
    publico: false,
  },
  {
    clave: 'certificado.firmante_cargo',
    etiqueta: 'Cargo del firmante del certificado oficial',
    categoria: 'CERTIFICADOS',
    valorPorDefecto: 'Director Pastoral de Sede La Paz',
    descripcion: 'Cargo institucional debajo de la firma del certificado oficial.',
    publico: false,
  },
  {
    clave: 'pasajes.entrega_nombre',
    etiqueta: 'Responsable de entrega en planillas de pasajes',
    categoria: 'PASAJES',
    valorPorDefecto: 'Lic. Andrea Moscoso Riveros',
    descripcion: 'Nombre impreso en el bloque "ENTREGUÉ CONFORME" de la planilla macro.',
    publico: false,
  },
  {
    clave: 'pasajes.entrega_cargo',
    etiqueta: 'Cargo del responsable en planillas de pasajes',
    categoria: 'PASAJES',
    valorPorDefecto: 'Coordinadora de Interacción Social — Pastoral UCB',
    descripcion: 'Cargo impreso junto al responsable de entrega en la planilla macro.',
    publico: false,
  },
  {
    clave: 'documentos.modelo_carta_menores_url',
    etiqueta: 'URL plantilla carta de autorización de menores',
    categoria: 'DOCUMENTOS',
    valorPorDefecto: '/docs/plantillas/Modelo_Oficial_Autorizacion_Padres_Pastoral_UCB.pdf',
    descripcion: 'Ruta o enlace público del modelo oficial de autorización paterna.',
    publico: true,
  },
  {
    clave: 'documentos.modelo_carta_menores_nombre',
    etiqueta: 'Nombre de archivo carta de autorización de menores',
    categoria: 'DOCUMENTOS',
    valorPorDefecto: 'Modelo_Oficial_Autorizacion_Padres_Pastoral_UCB.pdf',
    descripcion: 'Nombre sugerido al descargar el modelo de carta para menores.',
    publico: true,
  },
  {
    clave: 'documentos.carta_compromiso_url',
    etiqueta: 'URL plantilla carta de compromiso de voluntariado',
    categoria: 'DOCUMENTOS',
    valorPorDefecto: '/docs/plantillas/Compromiso_Catovoluntario_Pastoral_UCB_2_2026.pdf',
    descripcion: 'Ruta o enlace público del modelo oficial de carta de compromiso.',
    publico: true,
  },
  {
    clave: 'postulacion.whatsapp_grupo_url',
    etiqueta: 'Enlace al grupo de WhatsApp de postulantes',
    categoria: 'PORTAL',
    valorPorDefecto: 'https://chat.whatsapp.com/CatovoluntariosPostulantes',
    descripcion: 'Se muestra en el modal de confirmación tras registrar una postulación.',
    publico: true,
  },
  {
    clave: 'portal.contacto_correo',
    etiqueta: 'Correo oficial de contacto Pastoral UCB',
    categoria: 'PORTAL',
    valorPorDefecto: 'pastoral.lapaz@ucb.edu.bo',
    descripcion: 'Correo de contacto mostrado en el portal público y pie de página.',
    publico: true,
  },
  {
    clave: 'portal.contacto_telefono',
    etiqueta: 'Teléfono / WhatsApp oficial Pastoral UCB',
    categoria: 'PORTAL',
    valorPorDefecto: '+591 71523489',
    descripcion: 'Número de atención mostrado en el portal público y mensajes de cierre.',
    publico: true,
  },
  {
    clave: 'portal.contacto_direccion',
    etiqueta: 'Dirección física de Pastoral UCB',
    categoria: 'PORTAL',
    valorPorDefecto: 'Campus UCB Tupuraya / Calle 2 de Obrajes, Edificio Pastoral',
    descripcion: 'Ubicación de oficina mostrada en el portal público.',
    publico: true,
  },
  {
    clave: 'asistencia.meta_semanal_horas',
    etiqueta: 'Meta semanal de horas del voluntario',
    categoria: 'ASISTENCIA',
    valorPorDefecto: '4',
    descripcion: 'Cantidad de horas semanales esperadas en el portal del Catovoluntario.',
    publico: false,
  },
];

const MAPA_DEFINICIONES = new Map(
  DEFINICIONES_PARAMETROS.map((d) => [d.clave, d]),
);

/** Lectura y escritura de parámetros del sistema (tabla parametros_sistema). */
@Injectable()
export class ParametrosService {
  constructor(
    @InjectRepository(ParametroSistemaEntity)
    private readonly parametros: Repository<ParametroSistemaEntity>,
  ) {}

  /** Valor de la clave, o `porDefecto` si no está configurada. */
  async obtener(
    clave: string,
    porDefecto: string | null = null,
  ): Promise<string | null> {
    const fila = await this.parametros.findOne({ where: { clave } });
    return fila?.valor ?? MAPA_DEFINICIONES.get(clave)?.valorPorDefecto ?? porDefecto;
  }

  listar(): Promise<ParametroSistemaEntity[]> {
    return this.parametros.find({ order: { clave: 'ASC' } });
  }

  async listarConfiguracion() {
    const guardados = await this.listar();
    const porClave = new Map(guardados.map((g) => [g.clave, g]));
    return DEFINICIONES_PARAMETROS.map((def) => {
      const fila = porClave.get(def.clave);
      return {
        clave: def.clave,
        etiqueta: def.etiqueta,
        categoria: def.categoria,
        descripcion: fila?.descripcion ?? def.descripcion,
        valor: fila?.valor ?? def.valorPorDefecto,
        valorPorDefecto: def.valorPorDefecto,
        publico: def.publico,
        updatedAt: fila?.updatedAt ?? null,
      };
    });
  }

  async obtenerPublicos(): Promise<Record<string, string>> {
    const guardados = await this.listar();
    const porClave = new Map(guardados.map((g) => [g.clave, g.valor]));
    const resultado: Record<string, string> = {};
    for (const def of DEFINICIONES_PARAMETROS) {
      if (def.publico) {
        resultado[def.clave] = porClave.get(def.clave) ?? def.valorPorDefecto;
      }
    }
    return resultado;
  }

  async guardar(
    clave: string,
    valor: string,
    usuarioId: number | null,
    descripcion?: string,
  ): Promise<ParametroSistemaEntity> {
    if (!MAPA_DEFINICIONES.has(clave)) {
      throw new BadRequestException(`Parámetro de sistema no permitido: ${clave}`);
    }
    const valorLimpio = valor.trim();
    if (!valorLimpio) {
      throw new BadRequestException(`El parámetro ${clave} no puede estar vacío.`);
    }
    const def = MAPA_DEFINICIONES.get(clave)!;
    await this.parametros.upsert(
      {
        clave,
        valor: valorLimpio,
        actualizadoPorId: usuarioId,
        descripcion: descripcion ?? def.descripcion,
      },
      ['clave'],
    );
    return this.parametros.findOneOrFail({ where: { clave } });
  }

  async guardarLote(
    items: { clave: string; valor: string }[],
    usuarioId: number | null,
  ) {
    if (!Array.isArray(items) || items.length === 0) {
      throw new BadRequestException('Envía al menos un parámetro para actualizar.');
    }
    for (const item of items) {
      await this.guardar(item.clave, item.valor, usuarioId);
    }
    return this.listarConfiguracion();
  }
}
