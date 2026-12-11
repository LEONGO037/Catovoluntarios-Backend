import {
  AlignmentType, BorderStyle, Document, Packer, PageOrientation, Paragraph, Table, TableCell,
  TableRow, TextRun, WidthType,
} from 'docx';

export interface DatosCertificadoWord {
  nombreCompleto: string;
  ci: string;
  carrera: string;
  semestre: string;
  proyectoReceptor: string;
  horasCumplidas: number;
  fechaEmision: string;
  distincionPremio?: string;
}

const NAVY = '004077';
const GOLD = 'FFCC00';

/** Diploma editable con el contenido y la jerarquía de la vista previa. */
export function crearCertificadoWord(datos: DatosCertificadoWord): Promise<Buffer> {
  const parrafo = (text: string, size = 22, bold = false, color = NAVY, after = 180) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after, line: 280 },
      children: [new TextRun({ text, size, bold, color })],
    });
  const borde = { style: BorderStyle.DOUBLE, size: 12, color: GOLD, space: 24 };
  const sinBorde = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const firma = (nombre: string, cargo: string, lugar: string) => new TableCell({
    width: { size: 50, type: WidthType.PERCENTAGE },
    margins: { left: 160, right: 160 },
    children: [
      new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, color: '94A3B8', size: 4 } },
        spacing: { before: 864, after: 120 }, children: [],
      }),
      parrafo(nombre, 20, true, NAVY, 60),
      parrafo(cargo, 18, false, '64748B', 60),
      parrafo(lugar, 16, false, '64748B', 0),
    ],
  });
  return Packer.toBuffer(new Document({
    styles: { default: { document: { run: { font: 'Calibri', size: 22, color: NAVY } } } },
    sections: [{
      properties: { page: {
        size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
        margin: { top: 700, bottom: 700, left: 1150, right: 1150 },
        borders: { pageBorderTop: borde, pageBorderBottom: borde, pageBorderLeft: borde, pageBorderRight: borde },
      } },
      children: [
        parrafo('UNIVERSIDAD CATÓLICA BOLIVIANA "SAN PABLO"', 22, true, NAVY, 100),
        parrafo('DEPARTAMENTO REGIONAL DE PASTORAL UNIVERSITARIA · LA PAZ', 18, true, 'A16207', 300),
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { after: 360 },
          children: [new TextRun({ text: 'CERTIFICADO DE CULMINACIÓN DE VOLUNTARIADO', font: 'Cambria', size: 36, bold: true, color: NAVY })],
        }),
        parrafo('Se confiere el presente testimonio a:', 20, false, '64748B'),
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { after: 240 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: GOLD, space: 8 } },
          children: [new TextRun({ text: datos.nombreCompleto.toUpperCase(), font: 'Cambria', size: 42, bold: true, color: NAVY })],
        }),
        parrafo(`C.I. ${datos.ci} · Estudiante de la Carrera de ${datos.carrera}`, 20, true, '475569', 280),
        parrafo(`Por haber culminado con madurez humana, compromiso ético y vocación solidaria el Programa de Voluntariado "Catovoluntarios" durante el Semestre ${datos.semestre}, prestando sus servicios en el Proyecto Receptor:`, 22, false, '334155', 240),
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { before: 100, after: 240 },
          shading: { fill: 'FFFBEB' },
          children: [new TextRun({ text: `"${datos.proyectoReceptor}"`, size: 26, bold: true, color: NAVY })],
        }),
        parrafo('Acreditando un total de', 22, false, '334155', 100),
        parrafo(`${datos.horasCumplidas} HORAS CRONOLÓGICAS`, 28, true, NAVY, 100),
        parrafo('de servicio efectivo en campo a favor de la comunidad.', 22, false, '334155', 240),
        ...(datos.distincionPremio ? [parrafo(`Distinción Especial: ${datos.distincionPremio}`, 22, true, 'A16207', 200)] : []),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: sinBorde, bottom: sinBorde, left: sinBorde, right: sinBorde, insideHorizontal: sinBorde, insideVertical: sinBorde },
          rows: [new TableRow({ cantSplit: true, children: [
            firma('Pbro. Lic. Coordinador', 'Director de Pastoral Universitaria', 'U.C.B. Regional La Paz'),
            firma('Director de Pastoral de Sede La Paz UCB', 'Programa Catovoluntarios', `Regional La Paz, ${datos.fechaEmision}`),
          ] })],
        }),
      ],
    }],
  }));
}
