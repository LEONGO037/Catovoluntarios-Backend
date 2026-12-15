import * as fs from 'fs';
import * as path from 'path';
import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';

export interface AmbitoCertificadoWord {
  proyecto: string;
  gestiones: string[];
  actividades?: string;
}

export interface DatosCertificadoWord {
  nombreCompleto: string;
  ci: string;
  carrera: string;
  semestre: string;
  proyectoReceptor: string;
  horasCumplidas: number;
  horasTexto?: string;
  nivelTexto?: string;
  periodoTexto?: string;
  ambitos?: AmbitoCertificadoWord[];
  gestionesCatolider?: string[];
  fechaEmision: string;
  distincionPremio?: string;
  firmanteNombre?: string;
  firmanteCargo?: string;
}

const NAVY = '004077';
const GOLD = 'FFCC00';
const SLATE = '334155';

const FUNCIONES_CATOLIDER_OFICIAL = [
  'Gestión, visita y difusión de proyectos receptores.',
  'Organización de eventos para convocatoria de postulantes.',
  'Selección de voluntarios (Evaluación curricular, entrevistas, registro, etc.).',
  'Gestión y logística de eventos de formación, encuentros y reuniones de líderes, postulantes y catovoluntarios.',
  'Seguimiento y evaluación de voluntarios.',
  'Seguimiento y coordinación con los supervisores de cada proyecto receptor.',
];

function leerLogo(nombreArchivo: string): Buffer | null {
  const candidatos = [
    path.join(__dirname, 'assets', 'logos', nombreArchivo),
    path.join(
      process.cwd(),
      'src',
      'modules',
      'semaforos',
      'assets',
      'logos',
      nombreArchivo,
    ),
  ];
  for (const ruta of candidatos) {
    if (fs.existsSync(ruta)) {
      return fs.readFileSync(ruta);
    }
  }
  return null;
}

function formatearHorasCertificado(horasTotales: number): string {
  const horasEnteras = Math.floor(horasTotales);
  const minutos = Math.round((horasTotales - horasEnteras) * 60);
  if (minutos > 0 && minutos < 60) {
    return `${horasEnteras} horas con ${minutos} minutos`;
  }
  const redondeadas = minutos === 60 ? horasEnteras + 1 : horasEnteras;
  return `${redondeadas} horas`;
}

function construirTablaLogos(): Table | null {
  const specs: { file: string; width: number; height: number; colPct: number }[] = [
    { file: '01_ucb_escudo.png', width: 46, height: 62, colPct: 14 },
    { file: '02_ucb_nombre.png', width: 200, height: 29, colPct: 42 },
    { file: '03_pastoral_logo.png', width: 88, height: 70, colPct: 22 },
    { file: '04_catovoluntarios_logo.png', width: 92, height: 49, colPct: 22 },
  ];

  const celdas = specs.map((s) => {
    const data = leerLogo(s.file);
    return new TableCell({
      width: { size: s.colPct, type: WidthType.PERCENTAGE },
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 0 },
          children: data
            ? [
                new ImageRun({
                  type: 'png',
                  data,
                  transformation: { width: s.width, height: s.height },
                }),
              ]
            : [],
        }),
      ],
    });
  });

  const sinBorde = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: sinBorde,
      bottom: sinBorde,
      left: sinBorde,
      right: sinBorde,
      insideHorizontal: sinBorde,
      insideVertical: sinBorde,
    },
    rows: [new TableRow({ cantSplit: true, children: celdas })],
  });
}

/** Diploma editable oficial fiel al modelo de Pastoral UCB La Paz con 4 logos y consolidado histórico. */
export function crearCertificadoWord(datos: DatosCertificadoWord): Promise<Buffer> {
  const borde = { style: BorderStyle.DOUBLE, size: 12, color: GOLD, space: 20 };
  const textoHoras = datos.horasTexto || formatearHorasCertificado(datos.horasCumplidas);
  const nivel =
    datos.nivelTexto ||
    (datos.horasCumplidas >= 60
      ? 'CATOVOLUNTARIO/A SUPER PRO'
      : datos.horasCumplidas >= 40
        ? 'CATOVOLUNTARIO/A PRO'
        : 'CATOVOLUNTARIO/A JUNIOR');
  const periodo = datos.periodoTexto || `en el semestre ${datos.semestre}`;
  const nombreCorto = datos.nombreCompleto.split(/\s+/)[0] || datos.nombreCompleto;
  const ambitos =
    datos.ambitos && datos.ambitos.length > 0
      ? datos.ambitos
      : [{ proyecto: datos.proyectoReceptor, gestiones: [datos.semestre], actividades: '' }];
  const firmanteNombre =
    datos.firmanteNombre?.trim() || 'Fr. Armando Roberto Sejas Escalera OCD';
  const firmanteCargo =
    datos.firmanteCargo?.trim() || 'Director Pastoral de Sede La Paz';

  const parrafo = (
    text: string,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: string;
      after?: number;
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      font?: string;
    },
  ) =>
    new Paragraph({
      alignment: opts?.align ?? AlignmentType.JUSTIFIED,
      spacing: { after: opts?.after ?? 140, line: 276 },
      children: [
        new TextRun({
          text,
          font: opts?.font ?? 'Calibri',
          size: opts?.size ?? 22,
          bold: Boolean(opts?.bold),
          color: opts?.color ?? SLATE,
        }),
      ],
    });

  const tablaLogos = construirTablaLogos();
  const children: (Paragraph | Table)[] = [];
  if (tablaLogos) {
    children.push(tablaLogos);
    children.push(parrafo('', { after: 120 }));
  }

  children.push(
    parrafo('EL SUSCRITO DIRECTOR DE PASTORAL DE SEDE LA PAZ', {
      align: AlignmentType.CENTER,
      size: 22,
      bold: true,
      color: NAVY,
      after: 80,
      font: 'Cambria',
    }),
    parrafo('CERTIFICA:', {
      align: AlignmentType.CENTER,
      size: 32,
      bold: true,
      color: NAVY,
      after: 220,
      font: 'Cambria',
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 160, line: 276 },
      children: [
        new TextRun({ text: 'Que el/la estudiante ', size: 22, color: SLATE }),
        new TextRun({
          text: datos.nombreCompleto,
          size: 22,
          bold: true,
          color: NAVY,
        }),
        new TextRun({
          text: `, con cédula de identidad N° ${datos.ci}, de la carrera de ${datos.carrera || 'Pregrado UCB'}, participó del Programa de `,
          size: 22,
          color: SLATE,
        }),
        new TextRun({ text: 'CATOVOLUNTARIOS', size: 22, bold: true, color: NAVY }),
        new TextRun({
          text: `, cumpliendo un total de ${textoHoras} de acción voluntaria, ${periodo}, lo que lo/la califica como `,
          size: 22,
          color: SLATE,
        }),
        new TextRun({ text: nivel, size: 22, bold: true, color: NAVY }),
        new TextRun({
          text: '. Su servicio se desarrolló en los siguientes ámbitos:',
          size: 22,
          color: SLATE,
        }),
      ],
    }),
  );

  for (const ambito of ambitos) {
    const gestionesTxt =
      ambito.gestiones.length > 0 ? ` (${ambito.gestiones.join(', ')})` : '';
    const actTxt = ambito.actividades?.trim()
      ? `, realizando las siguientes funciones: ${ambito.actividades.trim()}`
      : '.';
    children.push(
      new Paragraph({
        bullet: { level: 0 },
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 90, line: 260 },
        children: [
          new TextRun({
            text: `${ambito.proyecto}${gestionesTxt}`,
            size: 21,
            bold: true,
            color: NAVY,
          }),
          new TextRun({ text: actTxt, size: 21, color: SLATE }),
        ],
      }),
    );
  }

  if (datos.gestionesCatolider && datos.gestionesCatolider.length > 0) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 120, after: 100, line: 276 },
        children: [
          new TextRun({ text: 'Además, como ', size: 22, color: SLATE }),
          new TextRun({ text: 'CATOLÍDER', size: 22, bold: true, color: NAVY }),
          new TextRun({
            text: ` en la gestión ${datos.gestionesCatolider.join(', ')}, apoyó en la logística del voluntariado realizando las siguientes acciones:`,
            size: 22,
            color: SLATE,
          }),
        ],
      }),
    );
    for (const accion of FUNCIONES_CATOLIDER_OFICIAL) {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 60, line: 250 },
          children: [new TextRun({ text: accion, size: 20, color: SLATE })],
        }),
      );
    }
  }

  children.push(
    parrafo(
      `Es para la Pastoral un placer contar con el apoyo de ${nombreCorto}, como parte del equipo de voluntarios, ya que, durante ese tiempo, demostró puntualidad, responsabilidad, compromiso, honestidad y dedicación en las labores encomendadas.`,
      { after: 120 },
    ),
    parrafo(
      'Asimismo, destacó por su entusiasmo, proactividad, capacidad de aprendizaje, paciencia, respeto hacia los demás y un alto sentido ético, cualidades que contribuyeron significativamente al desarrollo de las actividades del proyecto.',
      { after: 120 },
    ),
  );

  if (datos.distincionPremio) {
    children.push(
      parrafo(`Reconocimiento / Distinción Especial: ${datos.distincionPremio}`, {
        bold: true,
        color: 'A16207',
        after: 120,
      }),
    );
  }

  children.push(
    parrafo(
      'Es cuanto se certifica, en honor a la verdad, para los fines que el/la interesado/a considere convenientes.',
      { after: 160 },
    ),
    parrafo(`La Paz, ${datos.fechaEmision}`, {
      align: AlignmentType.RIGHT,
      color: NAVY,
      bold: true,
      after: 420,
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: '____________________________________________',
          size: 20,
          color: '94A3B8',
        }),
      ],
    }),
    parrafo(firmanteNombre, {
      align: AlignmentType.CENTER,
      bold: true,
      color: NAVY,
      size: 22,
      after: 40,
    }),
    parrafo(firmanteCargo, {
      align: AlignmentType.CENTER,
      color: SLATE,
      size: 20,
      after: 0,
    }),
  );

  return Packer.toBuffer(
    new Document({
      styles: {
        default: {
          document: { run: { font: 'Calibri', size: 22, color: SLATE } },
        },
      },
      sections: [
        {
          properties: {
            page: {
              size: {
                width: 12240,
                height: 15840,
                orientation: PageOrientation.PORTRAIT,
              },
              margin: { top: 750, bottom: 750, left: 1000, right: 1000 },
              borders: {
                pageBorderTop: borde,
                pageBorderBottom: borde,
                pageBorderLeft: borde,
                pageBorderRight: borde,
              },
            },
          },
          children,
        },
      ],
    }),
  );
}
