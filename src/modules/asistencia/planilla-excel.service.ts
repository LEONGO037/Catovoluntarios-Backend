import { Injectable } from '@nestjs/common';
import { Workbook, Worksheet, Borders, Fill, Alignment } from 'exceljs';
import type { HojaIndividual, FilaPlanilla } from './pasajes.service';

/**
 * Genera la planilla oficial de reposición de pasajes en formato Excel (.xlsx), replicando el
 * formato físico "PLANILLA DE ASISTENCIA" de Pastoral Universitaria UCB:
 * encabezado institucional, datos del voluntario, tabla diaria (N°, fecha, ingreso, salida,
 * firma del voluntario, total horas, firma del supervisor, pasajes ida y vuelta en Bs),
 * totales, monto en letras y recuadros de "Recibí conforme" / "Entregué conforme".
 * Las casillas de firma quedan en blanco: la planilla se firma físicamente ante Contabilidad.
 */

const NAVY = 'FF004077';
const GOLD = 'FFFFCC00';
const GRIS = 'FFF1F5F9';
const BORDE_FINO: Partial<Borders> = {
  top: { style: 'thin', color: { argb: 'FF64748B' } },
  left: { style: 'thin', color: { argb: 'FF64748B' } },
  bottom: { style: 'thin', color: { argb: 'FF64748B' } },
  right: { style: 'thin', color: { argb: 'FF64748B' } },
};
const RELLENO_NAVY: Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: NAVY },
};
const RELLENO_GRIS: Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: GRIS },
};
const CENTRO: Partial<Alignment> = {
  horizontal: 'center',
  vertical: 'middle',
  wrapText: true,
};
const ENTREGA_NOMBRE = 'Lic. Andrea Moscoso Riveros';
const ENTREGA_CARGO = 'Coordinadora de Interacción Social — Pastoral UCB';

export interface DatosVoluntarioPlanilla {
  nombre: string;
  ci: string;
  carrera: string;
}

export interface DatosMacroPlanilla {
  proyecto: {
    nombre: string;
    zona: string | null;
    supervisor: string | null;
    catolider: string | null;
    tarifaPasaje: number;
  };
  mesNombre: string;
  anio: number;
  estado: string;
  filas: FilaPlanilla[];
  totales: {
    voluntarios: number;
    dias: number;
    horasPresenciales: number;
    monto: number;
    montoEnLetras: string;
  };
}

@Injectable()
export class PlanillaExcelService {
  /** Planilla individual "Recibí Conforme" de un voluntario (una hoja por proyecto del mes). */
  async individual(
    voluntario: DatosVoluntarioPlanilla,
    hojas: HojaIndividual[],
    mesNombre: string,
    anio: number,
  ): Promise<Buffer> {
    const libro = this.nuevoLibro();
    if (hojas.length === 0) {
      const ws = libro.addWorksheet('Planilla');
      this.encabezado(ws, 8, 'PLANILLA DE ASISTENCIA Y REPOSICIÓN DE PASAJES');
      ws.getCell('A7').value =
        `${voluntario.nombre} no registra jornadas validadas en ${mesNombre} ${anio}.`;
    }
    hojas.forEach((hoja, i) => {
      const nombre =
        hojas.length > 1 ? `${i + 1}. ${hoja.proyecto.nombre}` : 'Planilla';
      this.hojaIndividual(
        libro.addWorksheet(this.nombreHoja(nombre)),
        voluntario,
        hoja,
        mesNombre,
        anio,
      );
    });
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  /** Planilla macro del proyecto + una hoja individual por voluntario (listas para imprimir). */
  async macro(
    datos: DatosMacroPlanilla,
    individuales: {
      voluntario: DatosVoluntarioPlanilla;
      hoja: HojaIndividual;
    }[],
  ): Promise<Buffer> {
    const libro = this.nuevoLibro();
    this.hojaMacro(libro.addWorksheet('Planilla macro'), datos);
    const usados = new Set<string>();
    individuales.forEach(({ voluntario, hoja }, i) => {
      let nombre = this.nombreHoja(`${i + 1}. ${voluntario.nombre}`);
      while (usados.has(nombre)) nombre = this.nombreHoja(`${nombre}_`);
      usados.add(nombre);
      this.hojaIndividual(
        libro.addWorksheet(nombre),
        voluntario,
        hoja,
        datos.mesNombre,
        datos.anio,
      );
    });
    return Buffer.from(await libro.xlsx.writeBuffer());
  }

  // ---------------------------------------------------------------------------

  private nuevoLibro(): Workbook {
    const libro = new Workbook();
    libro.creator = 'Sistema Catovoluntarios — Pastoral UCB';
    libro.created = new Date();
    return libro;
  }

  /** Excel limita los nombres de hoja a 31 caracteres y prohíbe : \ / ? * [ ]. */
  private nombreHoja(nombre: string): string {
    return nombre.replace(/[:\\/?*[\]]/g, ' ').slice(0, 31);
  }

  private encabezado(ws: Worksheet, columnas: number, titulo: string): void {
    const ultima = String.fromCharCode(64 + columnas);
    const lineas: [string, number, boolean][] = [
      ['UNIVERSIDAD CATÓLICA BOLIVIANA "SAN PABLO"', 13, true],
      [
        'PASTORAL UNIVERSITARIA — SEDE LA PAZ · ÁREA DE INTERACCIÓN SOCIAL',
        10,
        false,
      ],
      ['PROGRAMA CATOVOLUNTARIOS — VOLUNTARIADO REGULAR', 10, false],
    ];
    lineas.forEach(([texto, tam, negrita], i) => {
      const fila = i + 1;
      ws.mergeCells(`A${fila}:${ultima}${fila}`);
      const celda = ws.getCell(`A${fila}`);
      celda.value = texto;
      celda.font = {
        name: 'Calibri',
        size: tam,
        bold: negrita,
        color: { argb: NAVY },
      };
      celda.alignment = CENTRO;
    });
    ws.mergeCells(`A5:${ultima}5`);
    const t = ws.getCell('A5');
    t.value = titulo;
    t.font = {
      name: 'Calibri',
      size: 14,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    t.fill = RELLENO_NAVY;
    t.alignment = CENTRO;
    ws.getRow(5).height = 24;
    ws.mergeCells(`A6:${ultima}6`);
    ws.getCell('A6').fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: GOLD },
    };
    ws.getRow(6).height = 4;
  }

  private dato(
    ws: Worksheet,
    fila: number,
    etiquetaCols: string,
    valorCols: string,
    etiqueta: string,
    valor: string,
  ): void {
    const [e1, e2] = etiquetaCols.split(':');
    const [v1, v2] = valorCols.split(':');
    if (e1 !== e2) ws.mergeCells(etiquetaCols);
    if (v1 !== v2) ws.mergeCells(valorCols);
    const e = ws.getCell(etiquetaCols.split(':')[0]);
    e.value = etiqueta;
    e.font = { bold: true, color: { argb: NAVY } };
    e.alignment = { vertical: 'middle' };
    const v = ws.getCell(valorCols.split(':')[0]);
    v.value = valor;
    v.alignment = { vertical: 'middle' };
    v.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
    ws.getRow(fila).height = 18;
  }

  private cabeceraTabla(ws: Worksheet, fila: number, titulos: string[]): void {
    const row = ws.getRow(fila);
    titulos.forEach((t, i) => {
      const c = row.getCell(i + 1);
      c.value = t;
      c.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      c.fill = RELLENO_NAVY;
      c.alignment = CENTRO;
      c.border = BORDE_FINO;
    });
    row.height = 30;
  }

  private fecha(iso: string): string {
    const [a, m, d] = iso.split('-');
    return `${d}/${m}/${a}`;
  }

  private hojaIndividual(
    ws: Worksheet,
    voluntario: DatosVoluntarioPlanilla,
    hoja: HojaIndividual,
    mesNombre: string,
    anio: number,
  ): void {
    ws.columns = [
      { width: 5 },
      { width: 13 },
      { width: 10 },
      { width: 10 },
      { width: 22 },
      { width: 10 },
      { width: 22 },
      { width: 13 },
    ];
    ws.pageSetup = {
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
    };
    this.encabezado(ws, 8, 'PLANILLA DE ASISTENCIA Y REPOSICIÓN DE PASAJES');

    this.dato(ws, 8, 'A8:B8', 'C8:E8', 'Nombre completo:', voluntario.nombre);
    this.dato(ws, 8, 'F8:F8', 'G8:H8', 'CI:', voluntario.ci);
    this.dato(ws, 9, 'A9:B9', 'C9:E9', 'Proyecto:', hoja.proyecto.nombre);
    this.dato(ws, 9, 'F9:F9', 'G9:H9', 'Mes:', `${mesNombre} ${anio}`);
    this.dato(
      ws,
      10,
      'A10:B10',
      'C10:E10',
      'Catolíder:',
      hoja.proyecto.catolider ?? '—',
    );
    this.dato(
      ws,
      10,
      'F10:F10',
      'G10:H10',
      'Supervisor:',
      hoja.proyecto.supervisor || '—',
    );

    const inicio = 12;
    this.cabeceraTabla(ws, inicio, [
      'N°',
      'Fecha',
      'Hora ingreso',
      'Hora salida',
      'Firma voluntario',
      'Total horas',
      'Firma supervisor proyecto',
      'Pasajes ida y vuelta (Bs)',
    ]);

    let fila = inicio + 1;
    hoja.jornadas.forEach((j) => {
      const row = ws.getRow(fila);
      row.values = [
        j.numero,
        this.fecha(j.fecha),
        j.horaIngreso,
        j.horaSalida,
        '',
        j.horas,
        '',
        j.pasaje,
      ];
      row.height = 26;
      row.eachCell({ includeEmpty: true }, (c, col) => {
        if (col > 8) return;
        c.border = BORDE_FINO;
        c.alignment = CENTRO;
      });
      row.getCell(6).numFmt = '0.00';
      row.getCell(8).numFmt = '#,##0.00';
      fila++;
    });
    if (hoja.jornadas.length === 0) {
      ws.mergeCells(`A${fila}:H${fila}`);
      const c = ws.getCell(`A${fila}`);
      c.value = 'Sin jornadas presenciales validadas en el mes.';
      c.alignment = CENTRO;
      c.border = BORDE_FINO;
      fila++;
    }

    // Totales
    ws.mergeCells(`A${fila}:E${fila}`);
    const tot = ws.getCell(`A${fila}`);
    tot.value = `TOTAL DEL MES · ${hoja.dias} día(s) × Bs ${hoja.tarifa.toFixed(2)}`;
    tot.font = { bold: true, color: { argb: NAVY } };
    tot.alignment = { horizontal: 'right', vertical: 'middle' };
    const totRow = ws.getRow(fila);
    totRow.getCell(6).value = hoja.totalHoras;
    totRow.getCell(6).numFmt = '0.00';
    totRow.getCell(8).value = hoja.monto;
    totRow.getCell(8).numFmt = '#,##0.00';
    for (let col = 1; col <= 8; col++) {
      const c = totRow.getCell(col);
      c.border = BORDE_FINO;
      c.fill = RELLENO_GRIS;
      if (col >= 6) {
        c.font = { bold: true, color: { argb: NAVY } };
        c.alignment = CENTRO;
      }
    }
    totRow.height = 22;
    fila += 1;

    ws.mergeCells(`A${fila}:H${fila}`);
    const letras = ws.getCell(`A${fila}`);
    letras.value = `Son: ${hoja.montoEnLetras}`;
    letras.font = { italic: true };
    letras.border = BORDE_FINO;
    fila += 1;

    if (hoja.horasNoPresenciales > 0) {
      ws.mergeCells(`A${fila}:H${fila}`);
      const nota = ws.getCell(`A${fila}`);
      nota.value = `Nota: ${hoja.horasNoPresenciales.toFixed(2)} h no presenciales registradas en el mes suman al cómputo de horas pero no generan reposición de pasajes.`;
      nota.font = { size: 9, color: { argb: 'FF475569' } };
      nota.alignment = { wrapText: true };
      ws.getRow(fila).height = 26;
      fila += 1;
    }

    this.recuadrosFirma(ws, fila + 2, voluntario, hoja.estado);
  }

  private recuadrosFirma(
    ws: Worksheet,
    fila: number,
    voluntario: DatosVoluntarioPlanilla | null,
    estado: string,
  ): void {
    const bloques: [string, string, [string, string][]][] = [
      [
        'A',
        'D',
        voluntario
          ? [
              ['Nombre:', voluntario.nombre],
              ['CI:', voluntario.ci],
              ['Fecha:', ''],
            ]
          : [
              ['Nombre:', ''],
              ['CI:', ''],
              ['Fecha:', ''],
            ],
      ],
      [
        'E',
        'H',
        [
          ['Nombre:', ENTREGA_NOMBRE],
          ['Cargo:', ENTREGA_CARGO],
          ['Fecha:', ''],
        ],
      ],
    ];
    const titulos = ['RECIBÍ CONFORME', 'ENTREGUÉ CONFORME'];
    bloques.forEach(([desde, hasta, lineas], i) => {
      ws.mergeCells(`${desde}${fila}:${hasta}${fila}`);
      const t = ws.getCell(`${desde}${fila}`);
      t.value = titulos[i];
      t.font = { bold: true, color: { argb: NAVY } };
      t.alignment = CENTRO;

      // Espacio para la firma
      ws.mergeCells(`${desde}${fila + 1}:${hasta}${fila + 3}`);
      ws.mergeCells(`${desde}${fila + 4}:${hasta}${fila + 4}`);
      const linea = ws.getCell(`${desde}${fila + 4}`);
      linea.value = 'Firma';
      linea.alignment = CENTRO;
      linea.border = { top: { style: 'thin', color: { argb: 'FF0F172A' } } };

      lineas.forEach(([etiqueta, valor], k) => {
        const f = fila + 5 + k;
        ws.mergeCells(`${desde}${f}:${hasta}${f}`);
        const c = ws.getCell(`${desde}${f}`);
        c.value = `${etiqueta} ${valor}`;
        c.font = { size: 10 };
        c.border = { bottom: { style: 'dotted', color: { argb: 'FF94A3B8' } } };
      });
    });

    const pie = fila + 9;
    ws.mergeCells(`A${pie}:H${pie}`);
    const p = ws.getCell(`A${pie}`);
    const fechaGen = new Date().toLocaleString('es-BO', {
      timeZone: 'America/La_Paz',
    });
    p.value = `Generado por el Sistema Catovoluntarios · ${fechaGen} · Estado: ${estado === 'CONCILIADO' ? 'Conciliado por Pastoral' : 'Preliminar (pendiente de conciliación)'}`;
    p.font = { size: 8, color: { argb: 'FF64748B' } };
  }

  private hojaMacro(ws: Worksheet, datos: DatosMacroPlanilla): void {
    ws.columns = [
      { width: 5 },
      { width: 32 },
      { width: 13 },
      { width: 24 },
      { width: 11 },
      { width: 12 },
      { width: 11 },
      { width: 14 },
      { width: 24 },
    ];
    ws.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
    };
    this.encabezado(
      ws,
      9,
      'PLANILLA MACRO DE REPOSICIÓN DE PASAJES POR PROYECTO RECEPTOR',
    );

    this.dato(
      ws,
      8,
      'A8:B8',
      'C8:D8',
      'Proyecto receptor:',
      datos.proyecto.nombre,
    );
    this.dato(
      ws,
      8,
      'E8:F8',
      'G8:I8',
      'Mes:',
      `${datos.mesNombre} ${datos.anio}`,
    );
    this.dato(
      ws,
      9,
      'A9:B9',
      'C9:D9',
      'Catolíder titular:',
      datos.proyecto.catolider ?? '—',
    );
    this.dato(
      ws,
      9,
      'E9:F9',
      'G9:I9',
      'Tarifa fija por día:',
      `Bs ${datos.proyecto.tarifaPasaje.toFixed(2)}`,
    );
    this.dato(
      ws,
      10,
      'A10:B10',
      'C10:D10',
      'Supervisor del centro:',
      datos.proyecto.supervisor || '—',
    );
    this.dato(
      ws,
      10,
      'E10:F10',
      'G10:I10',
      'Estado:',
      datos.estado === 'CONCILIADO' ? 'Conciliado por Pastoral' : 'Preliminar',
    );

    const inicio = 12;
    this.cabeceraTabla(ws, inicio, [
      'N°',
      'Nombre completo',
      'CI',
      'Carrera',
      'Días asistidos',
      'Horas presenciales',
      'Tarifa (Bs)',
      'Total a pagar (Bs)',
      'Firma — Recibí conforme',
    ]);
    let fila = inicio + 1;
    datos.filas.forEach((f, i) => {
      const row = ws.getRow(fila);
      row.values = [
        i + 1,
        f.nombre,
        f.ci,
        f.carrera,
        f.dias,
        f.horasPresenciales,
        f.tarifa,
        f.monto,
        '',
      ];
      row.height = 26;
      for (let col = 1; col <= 9; col++) {
        const c = row.getCell(col);
        c.border = BORDE_FINO;
        c.alignment =
          col === 2 || col === 4
            ? { vertical: 'middle', wrapText: true }
            : CENTRO;
      }
      row.getCell(6).numFmt = '0.00';
      row.getCell(7).numFmt = '#,##0.00';
      row.getCell(8).numFmt = '#,##0.00';
      fila++;
    });

    ws.mergeCells(`A${fila}:D${fila}`);
    const tot = ws.getCell(`A${fila}`);
    tot.value = `TOTAL · ${datos.totales.voluntarios} voluntario(s)`;
    tot.alignment = { horizontal: 'right', vertical: 'middle' };
    const totRow = ws.getRow(fila);
    totRow.getCell(5).value = datos.totales.dias;
    totRow.getCell(6).value = datos.totales.horasPresenciales;
    totRow.getCell(6).numFmt = '0.00';
    totRow.getCell(8).value = datos.totales.monto;
    totRow.getCell(8).numFmt = '#,##0.00';
    for (let col = 1; col <= 9; col++) {
      const c = totRow.getCell(col);
      c.border = BORDE_FINO;
      c.fill = RELLENO_GRIS;
      c.font = { bold: true, color: { argb: NAVY } };
      if (col >= 5) c.alignment = CENTRO;
    }
    totRow.height = 22;
    fila += 1;
    ws.mergeCells(`A${fila}:I${fila}`);
    const letras = ws.getCell(`A${fila}`);
    letras.value = `Monto total a retirar de caja: Bs ${datos.totales.monto.toFixed(2)} — Son: ${datos.totales.montoEnLetras}`;
    letras.font = { italic: true, bold: true };
    letras.border = BORDE_FINO;

    // Recuadro de entrega de Pastoral (las firmas de cada voluntario van en la columna I)
    const firma = fila + 3;
    ws.mergeCells(`F${firma}:I${firma}`);
    const t = ws.getCell(`F${firma}`);
    t.value = 'ENTREGUÉ CONFORME';
    t.font = { bold: true, color: { argb: NAVY } };
    t.alignment = CENTRO;
    ws.mergeCells(`F${firma + 1}:I${firma + 3}`);
    ws.mergeCells(`F${firma + 4}:I${firma + 4}`);
    const linea = ws.getCell(`F${firma + 4}`);
    linea.value = `${ENTREGA_NOMBRE} — ${ENTREGA_CARGO}`;
    linea.alignment = CENTRO;
    linea.border = { top: { style: 'thin', color: { argb: 'FF0F172A' } } };
  }
}
