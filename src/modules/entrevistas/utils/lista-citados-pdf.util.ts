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
  /** YYYY-MM-DD */
  fecha: string;
  horaInicio: string; // HH:mm
  horaFin: string; // HH:mm
  citados: FilaCitado[];
  /** Para el pie "Generado el …"; inyectable en pruebas. */
  generadoEn?: Date;
}

const MARGEN = 40;
const ALTO_FILA = 22;
/** Columnas: N°, Nombre, CI, Carrera, Teléfono, Firma (anchos en puntos, A4 vertical = 515 útiles). */
const COLUMNAS: { titulo: string; ancho: number }[] = [
  { titulo: 'N°', ancho: 25 },
  { titulo: 'Nombre completo', ancho: 150 },
  { titulo: 'CI', ancho: 65 },
  { titulo: 'Carrera', ancho: 110 },
  { titulo: 'Teléfono', ancho: 65 },
  { titulo: 'Firma', ancho: 100 },
];

function fechaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return `${dia}/${mes}/${anio}`;
}

function recortar(texto: string, max: number): string {
  return texto.length > max ? `${texto.slice(0, max - 1)}…` : texto;
}

/** Lista de citados de un día psicológico (P-09), como PDF en memoria. */
export function generarListaCitadosPdf(
  datos: DatosListaCitados,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: MARGEN,
      info: { Title: 'Lista de citados' },
    });
    const partes: Buffer[] = [];
    doc.on('data', (parte: Buffer) => partes.push(parte));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);

    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('Catovoluntarios UCB — Evaluación Psicológica', {
        align: 'center',
      });
    doc.moveDown(0.3);
    doc
      .font('Helvetica')
      .fontSize(11)
      .text(
        `Gestión ${datos.gestion} · Día ${datos.numeroDia}: ${fechaLegible(datos.fecha)} · ${datos.horaInicio} a ${datos.horaFin}`,
        { align: 'center' },
      );
    doc.moveDown(0.3);
    doc
      .fontSize(10)
      .text(`Total de citados: ${datos.citados.length}`, { align: 'center' });
    doc.moveDown(1);

    const dibujarEncabezado = (y: number): void => {
      let x = MARGEN;
      doc.font('Helvetica-Bold').fontSize(9);
      COLUMNAS.forEach((c) => {
        doc.rect(x, y, c.ancho, ALTO_FILA).stroke();
        doc.text(c.titulo, x + 4, y + 7, {
          width: c.ancho - 8,
          lineBreak: false,
        });
        x += c.ancho;
      });
    };

    let y = doc.y;
    dibujarEncabezado(y);
    y += ALTO_FILA;
    doc.font('Helvetica').fontSize(9);

    datos.citados.forEach((c, i) => {
      if (y + ALTO_FILA > doc.page.height - MARGEN - 20) {
        doc.addPage();
        y = MARGEN;
        dibujarEncabezado(y);
        y += ALTO_FILA;
        doc.font('Helvetica').fontSize(9);
      }
      const valores = [
        String(i + 1),
        recortar(c.nombreCompleto, 34),
        c.ci,
        recortar(c.carrera, 24),
        c.contacto ?? '—',
        '',
      ];
      let x = MARGEN;
      COLUMNAS.forEach((col, k) => {
        doc.rect(x, y, col.ancho, ALTO_FILA).stroke();
        doc.text(valores[k], x + 4, y + 7, {
          width: col.ancho - 8,
          lineBreak: false,
        });
        x += col.ancho;
      });
      y += ALTO_FILA;
    });

    if (datos.citados.length === 0) {
      doc.text('No hay postulantes citados para este día.', MARGEN, y + 10);
    }

    const generado = (datos.generadoEn ?? new Date())
      .toISOString()
      .slice(0, 16)
      .replace('T', ' ');
    doc
      .fontSize(8)
      .text(
        `Generado el ${generado} UTC`,
        MARGEN,
        doc.page.height - MARGEN - 10,
        {
          lineBreak: false,
        },
      );
    doc.end();
  });
}
