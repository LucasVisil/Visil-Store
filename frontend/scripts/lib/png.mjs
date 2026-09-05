/**
 * Codec PNG mínimo, sem dependências.
 *
 * O projeto gera os ícones em tempo de build e não queremos arrastar uma
 * biblioteca de imagem só para isso. Cobre o que os ícones precisam: leitura de
 * PNG de 8 bits não entrelaçado e escrita de RGBA.
 */
import { deflateSync, inflateSync } from 'node:zlib';

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = TABELA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo, dados) {
  const comprimento = Buffer.alloc(4);
  comprimento.writeUInt32BE(dados.length);

  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));

  return Buffer.concat([comprimento, corpo, crc]);
}

/** Codifica pixels RGBA (4 bytes por pixel) em um PNG de 8 bits. */
export function codificarPng(largura, altura, pixels) {
  const cabecalho = Buffer.alloc(13);
  cabecalho.writeUInt32BE(largura, 0);
  cabecalho.writeUInt32BE(altura, 4);
  cabecalho[8] = 8; // profundidade de bits
  cabecalho[9] = 6; // RGBA
  cabecalho[10] = 0; // compressão deflate
  cabecalho[11] = 0; // filtro padrão
  cabecalho[12] = 0; // sem entrelaçamento

  // Cada linha é precedida pelo byte de filtro (0 = nenhum).
  const linhas = Buffer.alloc(altura * (1 + largura * 4));
  for (let y = 0; y < altura; y++) {
    const inicioLinha = y * (1 + largura * 4);
    linhas[inicioLinha] = 0;
    pixels.copy(linhas, inicioLinha + 1, y * largura * 4, (y + 1) * largura * 4);
  }

  return Buffer.concat([
    ASSINATURA,
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(linhas, { level: 9 })),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

/** Preditor Paeth do PNG: escolhe o vizinho mais próximo da soma esquerda+cima-diagonal. */
function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Desfaz os filtros por linha, que são o que torna o PNG compressível. */
function desfiltrar(dados, largura, altura, bytesPorPixel) {
  const bytesPorLinha = largura * bytesPorPixel;
  const saida = Buffer.alloc(altura * bytesPorLinha);

  for (let y = 0; y < altura; y++) {
    const filtro = dados[y * (bytesPorLinha + 1)];
    const origem = y * (bytesPorLinha + 1) + 1;
    const destino = y * bytesPorLinha;

    for (let i = 0; i < bytesPorLinha; i++) {
      const bruto = dados[origem + i];
      const esquerda = i >= bytesPorPixel ? saida[destino + i - bytesPorPixel] : 0;
      const cima = y > 0 ? saida[destino - bytesPorLinha + i] : 0;
      const diagonal =
        y > 0 && i >= bytesPorPixel ? saida[destino - bytesPorLinha + i - bytesPorPixel] : 0;

      let valor;
      switch (filtro) {
        case 0: valor = bruto; break;
        case 1: valor = bruto + esquerda; break;
        case 2: valor = bruto + cima; break;
        case 3: valor = bruto + ((esquerda + cima) >> 1); break;
        case 4: valor = bruto + paeth(esquerda, cima, diagonal); break;
        default: throw new Error(`Filtro PNG desconhecido: ${filtro}`);
      }
      saida[destino + i] = valor & 0xff;
    }
  }

  return saida;
}

/**
 * Lê um PNG de 8 bits, não entrelaçado, e devolve `{ largura, altura, pixels }`
 * sempre em RGBA — assim quem chama não precisa saber o tipo de cor da origem.
 */
export function decodificarPng(buffer) {
  if (!buffer.subarray(0, 8).equals(ASSINATURA)) throw new Error('Arquivo não é um PNG.');

  let largura = 0;
  let altura = 0;
  let profundidade = 0;
  let tipoCor = 0;
  let entrelacado = 0;
  let paleta = null;
  let paletaAlfa = null;
  const partesIdat = [];

  let posicao = 8;
  while (posicao < buffer.length) {
    const comprimento = buffer.readUInt32BE(posicao);
    const tipo = buffer.toString('ascii', posicao + 4, posicao + 8);
    const dados = buffer.subarray(posicao + 8, posicao + 8 + comprimento);

    if (tipo === 'IHDR') {
      largura = dados.readUInt32BE(0);
      altura = dados.readUInt32BE(4);
      profundidade = dados[8];
      tipoCor = dados[9];
      entrelacado = dados[12];
    } else if (tipo === 'PLTE') {
      paleta = Buffer.from(dados);
    } else if (tipo === 'tRNS') {
      paletaAlfa = Buffer.from(dados);
    } else if (tipo === 'IDAT') {
      partesIdat.push(dados);
    } else if (tipo === 'IEND') {
      break;
    }

    posicao += 12 + comprimento; // tamanho + tipo + dados + crc
  }

  if (profundidade !== 8) {
    throw new Error(
      `PNG de ${profundidade} bits por canal não é suportado. Reexporte o arquivo com 8 bits.`,
    );
  }
  if (entrelacado !== 0) {
    throw new Error('PNG entrelaçado (Adam7) não é suportado. Reexporte sem entrelaçamento.');
  }

  const canaisPorTipo = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const canais = canaisPorTipo[tipoCor];
  if (!canais) throw new Error(`Tipo de cor PNG não suportado: ${tipoCor}`);

  const bruto = desfiltrar(inflateSync(Buffer.concat(partesIdat)), largura, altura, canais);

  // Normaliza tudo para RGBA.
  const pixels = Buffer.alloc(largura * altura * 4);
  for (let i = 0; i < largura * altura; i++) {
    const origem = i * canais;
    const destino = i * 4;
    let r;
    let g;
    let b;
    let a = 255;

    switch (tipoCor) {
      case 0: // tons de cinza
        r = g = b = bruto[origem];
        break;
      case 2: // RGB
        [r, g, b] = [bruto[origem], bruto[origem + 1], bruto[origem + 2]];
        break;
      case 3: { // paleta
        const indice = bruto[origem];
        [r, g, b] = [paleta[indice * 3], paleta[indice * 3 + 1], paleta[indice * 3 + 2]];
        a = paletaAlfa && indice < paletaAlfa.length ? paletaAlfa[indice] : 255;
        break;
      }
      case 4: // cinza + alfa
        r = g = b = bruto[origem];
        a = bruto[origem + 1];
        break;
      default: // 6: RGBA
        [r, g, b, a] = [bruto[origem], bruto[origem + 1], bruto[origem + 2], bruto[origem + 3]];
    }

    pixels[destino] = r;
    pixels[destino + 1] = g;
    pixels[destino + 2] = b;
    pixels[destino + 3] = a;
  }

  return { largura, altura, pixels };
}
