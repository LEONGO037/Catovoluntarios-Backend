import PDFDocument from 'pdfkit';

export interface FilaCitado {
  nombreCompleto: string;
  ci: string;
  carrera: string;
  contacto: string | null;
}

export interface DatosListaCitados {
  gestion: string;
  numeroDia: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  citados: FilaCitado[];
  generadoEn?: Date;
}

const MARGEN = 40;
const AZUL = '#004077';
const AMARILLO = '#FFCC00';
const COLUMNAS = [
  { titulo: 'N°', ancho: 30 },
  { titulo: 'Nombre completo', ancho: 245 },
  { titulo: 'CI/Pasaporte', ancho: 130 },
  { titulo: 'Teléfono', ancho: 110 },
];
const ANCHO = COLUMNAS.reduce((s, c) => s + c.ancho, 0);

/** Lista imprimible con identidad visual del programa, sin carrera ni firma. */
export function generarListaCitadosPdf(datos: DatosListaCitados): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: MARGEN, info: { Title: 'Citados a evaluación psicológica' } });
    const partes: Buffer[] = [];
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
    let pagina = 0;
    const fecha = datos.fecha.split('-').reverse().join('/');
    const generado = new Intl.DateTimeFormat('es-BO', {
      timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short',
    }).format(datos.generadoEn ?? new Date());

    function encabezado() {
      pagina++;
      // Distintivo vectorial del programa usado por PublicNavbar: corazón azul sobre amarillo.
      doc.roundedRect(MARGEN, 36, 44, 44, 10).fill(AMARILLO);
      doc.save().translate(MARGEN + 10, 47).scale(1);
      doc.path('M20.84 4.61 C19.72 3.49 18.2 2.86 16.62 2.86 C15.04 2.86 13.52 3.49 12.4 4.61 L12 5.01 L11.6 4.61 C9.27 2.28 5.49 2.28 3.16 4.61 C0.83 6.94 0.83 10.72 3.16 13.05 L12 21.89 L20.84 13.05 C23.17 10.72 23.17 6.94 20.84 4.61 Z').fill(AZUL);
      doc.restore();
      doc.font('Helvetica-Bold').fontSize(17).fillColor(AZUL).text('CATOVOLUNTARIOS', 96, 40);
      doc.font('Helvetica').fontSize(9).fillColor('#526578').text('UCB · Pastoral Universitaria · La Paz', 96, 62);
      doc.rect(MARGEN, 93, ANCHO, 3).fill(AMARILLO);
      doc.font('Helvetica-Bold').fontSize(18).fillColor(AZUL).text('Citados a evaluación psicológica', MARGEN, 110);
      doc.font('Helvetica').fontSize(10).fillColor('#334155')
        .text('Gestión ' + datos.gestion + ' · Día ' + datos.numeroDia + ' · ' + fecha, MARGEN, 138)
        .text('Horario: ' + datos.horaInicio + ' a ' + datos.horaFin + '   |   Total de citados: ' + datos.citados.length, MARGEN, 155);
      doc.fontSize(8).fillColor('#64748B').text('Generado el ' + generado + ' (La Paz)', MARGEN, doc.page.height - 32, { lineBreak: false });
      doc.text('Página ' + pagina, 470, doc.page.height - 32, { lineBreak: false });
      let x = MARGEN;
      doc.rect(MARGEN, 181, ANCHO, 28).fill(AZUL);
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#FFFFFF');
      for (const col of COLUMNAS) {
        doc.text(col.titulo, x + 8, 190, { width: col.ancho - 16, lineBreak: false });
        x += col.ancho;
      }
      return 209;
    }

    let y = encabezado();
    for (const [i, c] of datos.citados.entries()) {
      const valores = [String(i + 1), c.nombreCompleto, c.ci, c.contacto ?? '—'];
      doc.font('Helvetica').fontSize(10);
      const alto = Math.max(32, ...valores.map((v, k) =>
        doc.heightOfString(v, { width: COLUMNAS[k].ancho - 16 }) + 18));
      if (y + alto > doc.page.height - 58) { doc.addPage(); y = encabezado(); }
      doc.rect(MARGEN, y, ANCHO, alto).fill(i % 2 === 0 ? '#F4F7FA' : '#FFFFFF');
      doc.font('Helvetica').fontSize(10).fillColor('#243746');
      let x = MARGEN;
      COLUMNAS.forEach((col, k) => {
        doc.text(valores[k], x + 8, y + 9, { width: col.ancho - 16 });
        x += col.ancho;
      });
      doc.moveTo(MARGEN, y + alto).lineTo(MARGEN + ANCHO, y + alto).lineWidth(0.5).strokeColor('#DFE7EF').stroke();
      y += alto;
    }
    if (!datos.citados.length) doc.font('Helvetica').fontSize(11).fillColor('#64748B').text('No hay postulantes citados para este día.', MARGEN + 12, y + 20);
    doc.end();
  });
}
