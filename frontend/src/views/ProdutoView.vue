<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { ProdutoDetalhe } from '@/api/tipos';
import { moeda } from '@/composables/useFormato';
import { useCarrinhoStore } from '@/stores/carrinho';

const route = useRoute();
const router = useRouter();
const carrinho = useCarrinhoStore();

const produto = ref<ProdutoDetalhe | null>(null);
const carregando = ref(true);
const erro = ref('');

const corSelecionada = ref<string | null>(null);
const tamanhoSelecionado = ref<string | null>(null);
const quantidade = ref(1);
const imagemAtual = ref(0);
const adicionado = ref(false);

const precoFinal = computed(() => produto.value?.precoPromocional ?? produto.value?.preco ?? 0);
const temDesconto = computed(
  () => produto.value?.precoPromocional != null && produto.value.precoPromocional < produto.value.preco,
);

/** Cores distintas que ainda têm ao menos uma variação disponível. */
const cores = computed(() => {
  const mapa = new Map<string, { cor: string; corHex: string | null; disponivel: boolean }>();
  for (const v of produto.value?.variacoes ?? []) {
    const atual = mapa.get(v.cor);
    mapa.set(v.cor, {
      cor: v.cor,
      corHex: v.corHex,
      disponivel: (atual?.disponivel ?? false) || v.disponivel > 0,
    });
  }
  return [...mapa.values()];
});

/** Tamanhos da cor escolhida, marcando os que estão esgotados. */
const tamanhos = computed(() => {
  if (!produto.value || !corSelecionada.value) return [];
  return produto.value.variacoes
    .filter((v) => v.cor === corSelecionada.value)
    .map((v) => ({ tamanho: v.tamanho, disponivel: v.disponivel }));
});

const variacaoSelecionada = computed(() =>
  produto.value?.variacoes.find(
    (v) => v.cor === corSelecionada.value && v.tamanho === tamanhoSelecionado.value,
  ),
);

const podeComprar = computed(() => (variacaoSelecionada.value?.disponivel ?? 0) >= quantidade.value);

async function carregar() {
  carregando.value = true;
  erro.value = '';
  try {
    const { data } = await http.get<ProdutoDetalhe>(`/produtos/${route.params.slug}`);
    produto.value = data;
    imagemAtual.value = 0;
    quantidade.value = 1;

    // Pré-seleciona a primeira combinação que realmente tem estoque.
    const primeiraComEstoque = data.variacoes.find((v) => v.disponivel > 0) ?? data.variacoes[0];
    corSelecionada.value = primeiraComEstoque?.cor ?? null;
    tamanhoSelecionado.value = primeiraComEstoque?.tamanho ?? null;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Produto não encontrado.');
  } finally {
    carregando.value = false;
  }
}

function selecionarCor(cor: string) {
  corSelecionada.value = cor;
  // O tamanho escolhido pode não existir na cor nova.
  const disponiveis = produto.value?.variacoes.filter((v) => v.cor === cor) ?? [];
  if (!disponiveis.some((v) => v.tamanho === tamanhoSelecionado.value)) {
    tamanhoSelecionado.value = (disponiveis.find((v) => v.disponivel > 0) ?? disponiveis[0])?.tamanho ?? null;
  }
}

function adicionarAoCarrinho(irParaCarrinho = false) {
  const variacao = variacaoSelecionada.value;
  if (!produto.value || !variacao || !podeComprar.value) return;

  carrinho.adicionar(
    {
      variacaoProdutoId: variacao.id,
      produtoId: produto.value.id,
      produtoSlug: produto.value.slug,
      nome: produto.value.nome,
      imagem: produto.value.imagens[0]?.url ?? null,
      tamanho: variacao.tamanho,
      cor: variacao.cor,
      precoUnitario: precoFinal.value,
      disponivel: variacao.disponivel,
    },
    quantidade.value,
  );

  if (irParaCarrinho) {
    void router.push({ name: 'carrinho' });
    return;
  }

  adicionado.value = true;
  setTimeout(() => (adicionado.value = false), 2500);
}

watch(() => route.params.slug, carregar, { immediate: true });
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-8">
    <div v-if="carregando" class="grid gap-8 lg:grid-cols-2">
      <div class="aspect-[4/5] animate-pulse rounded-xl bg-neutral-100" />
      <div class="space-y-4">
        <div class="h-8 w-2/3 animate-pulse rounded bg-neutral-100" />
        <div class="h-6 w-1/3 animate-pulse rounded bg-neutral-100" />
        <div class="h-24 animate-pulse rounded bg-neutral-100" />
      </div>
    </div>

    <div v-else-if="erro" class="py-20 text-center">
      <p class="text-sm text-neutral-600">{{ erro }}</p>
      <RouterLink :to="{ name: 'home' }" class="btn-secundario mt-4">Voltar para a home</RouterLink>
    </div>

    <div v-else-if="produto" class="grid gap-8 lg:grid-cols-2">
      <div>
        <div class="overflow-hidden rounded-xl bg-neutral-100">
          <img
            v-if="produto.imagens[imagemAtual]"
            :src="produto.imagens[imagemAtual].url"
            :alt="produto.nome"
            class="aspect-[4/5] w-full object-cover"
          />
          <div v-else class="flex aspect-[4/5] items-center justify-center text-sm text-neutral-400">
            Sem foto
          </div>
        </div>

        <div v-if="produto.imagens.length > 1" class="mt-3 flex gap-2 overflow-x-auto">
          <button
            v-for="(imagem, indice) in produto.imagens"
            :key="imagem.id"
            type="button"
            class="h-20 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition"
            :class="indice === imagemAtual ? 'border-primaria' : 'border-transparent opacity-70'"
            :aria-label="`Ver foto ${indice + 1}`"
            @click="imagemAtual = indice"
          >
            <img :src="imagem.url" alt="" class="h-full w-full object-cover" />
          </button>
        </div>
      </div>

      <div>
        <RouterLink
          :to="{ name: 'categoria', params: { slug: produto.categoria.slug } }"
          class="text-xs uppercase tracking-wide text-neutral-500 hover:text-primaria"
        >
          {{ produto.categoria.nome }}
        </RouterLink>

        <h1 class="mt-1 text-2xl font-bold">{{ produto.nome }}</h1>

        <div class="mt-4">
          <p v-if="temDesconto" class="text-sm text-neutral-400 line-through">
            {{ moeda(produto.preco) }}
          </p>
          <p class="text-3xl font-bold">{{ moeda(precoFinal) }}</p>
          <p class="text-sm text-neutral-500">
            em até 3x de {{ moeda(precoFinal / 3) }} sem juros, ou no Pix
          </p>
        </div>

        <div class="mt-6">
          <p class="rotulo">Cor: <span class="font-normal">{{ corSelecionada }}</span></p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="opcao in cores"
              :key="opcao.cor"
              type="button"
              class="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition"
              :class="[
                opcao.cor === corSelecionada
                  ? 'border-primaria ring-1 ring-primaria'
                  : 'border-neutral-300',
                !opcao.disponivel && 'opacity-40',
              ]"
              @click="selecionarCor(opcao.cor)"
            >
              <span
                v-if="opcao.corHex"
                class="h-4 w-4 rounded-full border border-neutral-300"
                :style="{ backgroundColor: opcao.corHex }"
              />
              {{ opcao.cor }}
            </button>
          </div>
        </div>

        <div class="mt-6">
          <p class="rotulo">Tamanho</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="opcao in tamanhos"
              :key="opcao.tamanho"
              type="button"
              :disabled="opcao.disponivel === 0"
              class="min-w-12 rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:text-neutral-300 disabled:line-through"
              :class="
                opcao.tamanho === tamanhoSelecionado
                  ? 'border-primaria ring-1 ring-primaria'
                  : 'border-neutral-300'
              "
              @click="tamanhoSelecionado = opcao.tamanho"
            >
              {{ opcao.tamanho }}
            </button>
          </div>

          <p
            v-if="variacaoSelecionada && variacaoSelecionada.disponivel > 0 && variacaoSelecionada.disponivel <= 3"
            class="mt-2 text-xs font-medium text-amber-700"
          >
            Últimas {{ variacaoSelecionada.disponivel }} peças nesta combinação.
          </p>
        </div>

        <div class="mt-6 flex items-center gap-4">
          <div class="flex items-center rounded-lg border border-neutral-300">
            <button
              type="button"
              class="px-3 py-2 text-lg"
              aria-label="Diminuir quantidade"
              @click="quantidade = Math.max(1, quantidade - 1)"
            >
              −
            </button>
            <span class="w-10 text-center text-sm font-medium">{{ quantidade }}</span>
            <button
              type="button"
              class="px-3 py-2 text-lg"
              aria-label="Aumentar quantidade"
              :disabled="quantidade >= (variacaoSelecionada?.disponivel ?? 1)"
              @click="quantidade = Math.min(variacaoSelecionada?.disponivel ?? 1, quantidade + 1)"
            >
              +
            </button>
          </div>
          <span class="text-sm text-neutral-500">
            {{ variacaoSelecionada?.disponivel ?? 0 }} disponíveis
          </span>
        </div>

        <div class="mt-6 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            class="btn-primario flex-1"
            :disabled="!podeComprar"
            @click="adicionarAoCarrinho(true)"
          >
            {{ podeComprar ? 'Comprar agora' : 'Indisponível' }}
          </button>
          <button
            type="button"
            class="btn-secundario flex-1"
            :disabled="!podeComprar"
            @click="adicionarAoCarrinho(false)"
          >
            Adicionar à sacola
          </button>
        </div>

        <p v-if="adicionado" class="mt-3 text-sm font-medium text-emerald-700">
          Adicionado à sacola.
          <RouterLink :to="{ name: 'carrinho' }" class="underline">Ver sacola</RouterLink>
        </p>

        <div v-if="produto.descricao" class="mt-8 border-t border-neutral-200 pt-6">
          <h2 class="text-sm font-semibold">Descrição</h2>
          <p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-neutral-600">
            {{ produto.descricao }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
