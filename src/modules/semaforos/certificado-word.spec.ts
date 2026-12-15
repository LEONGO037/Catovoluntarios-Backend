import JSZip from 'jszip';
import { crearCertificadoWord, DatosCertificadoWord } from './certificado-word';

const datos: DatosCertificadoWord = {
  nombreCompleto: 'María López & Pérez',
  ci: '123456 LP',
  carrera: 'Ingeniería',
  semestre: '2/2026',
  proyectoReceptor: 'Hogar <San José>',
  horasCumplidas: 66.27,
  nivelTexto: 'CATOVOLUNTARIO/A SUPER PRO',
  periodoTexto: 'durante las gestiones 1/2025, 2/2026',
  ambitos: [
    {
      proyecto: 'Hogar <San José>',
      gestiones: ['1/2025', '2/2026'],
      actividades: 'Acompañamiento educativo y talleres recreativos',
    },
  ],
  fechaEmision: '14 de diciembre de 2026',
  firmanteNombre: 'Fr. Armando Roberto Sejas Escalera OCD',
  firmanteCargo: 'Director Pastoral de Sede La Paz',
};

describe('Certificado Word', () => {
  it('genera un DOCX oficial vertical con los 4 logos, borde de diploma, consolidado histórico y firma', async () => {
    const zip = await JSZip.loadAsync(await crearCertificadoWord(datos));
    const xml = await zip.file('word/document.xml')!.async('string');

    expect(xml).toContain('EL SUSCRITO DIRECTOR DE PASTORAL DE SEDE LA PAZ');
    expect(xml).toContain('CERTIFICA:');
    expect(xml).toContain('María López &amp; Pérez');
    expect(xml).toContain('Hogar &lt;San José&gt;');
    expect(xml).toContain('66 horas con 16 minutos');
    expect(xml).toContain('CATOVOLUNTARIO/A SUPER PRO');
    expect(xml).toContain('Acompañamiento educativo y talleres recreativos');
    expect(xml).toContain('14 de diciembre de 2026');
    expect(xml).toContain('Fr. Armando Roberto Sejas Escalera OCD');
    expect(xml).toContain('Director Pastoral de Sede La Paz');
    expect(xml).toContain('w:pgBorders');
    expect(xml).toMatch(/<w:pgSz[^>]*w:orient="portrait"/);
    expect(xml).toContain('w:val="double"');
    expect(xml).not.toContain('Pbro. Lic. Coordinador');
    expect(xml).not.toContain('Reconocimiento / Distinción Especial:');

    const mediaFiles = Object.keys(zip.files).filter((f) => f.startsWith('word/media/'));
    expect(mediaFiles).toHaveLength(4);
  });

  it('incluye bloque de Catolíder y distinción cuando corresponden', async () => {
    const zip = await JSZip.loadAsync(
      await crearCertificadoWord({
        ...datos,
        gestionesCatolider: ['2/2025', '2/2026'],
        distincionPremio: 'Servicio destacado',
      }),
    );
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('CATOLÍDER');
    expect(xml).toContain('2/2025, 2/2026');
    expect(xml).toContain('Gestión, visita y difusión de proyectos receptores.');
    expect(xml).toContain('Reconocimiento / Distinción Especial: Servicio destacado');
  });
});
