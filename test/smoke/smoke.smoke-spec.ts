/**
 * SMOKE TEST — backend real + base de datos real (Supabase o local).
 *
 * Comprueba en pocos minutos que el sistema "enciende" de punta a punta:
 *  1. El servidor responde y la convocatoria pública funciona.
 *  2. Las 6 cuentas demo inician sesión con su rol y proyecto correctos.
 *  3. El control de acceso por rol (RBAC) permite y bloquea lo que debe.
 *  4. Los datos del flujo (gestión, proyectos, postulaciones, asignaciones) son coherentes.
 *  5. Reglas de negocio críticas: RF-07 (candado de campo) y RF-03 (máximo 6 materias).
 *  6. Ningún endpoint GET sin parámetros devuelve un error 5xx para ningún rol.
 *
 * No modifica datos: solo lee. Las dos únicas escrituras (RF-07 y RF-03) están
 * pensadas para ser rechazadas por la API antes de guardar nada.
 *
 * Requisitos:
 *  - Backend corriendo:          npm run start:dev   (o node dist/main)
 *  - Datos demo cargados:        node local-seed/seed-demo.js
 *  - Ejecutar:                   npm run test:smoke
 *
 * Variables opcionales:
 *  - SMOKE_BASE_URL     (por defecto http://localhost:3000/api)
 *  - SMOKE_CREDENTIALS  ruta al CREDENCIALES.md (por defecto local-seed/CREDENCIALES.md).
 *    Las contraseñas NUNCA se guardan en el repositorio: se leen de ese archivo local.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

const BASE = (
  process.env.SMOKE_BASE_URL ?? 'http://localhost:3000/api'
).replace(/\/$/, '');
const CRED_FILE =
  process.env.SMOKE_CREDENTIALS ??
  join(__dirname, '..', '..', 'local-seed', 'CREDENCIALES.md');

const PROYECTO_DEMO = 'Acompañamiento a Adultos Mayores (Demo)';
const PROYECTO_DEMO_2 = 'Apoyo Escolar Infantil (Demo)';
const GESTION = '2/2026';

type Cuenta = 'admin' | 'catolider' | 'vol1' | 'vol2' | 'vol3' | 'receptor';

const CUENTAS: Record<Cuenta, { email: string; rol: string }> = {
  admin: { email: 'administrador@gmail.com', rol: 'ADMIN_PASTORAL' },
  catolider: { email: 'catolider@gmail.com', rol: 'CATOLIDER' },
  vol1: { email: 'catovoluntario1@gmail.com', rol: 'VOLUNTARIO' },
  vol2: { email: 'catovoluntario2@gmail.com', rol: 'VOLUNTARIO' },
  vol3: { email: 'catovoluntario3@gmail.com', rol: 'VOLUNTARIO' },
  receptor: { email: 'receptor@gmail.com', rol: 'ENCARGADO_RECEPTOR' },
};

/** Lee las contraseñas de la tabla `| Rol | `correo` | `contraseña` |` del CREDENCIALES.md local. */
function leerPasswords(): Record<string, string> {
  if (!existsSync(CRED_FILE)) {
    throw new Error(
      `No se encontró ${CRED_FILE}. Carga los datos demo con "node local-seed/seed-demo.js" o define SMOKE_CREDENTIALS.`,
    );
  }
  const passwords: Record<string, string> = {};
  for (const linea of readFileSync(CRED_FILE, 'utf8').split('\n')) {
    const celdas = linea.split('|').map((c) => c.trim().replace(/^`|`$/g, ''));
    if (celdas.length >= 4 && celdas[2]?.includes('@'))
      passwords[celdas[2]] = celdas[3];
  }
  return passwords;
}

/** Forma mínima de las respuestas que el smoke test inspecciona. */
interface UsuarioLogin {
  email: string;
  rol: string;
  debeCambiarPassword: boolean;
  proyectoNombre?: string;
}
interface LoginBody {
  accessToken?: string;
  user?: UsuarioLogin;
}
interface ErrorBody {
  message?: unknown;
}
interface ResumenVoluntarioBody {
  asignacion: Record<string, unknown>;
}

interface Respuesta<T = Record<string, unknown>> {
  status: number;
  body: T;
}

async function api<T = Record<string, unknown>>(
  path: string,
  opts: { token?: string; method?: string; body?: unknown } = {},
): Promise<Respuesta<T>> {
  const res = await fetch(BASE + path, {
    method: opts.method ?? 'GET',
    headers: {
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.body !== undefined
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const texto = await res.text();
  let body: unknown = texto;
  try {
    body = JSON.parse(texto);
  } catch {
    /* respuesta no JSON (p. ej. Excel) */
  }
  return { status: res.status, body: body as T };
}

const mensaje = (r: Respuesta<ErrorBody>): string =>
  JSON.stringify(r.body?.message ?? r.body);

describe('Smoke test Catovoluntarios', () => {
  const tokens = {} as Record<Cuenta, string>;
  const usuarios = {} as Record<Cuenta, UsuarioLogin | undefined>;

  beforeAll(async () => {
    const passwords = leerPasswords();
    // Falla rápido y claro si el servidor no está corriendo.
    await fetch(BASE + '/gestiones/convocatoria-actual').catch(() => {
      throw new Error(
        `El backend no responde en ${BASE}. Inícialo con "npm run start:dev".`,
      );
    });
    for (const [clave, cuenta] of Object.entries(CUENTAS) as [
      Cuenta,
      (typeof CUENTAS)[Cuenta],
    ][]) {
      const r = await api<LoginBody>('/auth/login', {
        method: 'POST',
        body: { email: cuenta.email, password: passwords[cuenta.email] },
      });
      tokens[clave] = r.body?.accessToken ?? '';
      usuarios[clave] = r.body?.user;
    }
  });

  // ---------------------------------------------------------------------------
  describe('1. Servidor y endpoints públicos', () => {
    it('la convocatoria actual está abierta para la gestión demo', async () => {
      const r = await api('/gestiones/convocatoria-actual');
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ abierta: true, codigo: GESTION });
    });

    it('el modelo de carta para menores es público', async () => {
      const r = await api<{ nombre: string }>(
        '/documentos/modelo-carta-menores',
      );
      expect(r.status).toBe(200);
      expect(r.body.nombre).toMatch(/\.pdf$/);
    });
  });

  // ---------------------------------------------------------------------------
  describe('2. Autenticación', () => {
    it.each(Object.keys(CUENTAS) as Cuenta[])(
      '%s inicia sesión con su rol y proyecto',
      (clave) => {
        expect(tokens[clave]).not.toBe('');
        expect(usuarios[clave]).toMatchObject({
          email: CUENTAS[clave].email,
          rol: CUENTAS[clave].rol,
          debeCambiarPassword: false,
        });
        if (clave !== 'admin')
          expect(usuarios[clave]?.proyectoNombre).toBe(PROYECTO_DEMO);
      },
    );

    it('rechaza una contraseña incorrecta', async () => {
      const r = await api('/auth/login', {
        method: 'POST',
        body: { email: CUENTAS.admin.email, password: 'contraseña-incorrecta' },
      });
      expect(r.status).toBe(401);
    });

    it('rechaza un endpoint protegido sin token', async () => {
      expect((await api('/auth/profile')).status).toBe(401);
    });

    it('rechaza un token falsificado', async () => {
      expect(
        (await api('/auth/profile', { token: 'token.falso.123' })).status,
      ).toBe(401);
    });
  });

  // ---------------------------------------------------------------------------
  describe('3. Control de acceso por rol', () => {
    const matriz: [Cuenta, string, 200 | 403][] = [
      ['admin', '/base-madre', 200],
      ['admin', '/gestiones', 200],
      ['admin', '/users/voluntarios-elegibles', 200],
      ['admin', '/pasajes/resumen', 200],
      ['admin', '/portal-voluntario/resumen', 403],
      ['catolider', '/postulaciones', 200],
      ['catolider', '/entrevistas/fichas', 200],
      ['catolider', '/asistencia/proyectos', 200],
      ['catolider', '/base-madre', 403],
      ['catolider', '/gestiones', 403],
      ['vol1', '/portal-voluntario/resumen', 200],
      ['vol1', '/documentos/mis-documentos', 200],
      ['vol1', '/asistencia/mis-registros', 200],
      ['vol1', '/postulaciones', 403],
      ['vol1', '/dashboard/metrics', 403],
      ['vol1', '/users', 403],
      ['receptor', '/asistencia/receptor', 200],
      ['receptor', '/certificados/fundacion/mi-proyecto', 200],
      ['receptor', '/semaforos/feedback-proyecto', 200],
      ['receptor', '/postulaciones', 403],
      ['receptor', '/base-madre', 403],
    ];
    it.each(matriz)('%s GET %s -> %i', async (cuenta, ruta, esperado) => {
      const r = await api(ruta, { token: tokens[cuenta] });
      expect(r.status).toBe(esperado);
    });
  });

  // ---------------------------------------------------------------------------
  describe('4. Datos del flujo', () => {
    it('la gestión activa es la demo', async () => {
      const r = await api('/gestiones/activa', { token: tokens.admin });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({
        codigo: GESTION,
        activo: true,
        convocatoriaActiva: true,
      });
    });

    it('existen los dos proyectos receptores demo', async () => {
      const r = await api<{ data: { nombre_proyecto: string }[] }>(
        '/proyectos',
        { token: tokens.admin },
      );
      expect(r.status).toBe(200);
      const nombres = r.body.data.map((p) => p.nombre_proyecto);
      expect(nombres).toEqual(
        expect.arrayContaining([PROYECTO_DEMO, PROYECTO_DEMO_2]),
      );
    });

    it('las postulaciones de los 3 voluntarios están en la bandeja', async () => {
      const r = await api<{ items: { codigoPostulacion: string }[] }>(
        '/postulaciones',
        { token: tokens.admin },
      );
      expect(r.status).toBe(200);
      const codigos = r.body.items.map((p) => p.codigoPostulacion);
      expect(codigos).toEqual(
        expect.arrayContaining([
          'POST-2026-D001',
          'POST-2026-D002',
          'POST-2026-D003',
        ]),
      );
    });

    it('voluntario 1 está habilitado en campo (póliza + inducción)', async () => {
      const r = await api<ResumenVoluntarioBody>('/portal-voluntario/resumen', {
        token: tokens.vol1,
      });
      expect(r.status).toBe(200);
      expect(r.body.asignacion).toMatchObject({
        semestre: GESTION,
        polizaValidada: true,
        induccionCompletada: true,
        habilitadoCampo: true,
      });
    });

    it('voluntario 3 está asignado pero bloqueado (trigger de habilitación)', async () => {
      const r = await api<ResumenVoluntarioBody>('/portal-voluntario/resumen', {
        token: tokens.vol3,
      });
      expect(r.status).toBe(200);
      expect(r.body.asignacion).toMatchObject({
        polizaValidada: false,
        induccionCompletada: false,
        habilitadoCampo: false,
      });
    });

    it('el encargado receptor ve su proyecto y sus 3 voluntarios', async () => {
      const r = await api<{
        proyecto: { nombre: string };
        voluntarios: unknown[];
      }>('/asistencia/receptor', { token: tokens.receptor });
      expect(r.status).toBe(200);
      expect(r.body.proyecto.nombre).toBe(PROYECTO_DEMO);
      expect(r.body.voluntarios).toHaveLength(3);
    });
  });

  // ---------------------------------------------------------------------------
  describe('5. Reglas de negocio críticas (sin guardar datos)', () => {
    it('RF-07: un voluntario no habilitado no puede registrar horas', async () => {
      const r = await api('/asistencia/marcar', {
        token: tokens.vol3,
        method: 'POST',
        body: {
          fecha: '2026-12-01',
          horaIngreso: '09:00',
          horaSalida: '13:00',
          tareasRealizadas: 'Smoke test: debe ser rechazado',
          tipoActividad: 'PRESENCIAL',
        },
      });
      expect(r.status).toBe(403);
      expect(mensaje(r)).toMatch(/bloqueadas/i);
    });

    it('RF-03: la postulación pública rechaza más de 6 materias', async () => {
      const r = await api('/postulaciones', {
        method: 'POST',
        body: {
          tipoRelacionUcb: 'Estudiante Regular',
          nombres: 'Smoke',
          primerApellido: 'Test',
          tipoDocumento: 'CI',
          ci: '99999999',
          fechaNacimiento: '2004-01-01',
          edad: 22,
          celular: '70099999',
          correoElectronico: 'smoke.test.rechazado@example.com',
          carrera: 'Ingeniería de Sistemas',
          zonaResidencia: 'Sopocachi',
          numeroMaterias: 7,
          actividadesExtracurriculares: 0,
          experienciaVoluntariadoPrevia: false,
          habilidadesDestacadas: ['Música'],
          conocimientoComputacion: true,
          tresPalabrasPersonalidad: ['Puntual', 'Alegre', 'Empático'],
          poblacionesInteres: ['Adultos mayores'],
          compromisoAceptado: true,
        },
      });
      expect(r.status).toBe(400);
      expect(mensaje(r)).toMatch(/6 materias/);
    });
  });

  // ---------------------------------------------------------------------------
  describe('6. Ningún endpoint GET devuelve 5xx', () => {
    const rutas = [
      '/asistencia/actividades-emergentes',
      '/asistencia/mis-registros',
      '/asistencia/proyectos',
      '/asistencia/receptor',
      '/auth/mi-perfil',
      '/auth/profile',
      '/base-madre',
      '/base-madre/ranking',
      '/certificados/fundacion',
      '/certificados/fundacion/mi-proyecto',
      '/certificados/lote',
      '/dashboard/cupos-proyectos',
      '/dashboard/metrics',
      '/dashboard/notificaciones-urgentes',
      '/dashboard/semaforo-operativo',
      '/documentos/bandeja-validacion',
      '/documentos/gestiones',
      '/documentos/induccion/participantes',
      '/documentos/induccion/proyectos',
      '/documentos/induccion/sesiones',
      '/documentos/mis-documentos',
      '/entrevistas/disponibilidad',
      '/entrevistas/fichas',
      '/entrevistas/mi-entrevista',
      '/entrevistas/postulantes-asignables',
      '/entrevistas/proyectos-receptores',
      '/gestiones',
      '/gestiones/activa',
      '/gestiones/opciones',
      '/instituciones',
      '/notificaciones',
      '/pasajes/resumen',
      '/portal-voluntario/actividades-emergentes',
      '/portal-voluntario/mi-planilla',
      '/portal-voluntario/mi-planilla/excel',
      '/portal-voluntario/mis-pasajes',
      '/portal-voluntario/resumen',
      '/postulaciones',
      '/postulaciones/kpis',
      '/proyectos',
      '/proyectos/reutilizables',
      '/psicologia/dias',
      '/psicologia/evaluaciones',
      '/psicologia/postulantes',
      '/semaforos/certificados/solicitudes',
      '/semaforos/feedback-proyecto',
      '/semaforos/feedback-proyectos',
      '/semaforos/mis-certificados',
      '/semaforos/podio/postulaciones',
      '/semaforos/resumen-mes',
      '/ubicacion/disponibles',
      '/ubicacion/notificaciones',
      '/ubicacion/postulantes-admitidos',
      '/ubicacion/reasignaciones/historial',
      '/users',
      '/users/catolideres-vigentes',
      '/users/profile',
      '/users/voluntarios-elegibles',
    ];
    // 6 peticiones en paralelo: contra una BD remota (Supabase) en serie tardaría más de un minuto por rol.
    const CONCURRENCIA = 6;
    it.each(['admin', 'catolider', 'vol1', 'receptor'] as Cuenta[])(
      'rol %s',
      async (cuenta) => {
        const fallos: string[] = [];
        const pendientes = [...rutas];
        const trabajador = async () => {
          for (let ruta = pendientes.shift(); ruta; ruta = pendientes.shift()) {
            const r = await api(ruta, { token: tokens[cuenta] });
            if (r.status >= 500)
              fallos.push(`${r.status} ${ruta} ${mensaje(r).slice(0, 120)}`);
          }
        };
        await Promise.all(Array.from({ length: CONCURRENCIA }, trabajador));
        expect(fallos).toEqual([]);
      },
      180_000,
    );
  });
});
