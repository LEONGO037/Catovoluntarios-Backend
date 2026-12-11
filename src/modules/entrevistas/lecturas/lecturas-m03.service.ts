/**
 * Lecturas de solo lectura que M03 necesita sobre tablas de otros módulos
 * (usuarios, postulaciones, semestres, catolideres_semestre, proyectos_receptores).
 *
 * Se usan consultas SQL directas porque los servicios dueños todavía no ofrecen
 * lecturas por lote (postulantes o nombres por lista de ids) ni la resolución de
 * una gestión por código. M03 nunca escribe en estas tablas desde aquí.
 * (Antes vivía en src/simulados-m03/lecturas-externas.service.ts.)
 */
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

export interface PostulanteResumen {
  postulacionId: number;
  userId: number;
  codigoPostulacion: string;
  nombreCompleto: string;
  ci: string;
  carrera: string;
  edad: number;
  estadoPostulacion: string;
  /** Gestión de la postulación (postulaciones.semestre), p. ej. '2/2026'. */
  gestion: string;
}

export interface CatoliderActivo {
  userId: number;
  nombreCompleto: string;
}

export interface ProyectoReceptorOpcion {
  id: number;
  nombreProyecto: string;
}

export interface GestionResuelta {
  id: number;
  codigo: string;
}

/** Datos de la cuenta del postulante necesarios para el alta de Catovoluntario. */
export interface CuentaPostulante {
  userId: number;
  email: string;
  nombres: string;
  rol: string;
  credencialesEnviadasEn?: Date | null;
}

interface FilaPostulante {
  postulacion_id: number;
  user_id: number;
  codigo_postulacion: string;
  nombre_completo: string;
  ci: string;
  carrera: string;
  edad: number;
  estado_postulacion: string;
  gestion: string;
}

const SELECT_POSTULANTE = `
  SELECT p.id AS postulacion_id,
         p.user_id,
         p.codigo_postulacion,
         concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre_completo,
         u.ci,
         p.carrera,
         date_part('year', age(current_date, p.fecha_nacimiento))::int AS edad,
         p.estado_postulacion::text AS estado_postulacion,
         p.semestre AS gestion
    FROM postulaciones p
    JOIN usuarios u ON u.id = p.user_id
`;

const ESTADO_APTO_ENTREVISTA = 'APTO_ENTREVISTA';

function aPostulante(f: FilaPostulante): PostulanteResumen {
  return {
    postulacionId: f.postulacion_id,
    userId: f.user_id,
    codigoPostulacion: f.codigo_postulacion,
    nombreCompleto: f.nombre_completo,
    ci: f.ci,
    carrera: f.carrera,
    edad: f.edad,
    estadoPostulacion: f.estado_postulacion,
    gestion: f.gestion,
  };
}

@Injectable()
export class LecturasM03Service {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** Gestión por código ('2/2026') o, si no se indica, la gestión activa. */
  async resolverGestion(codigo?: string): Promise<GestionResuelta> {
    const filas: GestionResuelta[] = codigo
      ? await this.dataSource.query(
          `SELECT id, codigo FROM semestres WHERE codigo = $1 LIMIT 1`,
          [codigo],
        )
      : await this.dataSource.query(
          `SELECT id, codigo FROM semestres WHERE activo = TRUE ORDER BY fecha_inicio DESC LIMIT 1`,
        );
    if (filas.length === 0) {
      throw new NotFoundException(
        codigo
          ? `La gestión ${codigo} no existe`
          : 'No hay una gestión activa configurada',
      );
    }
    return { id: filas[0].id, codigo: filas[0].codigo };
  }

  /** Postulación del usuario en la gestión activa (para el rol Postulante). */
  async obtenerPostulacionActivaDeUsuario(
    userId: number,
  ): Promise<PostulanteResumen | null> {
    const gestion = await this.resolverGestion();
    const filas: FilaPostulante[] = await this.dataSource.query(
      `${SELECT_POSTULANTE} WHERE p.user_id = $1 AND p.semestre = $2 ORDER BY p.id DESC LIMIT 1`,
      [userId, gestion.codigo],
    );
    return filas.length > 0 ? aPostulante(filas[0]) : null;
  }

  async obtenerPostulante(postulacionId: number): Promise<PostulanteResumen> {
    const filas: FilaPostulante[] = await this.dataSource.query(
      `${SELECT_POSTULANTE} WHERE p.id = $1`,
      [postulacionId],
    );
    if (filas.length === 0) {
      throw new NotFoundException(`Postulación ${postulacionId} no encontrada`);
    }
    return aPostulante(filas[0]);
  }

  async obtenerPostulantes(
    postulacionIds: number[],
  ): Promise<Map<number, PostulanteResumen>> {
    const mapa = new Map<number, PostulanteResumen>();
    if (postulacionIds.length === 0) return mapa;
    const filas: FilaPostulante[] = await this.dataSource.query(
      `${SELECT_POSTULANTE} WHERE p.id = ANY($1::int[])`,
      [postulacionIds],
    );
    filas.forEach((f) => mapa.set(f.postulacion_id, aPostulante(f)));
    return mapa;
  }

  /** Postulaciones de la gestión habilitadas para entrevista (APTO_ENTREVISTA). */
  async listarPostulacionesAptas(
    gestion: string,
  ): Promise<PostulanteResumen[]> {
    const filas: FilaPostulante[] = await this.dataSource.query(
      `${SELECT_POSTULANTE}
        WHERE p.semestre = $1 AND p.estado_postulacion::text = $2
        ORDER BY u.primer_apellido, u.nombres, p.id`,
      [gestion, ESTADO_APTO_ENTREVISTA],
    );
    return filas.map(aPostulante);
  }

  /**
   * Entrevistadores de la gestión: Catolíderes de catolideres_semestre. Respaldo:
   * Catolíderes vigentes y, si no hay ninguno, Administración Pastoral.
   * Define la capacidad de cada franja de la agenda.
   */
  async listarCatoliderActivos(
    codigoGestion?: string,
  ): Promise<CatoliderActivo[]> {
    const gestion = await this.resolverGestion(codigoGestion);
    let filas: { user_id: number; nombre_completo: string }[] =
      await this.dataSource.query(
        `SELECT u.id AS user_id,
              concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre_completo
         FROM catolideres_semestre cs
         JOIN usuarios u ON u.id = cs.user_id
        WHERE cs.semestre_id = $1 AND cs.activo = TRUE
          AND u.activo = TRUE AND u.rol = 'CATOLIDER'
        ORDER BY u.id`,
        [gestion.id],
      );
    if (filas.length === 0) {
      filas = await this.dataSource.query(
        `SELECT u.id AS user_id,
                concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre_completo
           FROM usuarios u
          WHERE u.activo = TRUE AND (u.rol = 'CATOLIDER' OR u.es_catolider_vigente = TRUE)
          ORDER BY u.id`,
      );
    }
    if (filas.length === 0) {
      filas = await this.dataSource.query(
        `SELECT u.id AS user_id,
                concat_ws(' ', u.nombres, u.primer_apellido, u.segundo_apellido) AS nombre_completo
           FROM usuarios u
          WHERE u.activo = TRUE AND u.rol = 'ADMIN_PASTORAL'
          ORDER BY u.id`,
      );
    }
    return filas.map((f) => ({
      userId: f.user_id,
      nombreCompleto: f.nombre_completo,
    }));
  }

  async obtenerNombresUsuarios(ids: number[]): Promise<Map<number, string>> {
    const mapa = new Map<number, string>();
    if (ids.length === 0) return mapa;
    const filas: { id: number; nombre_completo: string }[] =
      await this.dataSource.query(
        `SELECT id, concat_ws(' ', nombres, primer_apellido, segundo_apellido) AS nombre_completo
         FROM usuarios WHERE id = ANY($1::int[])`,
        [ids],
      );
    filas.forEach((f) => mapa.set(f.id, f.nombre_completo));
    return mapa;
  }

  /** Proyectos Receptores activos de la gestión (selector "Proyecto Sugerido" de P-08). */
  async listarProyectosReceptores(
    gestion: string,
  ): Promise<ProyectoReceptorOpcion[]> {
    const filas: { id: number; nombre_proyecto: string }[] =
      await this.dataSource.query(
        `SELECT id, nombre_proyecto
         FROM proyectos_receptores
        WHERE activo = TRUE AND semestre = $1
        ORDER BY nombre_proyecto`,
        [gestion],
      );
    return filas.map((f) => ({ id: f.id, nombreProyecto: f.nombre_proyecto }));
  }

  /** Proyecto Receptor activo por id (sin filtrar gestión: las fichas antiguas lo conservan). */
  async obtenerProyectoReceptor(
    id: number,
  ): Promise<ProyectoReceptorOpcion | null> {
    const filas: { id: number; nombre_proyecto: string }[] =
      await this.dataSource.query(
        `SELECT id, nombre_proyecto FROM proyectos_receptores WHERE id = $1 AND activo = TRUE`,
        [id],
      );
    return filas.length > 0
      ? { id: filas[0].id, nombreProyecto: filas[0].nombre_proyecto }
      : null;
  }

  /** Nombres de proyectos por id (incluye inactivos), para el listado de fichas. */
  async obtenerNombresProyectos(ids: number[]): Promise<Map<number, string>> {
    const mapa = new Map<number, string>();
    if (ids.length === 0) return mapa;
    const filas: { id: number; nombre_proyecto: string }[] =
      await this.dataSource.query(
        `SELECT id, nombre_proyecto FROM proyectos_receptores WHERE id = ANY($1::int[])`,
        [ids],
      );
    filas.forEach((f) => mapa.set(f.id, f.nombre_proyecto));
    return mapa;
  }

  /** Teléfono de contacto por postulación (lista de citados en PDF). */
  async obtenerContactos(
    postulacionIds: number[],
  ): Promise<Map<number, string | null>> {
    const mapa = new Map<number, string | null>();
    if (postulacionIds.length === 0) return mapa;
    const filas: { postulacion_id: number; contacto: string | null }[] =
      await this.dataSource.query(
        `SELECT p.id AS postulacion_id, COALESCE(p.celular, u.telefono) AS contacto
         FROM postulaciones p
         JOIN usuarios u ON u.id = p.user_id
        WHERE p.id = ANY($1::int[])`,
        [postulacionIds],
      );
    filas.forEach((f) => mapa.set(f.postulacion_id, f.contacto));
    return mapa;
  }

  /** Cuenta (usuario) asociada a una postulación, para el alta de Catovoluntario. */
  async obtenerCuentaPostulante(
    postulacionId: number,
  ): Promise<CuentaPostulante> {
    const filas: {
      user_id: number;
      email: string;
      nombres: string;
      rol: string;
      credenciales_enviadas_en: Date | string | null;
    }[] = await this.dataSource.query(
      `SELECT u.id AS user_id, u.email, u.nombres, u.rol::text AS rol, u.credenciales_enviadas_en
           FROM postulaciones p
           JOIN usuarios u ON u.id = p.user_id
          WHERE p.id = $1`,
      [postulacionId],
    );
    if (filas.length === 0) {
      throw new NotFoundException(`Postulación ${postulacionId} no encontrada`);
    }
    const f = filas[0];
    return {
      userId: f.user_id,
      email: f.email,
      nombres: f.nombres,
      rol: f.rol,
      credencialesEnviadasEn: f.credenciales_enviadas_en
        ? new Date(f.credenciales_enviadas_en)
        : null,
    };
  }
}
