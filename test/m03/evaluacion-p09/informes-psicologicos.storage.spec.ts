import { NotFoundException } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { InformesPsicologicosStorage } from '../../../src/modules/entrevistas/almacenamiento/informes-psicologicos.storage';

/** Usa una carpeta temporal como process.cwd() para no tocar ./uploads del proyecto. */
describe('InformesPsicologicosStorage — almacenamiento privado (unitarias, disco temporal)', () => {
  let raiz: string;
  let almacenamiento: InformesPsicologicosStorage;

  beforeEach(async () => {
    raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'm03-informes-'));
    jest.spyOn(process, 'cwd').mockReturnValue(raiz);
    almacenamiento = new InformesPsicologicosStorage();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await fs.rm(raiz, { recursive: true, force: true });
  });

  it('guarda en ./uploads-private con un nombre aleatorio (sin el CI) y lo vuelve a leer', async () => {
    const referencia = await almacenamiento.guardar(
      10,
      'docx',
      Buffer.from('contenido'),
    );

    expect(referencia).toMatch(
      /^privado-m03:psicologia\/10\/[0-9a-f-]{36}\.docx$/,
    );
    const ruta = path.join(
      raiz,
      'uploads-private',
      referencia.slice('privado-m03:'.length),
    );
    await expect(fs.readFile(ruta, 'utf8')).resolves.toBe('contenido');
    await expect(fs.access(path.join(raiz, 'uploads'))).rejects.toThrow();

    const leido = await almacenamiento.leer(referencia);
    expect(leido).toEqual({ contenido: Buffer.from('contenido'), referencia });
  });

  it('mueve un informe antiguo de ./uploads (público) a ./uploads-private al leerlo', async () => {
    const publico = path.join(
      raiz,
      'uploads',
      'psicologia',
      '1',
      'Informe_Psicologico_1.pdf',
    );
    await fs.mkdir(path.dirname(publico), { recursive: true });
    await fs.writeFile(publico, '%PDF-antiguo');

    const leido = await almacenamiento.leer(
      'local:psicologia/1/Informe_Psicologico_1.pdf',
    );

    expect(leido.contenido.toString()).toBe('%PDF-antiguo');
    expect(leido.referencia).toBe(
      'privado-m03:psicologia-legado/psicologia/1/Informe_Psicologico_1.pdf',
    );
    await expect(fs.access(publico)).rejects.toThrow();
    // Una segunda lectura con la referencia antigua lo encuentra ya en privado.
    await expect(
      almacenamiento.leer('local:psicologia/1/Informe_Psicologico_1.pdf'),
    ).resolves.toMatchObject({
      referencia: leido.referencia,
    });
  });

  it('al reemplazar un informe antiguo no lo borra: lo saca de la carpeta pública', async () => {
    const publico = path.join(raiz, 'uploads', 'psicologia', '1', 'viejo.pdf');
    await fs.mkdir(path.dirname(publico), { recursive: true });
    await fs.writeFile(publico, '%PDF-');

    await almacenamiento.eliminar('local:psicologia/1/viejo.pdf');

    await expect(fs.access(publico)).rejects.toThrow();
    await expect(
      fs.access(
        path.join(
          raiz,
          'uploads-private',
          'psicologia-legado',
          'psicologia',
          '1',
          'viejo.pdf',
        ),
      ),
    ).resolves.toBeUndefined();
  });

  it('borra un informe privado reemplazado', async () => {
    const referencia = await almacenamiento.guardar(
      10,
      'pdf',
      Buffer.from('%PDF-'),
    );
    await almacenamiento.eliminar(referencia);
    await expect(almacenamiento.leer(referencia)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it.each([
    'privado-m03:../../etc/passwd',
    'local:../../etc/passwd',
    'r2:documentos/x.pdf',
  ])('rechaza la referencia %s', async (referencia) => {
    await expect(almacenamiento.leer(referencia)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
