/**
 * Gera os ícones do site e do PWA a partir do logo da loja, em versão redonda.
 *
 * Diferente de `gerar-icones.mjs`, que desenha uma marca genérica para quem
 * ainda não tem logo, este script parte de um arquivo real:
 *
 *   npm run icones:logo                  # usa public/logo.png
 *   npm run icones:logo -- public/x.png  # ou outro arquivo
 *
 * Rode de novo sempre que trocar o logo.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codificarPng, decodificarPng } from './lib/png.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'public', 'icons');

const origem = resolve(RAIZ, process.argv[2] ?? join('public', 'logo.png'));

if (!existsSync(origem)) {
  console.error(`Logo não encontrado: ${origem}`);
  console.error('Coloque o arquivo em frontend/public/logo.png ou passe o caminho como argumento.');
  process.exit(1);
}

const fonte = decodificarPng(readFileSync(origem));

/** Cor do canto da imagem: serve de fundo nos ícones que não podem ter transparência. */
function corDeFundo({ pixels }) {
  return [pixels[0], pixels[1], pixels[2], 255];
}

/** Amostra bilinear em coordenadas de pixel fracionárias. */
function amostrar({ largura, altura, pixels }, x, y) {
  const x0 = Math.min(Math.max(Math.floor(x), 0), largura - 1);
  const y0 = Math.min(Math.max(Math.floor(y), 0), altura - 1);
  const x1 = Math.min(x0 + 1, largura - 1);
  const y1 = Math.min(y0 + 1, altura - 1);
  const fx = Math.min(Math.max(x - x0, 0), 1);
  const fy = Math.min(Math.max(y - y0, 0), 1);

  const canal = (cx, cy, c) => pixels[(cy * largura + cx) * 4 + c];
  const saida = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) {
    const cima = canal(x0, y0, c) * (1 - fx) + canal(x1, y0, c) * fx;
    const baixo = canal(x0, y1, c) * (1 - fx) + canal(x1, y1, c) * fx;
    saida[c] = cima * (1 - fy) + baixo * fy;
  }
  return saida;
}

/**
 * Redesenha a fonte no tamanho pedido.
 *
 * `escala` < 1 encolhe a marca dentro do quadro (zona segura dos ícones maskable).
 * `redondo` recorta em círculo; caso contrário o `fundo` preenche o quadro todo.
 */
function desenhar(fonte, tamanho, { redondo, escala = 1, fundo = null }) {
  const pixels = Buffer.alloc(tamanho * tamanho * 4);

  // Uma amostra por pixel de origem consumido: mantém nítido ao ampliar e evita
  // serrilhado ao reduzir muito (500 -> 64 vira 8 amostras por eixo).
  const amostras = Math.max(2, Math.ceil(fonte.largura / tamanho));
  const raio = tamanho / 2;

  for (let py = 0; py < tamanho; py++) {
    for (let px = 0; px < tamanho; px++) {
      const acumulado = [0, 0, 0, 0];
      let dentro = 0;

      for (let sy = 0; sy < amostras; sy++) {
        for (let sx = 0; sx < amostras; sx++) {
          const ax = px + (sx + 0.5) / amostras;
          const ay = py + (sy + 0.5) / amostras;

          if (redondo && Math.hypot(ax - raio, ay - raio) > raio) continue;
          dentro++;

          // Do quadro de destino para o de origem, respeitando a escala da marca.
          const u = ((ax / tamanho - 0.5) / escala + 0.5) * fonte.largura;
          const v = ((ay / tamanho - 0.5) / escala + 0.5) * fonte.altura;

          const fora = u < 0 || v < 0 || u >= fonte.largura || v >= fonte.altura;
          const cor = fora ? fundo ?? [0, 0, 0, 0] : amostrar(fonte, u, v);
          for (let c = 0; c < 4; c++) acumulado[c] += cor[c];
        }
      }

      const indice = (py * tamanho + px) * 4;
      if (!dentro) continue; // fora do círculo: fica transparente

      const total = amostras * amostras;
      for (let c = 0; c < 3; c++) pixels[indice + c] = Math.round(acumulado[c] / dentro);
      // A cobertura do círculo suaviza a borda; o alfa da origem entra junto.
      pixels[indice + 3] = Math.round((acumulado[3] / dentro) * (dentro / total));
    }
  }

  return codificarPng(tamanho, tamanho, pixels);
}

const fundo = corDeFundo(fonte);

const arquivos = [
  // Aba do navegador e ícones do app: redondos, com os cantos transparentes.
  { nome: 'favicon-64.png', tamanho: 64, redondo: true },
  { nome: 'icon-192.png', tamanho: 192, redondo: true },
  { nome: 'icon-512.png', tamanho: 512, redondo: true },
  // Maskable: o sistema aplica a própria máscara e pode cortar até 20% de cada
  // borda, então o fundo sangra e a marca recua para a zona segura.
  { nome: 'icon-maskable-512.png', tamanho: 512, redondo: false, escala: 0.8, fundo },
  // iOS não aceita transparência e arredonda por conta própria.
  { nome: 'apple-touch-icon.png', tamanho: 180, redondo: false, fundo },
];

console.info(`origem: ${origem} (${fonte.largura}x${fonte.altura})`);

for (const { nome, tamanho, ...opcoes } of arquivos) {
  writeFileSync(join(DESTINO, nome), desenhar(fonte, tamanho, opcoes));
  console.info(`gerado public/icons/${nome} (${tamanho}x${tamanho})`);
}
