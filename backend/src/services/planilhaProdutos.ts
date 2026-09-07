import ExcelJS from 'exceljs';

/**
 * Planilha de produtos: **uma linha por variação**.
 *
 * Os dados do produto se repetem nas linhas das suas variações. É redundante no
 * arquivo, mas é o formato que se edita bem no Excel — a alternativa (duas abas
 * relacionadas por chave) obriga o lojista a manter dois lugares em sincronia.
 *
 * As duas chaves que evitam duplicata na volta são `slug_produto` e `sku`. Elas
 * saem preenchidas no arquivo baixado e não devem ser alteradas: mexer nelas é o
 * mesmo que dizer "isto aqui é outro produto".
 */
export const COLUNAS = [
  { chave: 'slug_produto', titulo: 'slug_produto', largura: 34 },
  { chave: 'nome', titulo: 'nome', largura: 40 },
  { chave: 'categoria_slug', titulo: 'categoria_slug', largura: 18 },
  { chave: 'preco', titulo: 'preco', largura: 12 },
  { chave: 'preco_promocional', titulo: 'preco_promocional', largura: 18 },
  { chave: 'descricao', titulo: 'descricao', largura: 50 },
  { chave: 'ativo_produto', titulo: 'ativo_produto', largura: 14 },
  { chave: 'destaque', titulo: 'destaque', largura: 10 },
  { chave: 'peso_g', titulo: 'peso_g', largura: 10 },
  { chave: 'altura_cm', titulo: 'altura_cm', largura: 11 },
  { chave: 'largura_cm', titulo: 'largura_cm', largura: 11 },
  { chave: 'comprimento_cm', titulo: 'comprimento_cm', largura: 15 },
  { chave: 'sku', titulo: 'sku', largura: 20 },
  { chave: 'tamanho', titulo: 'tamanho', largura: 10 },
  { chave: 'cor', titulo: 'cor', largura: 16 },
  { chave: 'cor_hex', titulo: 'cor_hex', largura: 10 },
  { chave: 'estoque_inicial', titulo: 'estoque_inicial', largura: 15 },
  { chave: 'estoque_minimo', titulo: 'estoque_minimo', largura: 15 },
  { chave: 'ativo_variacao', titulo: 'ativo_variacao', largura: 15 },
] as const;

export type ChaveColuna = (typeof COLUNAS)[number]['chave'];

/** Linha crua da planilha: tudo texto, do jeito que o Excel entregou. */
export type LinhaPlanilha = Partial<Record<ChaveColuna, string>> & { linha: number };

export interface ProdutoParaPlanilha {
  slug: string;
  nome: string;
  categoriaSlug: string;
  preco: number;
  precoPromocional: number | null;
  descricao: string | null;
  ativo: boolean;
  destaque: boolean;
  pesoGramas: number;
  alturaCm: number;
  larguraCm: number;
  comprimentoCm: number;
  variacoes: {
    sku: string;
    tamanho: string;
    cor: string;
    corHex: string | null;
    estoque: number;
    estoqueMinimo: number;
    ativo: boolean;
  }[];
}

const simNao = (valor: boolean) => (valor ? 'sim' : 'nao');

export async function gerarPlanilha(produtos: ProdutoParaPlanilha[]): Promise<Buffer> {
  const livro = new ExcelJS.Workbook();
  livro.creator = 'Painel da loja';
  livro.created = new Date();

  const aba = livro.addWorksheet('Produtos', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  aba.columns = COLUNAS.map((c) => ({ header: c.titulo, key: c.chave, width: c.largura }));
  aba.getRow(1).font = { bold: true };

  for (const produto of produtos) {
    // Produto sem variação ainda vira uma linha, para poder ser editado e ganhar
    // variações na planilha — só as colunas de variação ficam vazias.
    const variacoes = produto.variacoes.length > 0 ? produto.variacoes : [null];

    for (const variacao of variacoes) {
      aba.addRow({
        slug_produto: produto.slug,
        nome: produto.nome,
        categoria_slug: produto.categoriaSlug,
        preco: produto.preco,
        preco_promocional: produto.precoPromocional ?? '',
        descricao: produto.descricao ?? '',
        ativo_produto: simNao(produto.ativo),
        destaque: simNao(produto.destaque),
        peso_g: produto.pesoGramas,
        altura_cm: produto.alturaCm,
        largura_cm: produto.larguraCm,
        comprimento_cm: produto.comprimentoCm,
        sku: variacao?.sku ?? '',
        tamanho: variacao?.tamanho ?? '',
        cor: variacao?.cor ?? '',
        cor_hex: variacao?.corHex ?? '',
        // Sai vazio de propósito quando a variação já existe: o valor da planilha
        // seria um retrato velho, e o estoque de quem já existe não é importado.
        estoque_inicial: '',
        estoque_minimo: variacao?.estoqueMinimo ?? 2,
        ativo_variacao: variacao ? simNao(variacao.ativo) : '',
      });
    }
  }

  adicionarInstrucoes(livro);

  return Buffer.from(await livro.xlsx.writeBuffer());
}

function adicionarInstrucoes(livro: ExcelJS.Workbook) {
  const aba = livro.addWorksheet('Como usar');
  aba.getColumn(1).width = 110;

  const linhas = [
    ['Como atualizar produtos em massa'],
    [''],
    ['1. Edite a aba "Produtos". Cada linha é uma variação (um tamanho/cor de um produto).'],
    ['2. Suba o arquivo em Produtos > Atualizar por planilha. Você vê uma simulação antes de aplicar.'],
    [''],
    ['Não altere as colunas slug_produto e sku: são elas que dizem ao sistema qual produto e qual'],
    ['variação atualizar. Trocar uma delas cria um cadastro novo em vez de atualizar o antigo.'],
    [''],
    ['Para criar um produto novo, deixe slug_produto vazio e preencha nome, categoria_slug e preco.'],
    ['Para criar uma variação nova, deixe sku vazio ou informe um sku que ainda não existe.'],
    ['A categoria precisa existir: informe o slug de uma categoria já cadastrada.'],
    [''],
    ['estoque_inicial só vale para variação NOVA. Para as que já existem, o valor é ignorado —'],
    ['entre baixar e subir a planilha você pode ter vendido, e o número do arquivo estaria velho.'],
    ['O estoque de quem já existe se ajusta na tela do produto.'],
    [''],
    ['Produto que estiver no sistema e não aparecer na planilha não é alterado nem desativado,'],
    ['então dá para subir uma planilha só com as linhas que você editou.'],
    [''],
    ['Célula vazia significa "não mexer neste campo". Para tirar uma promoção, escreva 0 ou - em'],
    ['preco_promocional; deixar em branco mantém a promoção que já estiver valendo.'],
    [''],
    ['Fotos não entram por aqui: cadastre o produto pela planilha e suba as imagens pelo painel.'],
    ['Colunas de sim/não aceitam: sim, nao, true, false, 1, 0.'],
  ];

  for (const linha of linhas) aba.addRow(linha);
  aba.getRow(1).font = { bold: true, size: 14 };
}

/**
 * Lê o arquivo enviado e devolve as linhas como texto, sem interpretar regra de
 * negócio — a validação fica na importação, que é quem sabe o que cada campo faz.
 *
 * As colunas são casadas pelo título do cabeçalho, e não pela posição: reordenar
 * ou esconder coluna no Excel é comum e não deveria quebrar a volta.
 */
export async function lerPlanilha(
  arquivo: Buffer,
  maximoLinhas: number,
): Promise<{ linhas: LinhaPlanilha[]; erro?: string }> {
  const livro = new ExcelJS.Workbook();
  try {
    // O exceljs tipa o parâmetro com a definição antiga de Buffer, incompatível
    // com a do @types/node atual. Em runtime ele aceita o Buffer normalmente.
    await livro.xlsx.load(arquivo as unknown as Parameters<typeof livro.xlsx.load>[0]);
  } catch {
    return { linhas: [], erro: 'Arquivo ilegível. Envie o .xlsx baixado pelo painel.' };
  }

  const aba = livro.getWorksheet('Produtos') ?? livro.worksheets[0];
  if (!aba) return { linhas: [], erro: 'A planilha não tem nenhuma aba.' };

  const cabecalho = aba.getRow(1);
  const posicaoDaColuna = new Map<ChaveColuna, number>();

  cabecalho.eachCell((celula, coluna) => {
    const titulo = String(celula.value ?? '')
      .trim()
      .toLowerCase();
    const conhecida = COLUNAS.find((c) => c.titulo === titulo);
    if (conhecida) posicaoDaColuna.set(conhecida.chave, coluna);
  });

  if (!posicaoDaColuna.has('nome') || !posicaoDaColuna.has('sku')) {
    return {
      linhas: [],
      erro: 'Cabeçalho não reconhecido. Use como base a planilha baixada pelo painel.',
    };
  }

  const linhas: LinhaPlanilha[] = [];

  for (let numero = 2; numero <= aba.rowCount; numero += 1) {
    const linhaExcel = aba.getRow(numero);
    const registro: LinhaPlanilha = { linha: numero };
    let temConteudo = false;

    for (const [chave, coluna] of posicaoDaColuna) {
      const valor = textoDaCelula(linhaExcel.getCell(coluna).value);
      if (valor) {
        registro[chave] = valor;
        temConteudo = true;
      }
    }

    if (!temConteudo) continue; // linha em branco no meio do arquivo
    linhas.push(registro);

    if (linhas.length > maximoLinhas) {
      return { linhas: [], erro: `A planilha passa de ${maximoLinhas} linhas. Divida o arquivo.` };
    }
  }

  return { linhas };
}

/** O Excel devolve número, data, fórmula ou texto rico — normalizamos tudo para texto. */
function textoDaCelula(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'string') return valor.trim();
  if (typeof valor === 'number' || typeof valor === 'boolean') return String(valor);
  if (valor instanceof Date) return valor.toISOString();

  if (typeof valor === 'object') {
    if ('richText' in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((t) => t.text).join('').trim();
    }
    // Célula com fórmula: interessa o resultado, não a fórmula em si.
    if ('result' in valor) return textoDaCelula(valor.result as ExcelJS.CellValue);
    if ('text' in valor) return String(valor.text).trim();
  }

  return String(valor).trim();
}
