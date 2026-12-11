import JSZip from 'jszip';
import { crearCertificadoWord, DatosCertificadoWord } from './certificado-word';

const datos: DatosCertificadoWord = {
  nombreCompleto: 'María López & Pérez', ci: '123456 LP', carrera: 'Ingeniería',
  semestre: '2/2026', proyectoReceptor: 'Hogar <San José>', horasCumplidas: 42.5,
  fechaEmision: 'diciembre de 2026',
};

describe('Certificado Word', () => {
  it('genera un DOCX editable con datos, borde de diploma y dos firmas', async () => {
    const zip = await JSZip.loadAsync(await crearCertificadoWord(datos));
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml).toContain('MARÍA LÓPEZ &amp; PÉREZ');
    expect(xml).toContain('Hogar &lt;San José&gt;');
    expect(xml).toContain('42.5 HORAS CRONOLÓGICAS');
    expect(xml).toContain('Semestre 2/2026');
    expect(xml).toContain('diciembre de 2026');
    expect(xml).toContain('w:pgBorders');
    expect(xml).toMatch(/<w:pgSz[^>]*w:w="16838"[^>]*w:h="11906"[^>]*w:orient="landscape"/);
    expect(xml).toContain('w:val="double"');
    expect(xml).toContain('Pbro. Lic. Coordinador');
    expect(xml).toContain('Director de Pastoral de Sede La Paz UCB');
    expect(xml).not.toContain('Distinción Especial:');
  });

  it('incluye la distinción cuando existe', async () => {
    const zip = await JSZip.loadAsync(await crearCertificadoWord({ ...datos, distincionPremio: 'Servicio destacado' }));
    expect(await zip.file('word/document.xml')!.async('string')).toContain('Distinción Especial: Servicio destacado');
  });
});
