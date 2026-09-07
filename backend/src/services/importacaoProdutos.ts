import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { gerarSlug } from '../lib/slug.js';
import type { LinhaPlanilha } from './planilhaProdutos.js';

export interface RelatorioImportacao {
  simulacao: boolean;
  linhasLidas: number;
  produtosCriados: string[];
  produtosAtualizados: string[];
  variacoesCriadas: string[];
  variacoesAtualizadas: string[];
  /** SKUs em que a coluna de estoque foi preenchida mas a variação já existia. */
  estoqueIgnorado: string[];
  erros: { linha: number; mensagem: string }[];
}

/** Erro sentinela: serve para desfazer a transação depois de medir tudo. */
class Rollback extends Error {}

/**
 * Aplica a planilha sobre o catálogo.
 *
 * Três regras dão a segurança do processo, e todas existem para o mesmo fim: uma
 * planilha errada não pode virar catálogo duplicado nem estoque inventado.
 *
 * 1. `slug_produto` e `sku` são as chaves. Produto e variação são procurados por
 *    elas; nada é casado por nome, que muda o tempo todo.
 * 2. O estoque da planilha só vale para variação nova. Para as que já existem, o
 *    número do arquivo é um retrato do momento do download — pode ter havido venda
 *    desde então, e gravá-lo de volta ressuscitaria peça já vendida.
 * 3. Produto que não aparece na planilha não é tocado, para que dê para subir um
 *    arquivo com poucas linhas.
 *
 * Roda inteira dentro de uma transação: com qualquer erro, nada é aplicado. Meio
 * catálogo atualizado seria pior que nenhum, porque ninguém sabe onde parou.
 */
export async function aplicarPlanilha(
  linhas: LinhaPlanilha[],
  opcoes: { simular: boolean },
): Promise<RelatorioImportacao> {
  const relatorio: RelatorioImportacao = {
    simulacao: opcoes.simular,
    linhasLidas: linhas.length,
    produtosCriados: [],
    produtosAtualizados: [],
    variacoesCriadas: [],
    variacoesAtualizadas: [],
    estoqueIgnorado: [],
    erros: [],
  };

  if (linhas.length === 0) {
    relatorio.erros.push({ linha: 1, mensagem: 'A planilha não tem nenhuma linha preenchida.' });
    return relatorio;
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        await processar(tx, linhas, relatorio);
        // Simulação e erro dão no mesmo: nada é gravado.
        if (opcoes.simular || relatorio.erros.length > 0) throw new Rollback();
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
  } catch (erro) {
    if (!(erro instanceof Rollback)) throw erro;
  }

  return relatorio;
}

async function processar(
  tx: Prisma.TransactionClient,
  linhas: LinhaPlanilha[],
  relatorio: RelatorioImportacao,
) {
  const categorias = new Map(
    (await tx.categoria.findMany({ select: { id: true, slug: true } })).map((c) => [c.slug, c.id]),
  );

  // Agrupa por produto mantendo a ordem do arquivo, para o relatório sair na
  // mesma sequência que o lojista vê na tela.
  const grupos = new Map<string, LinhaPlanilha[]>();
  for (const linha of linhas) {
    const chave = (linha.slug_produto ?? '').trim().toLowerCase() || `novo:${linha.nome ?? ''}`;
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }

  for (const linhasDoProduto of grupos.values()) {
    const cabeca = linhasDoProduto[0];
    const erro = (mensagem: string, linha = cabeca.linha) =>
      relatorio.erros.push({ linha, mensagem });

    const slugInformado = (cabeca.slug_produto ?? '').trim().toLowerCase();
    const nome = (cabeca.nome ?? '').trim();

    let produto = slugInformado
      ? await tx.produto.findUnique({ where: { slug: slugInformado } })
      : null;

    if (slugInformado && !produto) {
      erro(`Nenhum produto com o slug "${slugInformado}". Deixe a coluna vazia para criar um novo.`);
      continue;
    }

    if (!produto) {
      // ---------- produto novo ----------
      if (!nome) {
        erro('Produto novo precisa de nome.');
        continue;
      }

      const slug = gerarSlug(nome);
      if (await tx.produto.findUnique({ where: { slug } })) {
        erro(
          `Já existe um produto com o slug "${slug}". Para atualizá-lo, preencha slug_produto com esse valor.`,
        );
        continue;
      }

      const categoriaId = categorias.get((cabeca.categoria_slug ?? '').trim().toLowerCase());
      if (!categoriaId) {
        erro(`Categoria "${cabeca.categoria_slug ?? ''}" não existe. Cadastre-a antes.`);
        continue;
      }

      const preco = numero(cabeca.preco);
      if (preco === null || preco <= 0) {
        erro('Produto novo precisa de preço maior que zero.');
        continue;
      }

      produto = await tx.produto.create({
        data: {
          nome,
          slug,
          categoriaId,
          preco,
          precoPromocional: numero(cabeca.preco_promocional) ?? null,
          descricao: (cabeca.descricao ?? '').trim() || null,
          ativo: booleano(cabeca.ativo_produto) ?? true,
          destaque: booleano(cabeca.destaque) ?? false,
          pesoGramas: inteiro(cabeca.peso_g) ?? 300,
          alturaCm: inteiro(cabeca.altura_cm) ?? 4,
          larguraCm: inteiro(cabeca.largura_cm) ?? 20,
          comprimentoCm: inteiro(cabeca.comprimento_cm) ?? 25,
        },
      });
      relatorio.produtosCriados.push(`${produto.slug} — ${produto.nome}`);
    } else {
      // ---------- produto existente ----------
      // Campo vazio significa "não mexe": é o que torna seguro subir uma planilha
      // com poucas colunas preenchidas.
      const dados: Prisma.ProdutoUpdateInput = {};

      if (nome) dados.nome = nome;
      if ((cabeca.descricao ?? '').trim()) dados.descricao = cabeca.descricao!.trim();

      const preco = numero(cabeca.preco);
      if (preco !== null) {
        if (preco <= 0) {
          erro('Preço precisa ser maior que zero.');
          continue;
        }
        dados.preco = preco;
      }

      // 0 ou "-" é a forma de tirar a promoção; vazio mantém a que estiver lá.
      const promocional = (cabeca.preco_promocional ?? '').trim();
      if (promocional === '-' || promocional === '0') dados.precoPromocional = null;
      else if (promocional) {
        const valor = numero(promocional);
        if (valor === null) {
          erro(`Preço promocional inválido: "${promocional}".`);
          continue;
        }
        dados.precoPromocional = valor;
      }

      const ativo = booleano(cabeca.ativo_produto);
      if (ativo !== null) dados.ativo = ativo;
      const destaque = booleano(cabeca.destaque);
      if (destaque !== null) dados.destaque = destaque;

      const peso = inteiro(cabeca.peso_g);
      if (peso !== null) dados.pesoGramas = peso;
      const altura = inteiro(cabeca.altura_cm);
      if (altura !== null) dados.alturaCm = altura;
      const largura = inteiro(cabeca.largura_cm);
      if (largura !== null) dados.larguraCm = largura;
      const comprimento = inteiro(cabeca.comprimento_cm);
      if (comprimento !== null) dados.comprimentoCm = comprimento;

      const categoriaSlug = (cabeca.categoria_slug ?? '').trim().toLowerCase();
      if (categoriaSlug) {
        const categoriaId = categorias.get(categoriaSlug);
        if (!categoriaId) {
          erro(`Categoria "${categoriaSlug}" não existe. Cadastre-a antes.`);
          continue;
        }
        dados.categoria = { connect: { id: categoriaId } };
      }

      produto = await tx.produto.update({ where: { id: produto.id }, data: dados });
      relatorio.produtosAtualizados.push(`${produto.slug} — ${produto.nome}`);
    }

    // ---------- variações ----------
    for (const linha of linhasDoProduto) {
      const sku = (linha.sku ?? '').trim();
      const tamanho = (linha.tamanho ?? '').trim();
      const cor = (linha.cor ?? '').trim();

      // Linha só de produto (sem variação nenhuma): válida, não gera variação.
      if (!sku && !tamanho && !cor) continue;

      const existente = sku ? await tx.variacaoProduto.findUnique({ where: { sku } }) : null;

      if (existente && existente.produtoId !== produto.id) {
        erro(`O SKU "${sku}" já pertence a outro produto.`, linha.linha);
        continue;
      }

      if (existente) {
        const dados: Prisma.VariacaoProdutoUpdateInput = {};
        if (tamanho) dados.tamanho = tamanho;
        if (cor) dados.cor = cor;

        const corHex = (linha.cor_hex ?? '').trim();
        if (corHex) {
          if (!/^#[0-9a-fA-F]{6}$/.test(corHex)) {
            erro(`Cor inválida: "${corHex}". Use o formato #RRGGBB.`, linha.linha);
            continue;
          }
          dados.corHex = corHex;
        }

        const minimo = inteiro(linha.estoque_minimo);
        if (minimo !== null) dados.estoqueMinimo = minimo;
        const ativa = booleano(linha.ativo_variacao);
        if (ativa !== null) dados.ativo = ativa;

        // Regra 2: estoque de variação existente nunca vem da planilha.
        if ((linha.estoque_inicial ?? '').trim()) relatorio.estoqueIgnorado.push(sku);

        await tx.variacaoProduto.update({ where: { id: existente.id }, data: dados });
        relatorio.variacoesAtualizadas.push(sku);
        continue;
      }

      // ---------- variação nova ----------
      if (!tamanho || !cor) {
        erro('Variação nova precisa de tamanho e cor.', linha.linha);
        continue;
      }

      // O par (produto, tamanho, cor) é único no banco. Sem esta conferência, a
      // mesma peça entraria de novo com outro SKU e viraria estoque fantasma.
      const mesmaGrade = await tx.variacaoProduto.findFirst({
        where: { produtoId: produto.id, tamanho, cor },
      });
      if (mesmaGrade) {
        erro(
          `Este produto já tem ${tamanho}/${cor} no SKU "${mesmaGrade.sku}". Use esse SKU para atualizá-la.`,
          linha.linha,
        );
        continue;
      }

      const skuFinal = sku || `${produto.slug}-${gerarSlug(`${tamanho}-${cor}`)}`.toUpperCase();
      if (!sku && (await tx.variacaoProduto.findUnique({ where: { sku: skuFinal } }))) {
        erro(`Não foi possível gerar um SKU livre para ${tamanho}/${cor}. Informe um.`, linha.linha);
        continue;
      }

      await tx.variacaoProduto.create({
        data: {
          produtoId: produto.id,
          sku: skuFinal,
          tamanho,
          cor,
          corHex: (linha.cor_hex ?? '').trim() || null,
          estoque: inteiro(linha.estoque_inicial) ?? 0,
          estoqueMinimo: inteiro(linha.estoque_minimo) ?? 2,
          ativo: booleano(linha.ativo_variacao) ?? true,
        },
      });
      relatorio.variacoesCriadas.push(skuFinal);
    }
  }
}

/** Aceita "199,90", "R$ 199.90" e o número que o Excel já entrega pronto. */
function numero(texto: string | undefined): number | null {
  const limpo = (texto ?? '').replace(/[^\d,.-]/g, '').trim();
  if (!limpo) return null;

  // Vírgula como decimal é o padrão daqui; o ponto vira separador de milhar.
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  const valor = Number(normalizado);
  return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : null;
}

function inteiro(texto: string | undefined): number | null {
  const valor = numero(texto);
  if (valor === null) return null;
  const arredondado = Math.round(valor);
  return arredondado >= 0 ? arredondado : null;
}

function booleano(texto: string | undefined): boolean | null {
  const valor = (texto ?? '').trim().toLowerCase();
  if (!valor) return null;
  if (['sim', 's', 'true', '1', 'x', 'v'].includes(valor)) return true;
  if (['nao', 'não', 'n', 'false', '0'].includes(valor)) return false;
  return null;
}
