/**
 * Gera os ícones do PWA sem depender de biblioteca de imagem.
 *
 * O ícone padrão é neutro de propósito: cada lojista troca estes arquivos pela
 * própria marca. Rode `npm run icones` depois de alterar as cores abaixo, ou
 * simplesmente substitua os PNGs em `public/icons/`.
 *
 * Uso: node scripts/gerar-icones.mjs [corFundo] [corMarca]
 *   node scripts/gerar-icones.mjs "#111111" "#FFFFFF"
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codificarPng } from './lib/png.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'public', 'icons');

const corFundo = hexParaRgb(process.argv[2] ?? '#111111');
const corMarca = hexParaRgb(process.argv[3] ?? '#FFFFFF');

function hexParaRgb(hex) {
  const v = hex.replace('#', '');
  return [
    parseInt(v.slice(0, 2), 16),
    parseInt(v.slice(2, 4), 16),
    parseInt(v.slice(4, 6), 16),
  ];
}

// ---------- Desenho ----------

/** Distância assinada até um retângulo de cantos arredondados, centrado na origem. */
function distanciaRetanguloArredondado(x, y, meiaLargura, meiaAltura, raio) {
  const dx = Math.abs(x) - (meiaLargura - raio);
  const dy = Math.abs(y) - (meiaAltura - raio);
  const fora = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  return fora + Math.min(Math.max(dx, dy), 0) - raio;
}

/**
 * Sacola de compras: corpo arredondado + alça em arco.
 * Coordenadas normalizadas de -0,5 a 0,5, para o desenho escalar com o tamanho.
 */
function marcaSacola(x, y) {
  const corpo = distanciaRetanguloArredondado(x, y - 0.06, 0.24, 0.2, 0.05);
  const corpoVazado = distanciaRetanguloArredondado(x, y - 0.06, 0.17, 0.13, 0.03);

  // Alça: anel de raio 0,12 limitado à metade de cima.
  const raioAlca = Math.hypot(x, y + 0.15);
  const espessura = 0.032;
  const alca = Math.max(Math.abs(raioAlca - 0.12) - espessura, y + 0.15);

  // Preenchido = corpo menos o vazado interno, unido à alça.
  return Math.min(Math.max(corpo, -corpoVazado), alca);
}

/**
 * `margem` é a fração do lado reservada como área de respiro.
 * Ícones maskable precisam de margem maior: o sistema pode recortar até 20% de cada borda.
 */
function desenhar(tamanho, { margem, fundoCheio }) {
  const pixels = Buffer.alloc(tamanho * tamanho * 4);
  const amostras = 3; // supersampling: 3x3 amostras por pixel, para suavizar as bordas

  for (let py = 0; py < tamanho; py++) {
    for (let px = 0; px < tamanho; px++) {
      let coberturaFundo = 0;
      let coberturaMarca = 0;

      for (let sy = 0; sy < amostras; sy++) {
        for (let sx = 0; sx < amostras; sx++) {
          const x = (px + (sx + 0.5) / amostras) / tamanho - 0.5;
          const y = (py + (sy + 0.5) / amostras) / tamanho - 0.5;

          if (fundoCheio) {
            coberturaFundo += 1;
          } else {
            // Placa arredondada ocupando o quadro menos a margem.
            const meio = 0.5 - margem;
            if (distanciaRetanguloArredondado(x, y, meio, meio, meio * 0.42) <= 0) {
              coberturaFundo += 1;
            }
          }

          // A marca encolhe junto com a margem, para nunca encostar na borda.
          const escala = 1 / (1 - margem * 2);
          if (marcaSacola(x * escala, y * escala) <= 0) coberturaMarca += 1;
        }
      }

      const total = amostras * amostras;
      const alfaFundo = coberturaFundo / total;
      const alfaMarca = coberturaMarca / total;

      const indice = (py * tamanho + px) * 4;
      for (let canal = 0; canal < 3; canal++) {
        // A marca é composta sobre o fundo, não sobre o transparente.
        pixels[indice + canal] = Math.round(
          corFundo[canal] * (1 - alfaMarca) + corMarca[canal] * alfaMarca,
        );
      }
      pixels[indice + 3] = Math.round(Math.max(alfaFundo, alfaMarca) * 255);
    }
  }

  return codificarPng(tamanho, tamanho, pixels);
}

// ---------- Saída ----------

const arquivos = [
  { nome: 'icon-192.png', tamanho: 192, margem: 0.02, fundoCheio: false },
  { nome: 'icon-512.png', tamanho: 512, margem: 0.02, fundoCheio: false },
  // Maskable: fundo sangrando até a borda e marca recuada na zona segura.
  { nome: 'icon-maskable-512.png', tamanho: 512, margem: 0.18, fundoCheio: true },
  // iOS não aplica máscara nem transparência: fundo cheio, cantos arredondados pelo sistema.
  { nome: 'apple-touch-icon.png', tamanho: 180, margem: 0.1, fundoCheio: true },
  { nome: 'favicon-64.png', tamanho: 64, margem: 0.02, fundoCheio: false },
];

mkdirSync(DESTINO, { recursive: true });

for (const { nome, tamanho, margem, fundoCheio } of arquivos) {
  writeFileSync(join(DESTINO, nome), desenhar(tamanho, { margem, fundoCheio }));
  console.info(`gerado public/icons/${nome} (${tamanho}x${tamanho})`);
}
