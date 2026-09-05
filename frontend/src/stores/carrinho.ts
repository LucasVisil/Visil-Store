import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { CHAVES } from '@/api/http';

export interface ItemCarrinho {
  variacaoProdutoId: number;
  produtoId: number;
  produtoSlug: string;
  nome: string;
  imagem: string | null;
  tamanho: string;
  cor: string;
  precoUnitario: number;
  quantidade: number;
  /** Estoque livre no momento em que o item entrou no carrinho. */
  disponivel: number;
}

function lerDoDisco(): ItemCarrinho[] {
  try {
    const bruto = localStorage.getItem(CHAVES.carrinho);
    return bruto ? (JSON.parse(bruto) as ItemCarrinho[]) : [];
  } catch {
    return [];
  }
}

export const useCarrinhoStore = defineStore('carrinho', () => {
  const itens = ref<ItemCarrinho[]>(lerDoDisco());

  watch(
    itens,
    (valor) => {
      try {
        localStorage.setItem(CHAVES.carrinho, JSON.stringify(valor));
      } catch {
        // Modo privado do navegador pode bloquear a escrita; o carrinho segue em memória.
      }
    },
    { deep: true },
  );

  const totalItens = computed(() => itens.value.reduce((soma, i) => soma + i.quantidade, 0));
  const subtotal = computed(() =>
    Math.round(itens.value.reduce((soma, i) => soma + i.precoUnitario * i.quantidade, 0) * 100) / 100,
  );
  const vazio = computed(() => itens.value.length === 0);

  function adicionar(item: Omit<ItemCarrinho, 'quantidade'>, quantidade = 1) {
    const existente = itens.value.find((i) => i.variacaoProdutoId === item.variacaoProdutoId);

    if (existente) {
      existente.quantidade = Math.min(existente.quantidade + quantidade, item.disponivel);
      return;
    }
    itens.value.push({ ...item, quantidade: Math.min(quantidade, item.disponivel) });
  }

  function alterarQuantidade(variacaoProdutoId: number, quantidade: number) {
    const item = itens.value.find((i) => i.variacaoProdutoId === variacaoProdutoId);
    if (!item) return;

    if (quantidade <= 0) {
      remover(variacaoProdutoId);
      return;
    }
    item.quantidade = Math.min(quantidade, item.disponivel);
  }

  function remover(variacaoProdutoId: number) {
    itens.value = itens.value.filter((i) => i.variacaoProdutoId !== variacaoProdutoId);
  }

  function limpar() {
    itens.value = [];
  }

  /** Formato aceito pelas rotas de cotação de frete e criação de pedido. */
  function paraApi() {
    return itens.value.map((i) => ({
      variacaoProdutoId: i.variacaoProdutoId,
      quantidade: i.quantidade,
    }));
  }

  return {
    itens,
    totalItens,
    subtotal,
    vazio,
    adicionar,
    alterarQuantidade,
    remover,
    limpar,
    paraApi,
  };
});
