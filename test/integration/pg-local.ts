/**
 * Servidor PostgreSQL desechable para las pruebas de integración.
 *
 * Crea un clúster nuevo en una carpeta temporal (initdb), lo levanta en un puerto
 * propio, carga src/database/final-design/ y, al terminar, lo detiene y BORRA la
 * carpeta completa: no queda ningún dato de prueba en la máquina ni en Supabase.
 *
 * Variables opcionales:
 *  - PG_BIN       carpeta con initdb/pg_ctl/psql (por defecto: `pg_config --bindir`
 *                 o /Library/PostgreSQL/17/bin)
 *  - IT_PG_PORT   puerto del servidor de pruebas (por defecto 54329)
 */
import { execFileSync } from 'child_process';
import { existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export const IT_PORT = Number(process.env.IT_PG_PORT ?? 54329);
export const IT_DB = 'catovoluntarios_integracion';
export const IT_DIR = join(tmpdir(), `catovoluntarios-it-${IT_PORT}`);
const DESIGN_DIR = join(
  __dirname,
  '..',
  '..',
  'src',
  'database',
  'final-design',
);

function pgBin(): string {
  if (process.env.PG_BIN) return process.env.PG_BIN;
  try {
    return execFileSync('pg_config', ['--bindir'], { encoding: 'utf8' }).trim();
  } catch {
    return '/Library/PostgreSQL/17/bin';
  }
}

function run(cmd: string, args: string[]): string {
  return execFileSync(join(pgBin(), cmd), args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function psql(sqlOrFile: { sql?: string; file?: string }): string {
  const args = [
    '-h',
    'localhost',
    '-p',
    String(IT_PORT),
    '-U',
    'postgres',
    '-d',
    IT_DB,
    '-v',
    'ON_ERROR_STOP=1',
    '-qtA',
  ];
  if (sqlOrFile.file) args.push('-f', sqlOrFile.file);
  if (sqlOrFile.sql) args.push('-c', sqlOrFile.sql);
  return run('psql', args);
}

export function detener(): void {
  if (existsSync(join(IT_DIR, 'postmaster.pid'))) {
    run('pg_ctl', ['-D', IT_DIR, '-m', 'fast', '-w', 'stop']);
  }
  execFileSync('rm', ['-rf', IT_DIR]);
}

export function iniciar(): void {
  detener(); // restos de una ejecución interrumpida
  run('initdb', [
    '-D',
    IT_DIR,
    '-U',
    'postgres',
    '-A',
    'trust',
    '-E',
    'UTF8',
    '--no-locale',
  ]);
  run('pg_ctl', [
    '-D',
    IT_DIR,
    '-o',
    `-p ${IT_PORT} -k ${IT_DIR} -c listen_addresses=localhost`,
    '-l',
    join(IT_DIR, 'server.log'),
    '-w',
    'start',
  ]);
  run('createdb', [
    '-h',
    'localhost',
    '-p',
    String(IT_PORT),
    '-U',
    'postgres',
    IT_DB,
  ]);
  psql({ file: join(DESIGN_DIR, 'DatabaseFinalDesign.sql') });
  psql({ file: join(DESIGN_DIR, 'MarcarMigracionesAplicadas.sql') });
}
