import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';

export function crearCertificadoWord(texto: string): Promise<Buffer> {
  const lineas = texto.split(/\r?\n/);
  return Packer.toBuffer(new Document({
    sections: [{
      children: lineas.map((linea, indice) => new Paragraph({
        alignment: indice < 2 || indice === lineas.length - 1 ? AlignmentType.CENTER : AlignmentType.LEFT,
        children: [new TextRun({
          text: linea,
          bold: indice === 0 || indice === lineas.length - 1,
          size: indice === 0 ? 32 : 22,
        })],
      })),
    }],
  }));
}
