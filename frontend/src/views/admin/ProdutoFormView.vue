<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { Categoria, ImagemProdutoForm, ProdutoForm, VariacaoForm } from '@/api/tipos';
import UploadImagens from '@/components/UploadImagens.vue';

// Marcas de acentuação separadas pelo NFD (U+0300 a U+036F).
const ACENTOS = /[\u0300-\u036f]/g;

const route = useRoute();
const router = useRouter();

const idProduto = computed(() => (route.params.id ? Number(route.params.id) : null));
const editando = computed(() => idProduto.value !== null);

const categorias = ref<Categoria[]>([]);
const carregando = ref(true);
const salvando = ref(false);
const erro = ref('');
const sucesso = ref('');

const produto = reactive<ProdutoForm>({
  nome: '',
  descricao: '',
  preco: 0,
  precoPromocional: null,
  categoriaId: 0,
  ativo: true,
  destaque: false,
  pesoGramas: 300,
  alturaCm: 4,
  larguraCm: 20,
  comprimentoCm: 25,
  imagens: [],
  variacoes: [],
});

// ---------- Imagens ----------
const arrastando = ref<number | null>(null);

function aoSoltar(destino: number) {
  const origem = arrastando.value;
  arrastando.value = null;
  if (origem === null || origem === destino) return;

  const lista = [...produto.imagens];
  const [movida] = lista.splice(origem, 1);
  lista.splice(destino, 0, movida);
  produto.imagens = lista.map((img, indice) => ({ ...img, ordem: indice }));
}

function adicionarImagens(novas: { url: string; publicId: string }[]) {
  const base = produto.imagens.length;
  produto.imagens.push(
    ...novas.map((img, indice) => ({ url: img.url, publicId: img.publicId, ordem: base + indice })),
  );
}

function removerImagem(indice: number) {
  produto.imagens.splice(indice, 1);
  produto.imagens = produto.imagens.map((img, i) => ({ ...img, ordem: i }));
}

// ---------- Variações ----------
function sugerirSku(variacao: VariacaoForm): string {
  const parte = (texto: string) =>
    texto
      .normalize('NFD')
      .replace(ACENTOS, '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4);

  return [parte(produto.nome) || 'PROD', parte(variacao.tamanho), parte(variacao.cor)]
    .filter(Boolean)
    .join('-');
}

function adicionarVariacao() {
  produto.variacoes.push({
    tamanho: '',
    cor: '',
    corHex: null,
    sku: '',
    estoque: 0,
    estoqueMinimo: 2,
    ativo: true,
  });
}

function removerVariacao(indice: number) {
  produto.variacoes.splice(indice, 1);
}

/** Gera a grade completa a partir de listas de tamanhos e cores, poupando digitação. */
const grade = reactive({ tamanhos: 'P, M, G, GG', cores: '' });

function gerarGrade() {
  const tamanhos = grade.tamanhos.split(',').map((t) => t.trim()).filter(Boolean);
  const cores = grade.cores.split(',').map((c) => c.trim()).filter(Boolean);
  if (!tamanhos.length || !cores.length) {
    erro.value = 'Informe ao menos um tamanho e uma cor para gerar a grade.';
    return;
  }

  erro.value = '';
  for (const cor of cores) {
    for (const tamanho of tamanhos) {
      const jaExiste = produto.variacoes.some((v) => v.tamanho === tamanho && v.cor === cor);
      if (jaExiste) continue;

      const nova: VariacaoForm = {
        tamanho,
        cor,
        corHex: null,
        sku: '',
        estoque: 0,
        estoqueMinimo: 2,
        ativo: true,
      };
      nova.sku = sugerirSku(nova);
      produto.variacoes.push(nova);
    }
  }
}

// ---------- Carga e gravação ----------
onMounted(async () => {
  try {
    const { data } = await http.get<(Categoria & { ativa: boolean })[]>('/admin/categorias');
    categorias.value = data;

    if (!editando.value) {
      produto.categoriaId = data[0]?.id ?? 0;
      carregando.value = false;
      return;
    }

    const { data: existente } = await http.get<
      ProdutoForm & { imagens: ImagemProdutoForm[]; variacoes: VariacaoForm[] }
    >(`/admin/produtos/${idProduto.value}`);

    Object.assign(produto, {
      ...existente,
      descricao: existente.descricao ?? '',
      precoPromocional: existente.precoPromocional ?? null,
    });
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar o produto.');
  } finally {
    carregando.value = false;
  }
});

function validar(): string | null {
  if (produto.nome.trim().length < 2) return 'Informe o nome do produto.';
  if (!produto.categoriaId) return 'Escolha uma categoria.';
  if (produto.preco <= 0) return 'Informe um preço maior que zero.';
  if (produto.precoPromocional !== null && produto.precoPromocional >= produto.preco) {
    return 'O preço promocional precisa ser menor que o preço normal.';
  }
  if (!produto.variacoes.length) return 'Cadastre ao menos uma variação (tamanho e cor).';

  const skus = new Set<string>();
  for (const variacao of produto.variacoes) {
    if (!variacao.tamanho.trim() || !variacao.cor.trim()) {
      return 'Toda variação precisa de tamanho e cor.';
    }
    const sku = variacao.sku.trim() || sugerirSku(variacao);
    if (skus.has(sku)) return `SKU repetido: ${sku}. Cada variação precisa de um SKU único.`;
    skus.add(sku);
  }
  return null;
}

async function salvar() {
  const problema = validar();
  if (problema) {
    erro.value = problema;
    return;
  }

  salvando.value = true;
  erro.value = '';
  sucesso.value = '';

  const corpo = {
    ...produto,
    descricao: produto.descricao?.trim() || null,
    precoPromocional: produto.precoPromocional || null,
    imagens: produto.imagens.map((img, indice) => ({ ...img, ordem: indice })),
    variacoes: produto.variacoes.map((v) => ({ ...v, sku: v.sku.trim() || sugerirSku(v) })),
  };

  try {
    if (editando.value) {
      await http.put(`/admin/produtos/${idProduto.value}`, corpo);
      sucesso.value = 'Produto atualizado.';
    } else {
      const { data } = await http.post<{ id: number }>('/admin/produtos', corpo);
      await router.replace({ name: 'admin-produto-editar', params: { id: data.id } });
      sucesso.value = 'Produto criado.';
    }
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível salvar o produto.');
  } finally {
    salvando.value = false;
  }
}
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-bold">{{ editando ? 'Editar produto' : 'Novo produto' }}</h1>
      <RouterLink :to="{ name: 'admin-produtos' }" class="text-sm underline">Voltar</RouterLink>
    </div>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>

    <form v-else class="mt-6 space-y-6" @submit.prevent="salvar">
      <p v-if="erro" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
      <p v-if="sucesso" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{{ sucesso }}</p>

      <!-- Dados básicos -->
      <section class="cartao">
        <h2 class="text-sm font-semibold">Dados básicos</h2>

        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="rotulo" for="nome">Nome</label>
            <input id="nome" v-model="produto.nome" class="campo" required />
          </div>

          <div class="sm:col-span-2">
            <label class="rotulo" for="descricao">Descrição</label>
            <textarea id="descricao" v-model="produto.descricao" rows="4" class="campo" />
          </div>

          <div>
            <label class="rotulo" for="categoria">Categoria</label>
            <select id="categoria" v-model.number="produto.categoriaId" class="campo">
              <option v-for="categoria in categorias" :key="categoria.id" :value="categoria.id">
                {{ categoria.nome }}
              </option>
            </select>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="rotulo" for="preco">Preço (R$)</label>
              <input
                id="preco"
                v-model.number="produto.preco"
                type="number"
                step="0.01"
                min="0"
                class="campo"
                required
              />
            </div>
            <div>
              <label class="rotulo" for="promocional">Promocional</label>
              <input
                id="promocional"
                v-model.number="produto.precoPromocional"
                type="number"
                step="0.01"
                min="0"
                class="campo"
                placeholder="Opcional"
              />
            </div>
          </div>

          <div class="flex items-center gap-6 sm:col-span-2">
            <label class="flex items-center gap-2 text-sm">
              <input v-model="produto.ativo" type="checkbox" class="rounded text-primaria focus:ring-primaria" />
              Visível na loja
            </label>
            <label class="flex items-center gap-2 text-sm">
              <input v-model="produto.destaque" type="checkbox" class="rounded text-primaria focus:ring-primaria" />
              Destacar na home
            </label>
          </div>
        </div>
      </section>

      <!-- Imagens -->
      <section class="cartao">
        <h2 class="text-sm font-semibold">Fotos</h2>
        <p class="mt-1 text-xs text-neutral-500">
          Arraste para reordenar. A primeira foto é a que aparece na vitrine.
        </p>

        <ul v-if="produto.imagens.length" class="mt-4 flex flex-wrap gap-3">
          <li
            v-for="(imagem, indice) in produto.imagens"
            :key="imagem.url"
            draggable="true"
            class="relative h-32 w-24 cursor-move overflow-hidden rounded-lg border-2 bg-neutral-100"
            :class="arrastando === indice ? 'border-primaria opacity-50' : 'border-transparent'"
            @dragstart="arrastando = indice"
            @dragover.prevent
            @drop="aoSoltar(indice)"
            @dragend="arrastando = null"
          >
            <img :src="imagem.url" alt="" class="h-full w-full object-cover" />

            <span
              v-if="indice === 0"
              class="absolute left-1 top-1 rounded bg-primaria px-1.5 py-0.5 text-[10px] font-bold text-primaria-contraste"
            >
              Capa
            </span>

            <button
              type="button"
              class="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-neutral-600 hover:text-red-600"
              aria-label="Remover foto"
              @click="removerImagem(indice)"
            >
              <svg class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
                <path stroke-linecap="round" d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </li>
        </ul>

        <div class="mt-4 max-w-sm">
          <UploadImagens pasta="produtos" @enviado="adicionarImagens" />
        </div>
      </section>

      <!-- Variações -->
      <section class="cartao">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold">Variações e estoque</h2>
          <button type="button" class="text-xs font-medium underline" @click="adicionarVariacao">
            Adicionar variação
          </button>
        </div>

        <div class="mt-4 grid gap-3 rounded-lg bg-neutral-50 p-3 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label class="rotulo text-xs" for="grade-tamanhos">Tamanhos</label>
            <input id="grade-tamanhos" v-model="grade.tamanhos" class="campo" placeholder="P, M, G, GG" />
          </div>
          <div>
            <label class="rotulo text-xs" for="grade-cores">Cores</label>
            <input id="grade-cores" v-model="grade.cores" class="campo" placeholder="Preto, Branco" />
          </div>
          <div class="flex items-end">
            <button type="button" class="btn-secundario w-full sm:w-auto" @click="gerarGrade">
              Gerar grade
            </button>
          </div>
        </div>

        <div v-if="produto.variacoes.length" class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[720px] text-left text-sm">
            <thead class="text-xs uppercase text-neutral-500">
              <tr>
                <th class="py-2 pr-3">Tamanho</th>
                <th class="py-2 pr-3">Cor</th>
                <th class="py-2 pr-3">Hex</th>
                <th class="py-2 pr-3">SKU</th>
                <th class="py-2 pr-3">Estoque</th>
                <th class="py-2 pr-3">Mín.</th>
                <th class="py-2 pr-3">Ativa</th>
                <th class="py-2"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(variacao, indice) in produto.variacoes" :key="indice" class="border-t border-neutral-100">
                <td class="py-2 pr-3">
                  <input v-model="variacao.tamanho" class="campo py-1.5" style="width: 5rem" />
                </td>
                <td class="py-2 pr-3">
                  <input v-model="variacao.cor" class="campo py-1.5" style="width: 8rem" />
                </td>
                <td class="py-2 pr-3">
                  <input
                    v-model="variacao.corHex"
                    type="color"
                    class="h-9 w-12 cursor-pointer rounded border border-neutral-300"
                  />
                </td>
                <td class="py-2 pr-3">
                  <input
                    v-model="variacao.sku"
                    class="campo py-1.5 font-mono text-xs"
                    style="width: 10rem"
                    :placeholder="sugerirSku(variacao)"
                  />
                </td>
                <td class="py-2 pr-3">
                  <input
                    v-model.number="variacao.estoque"
                    type="number"
                    min="0"
                    class="campo py-1.5"
                    style="width: 5rem"
                  />
                </td>
                <td class="py-2 pr-3">
                  <input
                    v-model.number="variacao.estoqueMinimo"
                    type="number"
                    min="0"
                    class="campo py-1.5"
                    style="width: 4.5rem"
                  />
                </td>
                <td class="py-2 pr-3">
                  <input v-model="variacao.ativo" type="checkbox" class="rounded text-primaria focus:ring-primaria" />
                </td>
                <td class="py-2 text-right">
                  <button
                    type="button"
                    class="text-xs text-neutral-500 underline hover:text-red-600"
                    @click="removerVariacao(indice)"
                  >
                    Remover
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <p v-else class="mt-4 text-sm text-neutral-500">
          Nenhuma variação. Use "Gerar grade" ou adicione uma a uma.
        </p>
      </section>

      <!-- Envio -->
      <section class="cartao">
        <h2 class="text-sm font-semibold">Dados de envio</h2>
        <p class="mt-1 text-xs text-neutral-500">
          Usados na cotação do Melhor Envio. Informe as medidas da embalagem, não da peça.
        </p>

        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label class="rotulo" for="peso">Peso (g)</label>
            <input id="peso" v-model.number="produto.pesoGramas" type="number" min="1" class="campo" />
          </div>
          <div>
            <label class="rotulo" for="altura">Altura (cm)</label>
            <input id="altura" v-model.number="produto.alturaCm" type="number" min="1" class="campo" />
          </div>
          <div>
            <label class="rotulo" for="largura">Largura (cm)</label>
            <input id="largura" v-model.number="produto.larguraCm" type="number" min="1" class="campo" />
          </div>
          <div>
            <label class="rotulo" for="comprimento">Comprimento (cm)</label>
            <input id="comprimento" v-model.number="produto.comprimentoCm" type="number" min="1" class="campo" />
          </div>
        </div>
      </section>

      <div class="flex gap-3">
        <RouterLink :to="{ name: 'admin-produtos' }" class="btn-secundario">Cancelar</RouterLink>
        <button type="submit" class="btn-primario flex-1 sm:flex-none" :disabled="salvando">
          {{ salvando ? 'Salvando...' : 'Salvar produto' }}
        </button>
      </div>
    </form>
  </div>
</template>
