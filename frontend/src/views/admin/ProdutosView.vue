<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';
import { moeda } from '@/composables/useFormato';
import PlanilhaProdutos from '@/components/PlanilhaProdutos.vue';

interface LinhaProduto {
  id: number;
  nome: string;
  ativo: boolean;
  destaque: boolean;
  preco: number;
  categoria: string;
  imagem: string | null;
  estoqueTotal: number;
  totalVariacoes: number;
}

const produtos = ref<LinhaProduto[]>([]);
const busca = ref('');
const pagina = ref(1);
const totalPaginas = ref(1);
const carregando = ref(true);
const erro = ref('');
const aviso = ref('');
const confirmandoExclusao = ref<number | null>(null);

async function carregar() {
  carregando.value = true;
  erro.value = '';
  try {
    const { data } = await http.get<{ itens: LinhaProduto[]; totalPaginas: number }>(
      '/admin/produtos',
      { params: { busca: busca.value || undefined, pagina: pagina.value, porPagina: 20 } },
    );
    produtos.value = data.itens;
    totalPaginas.value = data.totalPaginas;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar os produtos.');
  } finally {
    carregando.value = false;
  }
}

async function excluir(id: number) {
  erro.value = '';
  aviso.value = '';
  try {
    const resposta = await http.delete<{ desativado?: boolean; mensagem?: string }>(
      `/admin/produtos/${id}`,
    );
    if (resposta.data?.mensagem) aviso.value = resposta.data.mensagem;
    confirmandoExclusao.value = null;
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível excluir o produto.');
  }
}

function buscar() {
  pagina.value = 1;
  void carregar();
}

function mudarPagina(destino: number) {
  pagina.value = destino;
  void carregar();
}

onMounted(carregar);
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-bold">Produtos</h1>
      <RouterLink :to="{ name: 'admin-produto-novo' }" class="btn-primario">Novo produto</RouterLink>
    </div>

    <form class="mt-4 flex max-w-md gap-2" @submit.prevent="buscar">
      <input v-model="busca" class="campo" placeholder="Buscar por nome" type="search" />
      <button type="submit" class="btn-secundario">Buscar</button>
    </form>

    <PlanilhaProdutos @importado="carregar" />

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
    <p v-if="aviso" class="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-800">{{ aviso }}</p>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>

    <div v-else-if="!produtos.length" class="cartao mt-6 text-center">
      <p class="text-sm text-neutral-500">Nenhum produto cadastrado.</p>
      <RouterLink :to="{ name: 'admin-produto-novo' }" class="btn-primario mt-4">
        Cadastrar o primeiro
      </RouterLink>
    </div>

    <div v-else class="cartao mt-6 overflow-x-auto p-0">
      <table class="w-full text-left text-sm">
        <thead class="bg-neutral-50 text-xs uppercase text-neutral-500">
          <tr>
            <th class="px-4 py-3">Produto</th>
            <th class="px-4 py-3">Categoria</th>
            <th class="px-4 py-3 text-right">Preço</th>
            <th class="px-4 py-3 text-right">Estoque</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="produto in produtos" :key="produto.id" class="border-t border-neutral-100">
            <td class="px-4 py-3">
              <div class="flex items-center gap-3">
                <div class="h-12 w-10 shrink-0 overflow-hidden rounded bg-neutral-100">
                  <img v-if="produto.imagem" :src="produto.imagem" alt="" class="h-full w-full object-cover" />
                </div>
                <div>
                  <p class="font-medium">{{ produto.nome }}</p>
                  <p class="text-xs text-neutral-500">{{ produto.totalVariacoes }} variação(ões)</p>
                </div>
              </div>
            </td>
            <td class="px-4 py-3 text-neutral-600">{{ produto.categoria }}</td>
            <td class="px-4 py-3 text-right font-medium">{{ moeda(produto.preco) }}</td>
            <td class="px-4 py-3 text-right" :class="produto.estoqueTotal === 0 && 'font-bold text-red-600'">
              {{ produto.estoqueTotal }}
            </td>
            <td class="px-4 py-3">
              <span
                class="rounded-full px-2 py-0.5 text-xs font-semibold"
                :class="produto.ativo ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'"
              >
                {{ produto.ativo ? 'Ativo' : 'Inativo' }}
              </span>
              <span
                v-if="produto.destaque"
                class="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800"
              >
                Destaque
              </span>
            </td>
            <td class="px-4 py-3 text-right">
              <div v-if="confirmandoExclusao === produto.id" class="flex justify-end gap-2">
                <button type="button" class="text-xs font-semibold text-red-600 underline" @click="excluir(produto.id)">
                  Confirmar
                </button>
                <button type="button" class="text-xs underline" @click="confirmandoExclusao = null">
                  Cancelar
                </button>
              </div>
              <div v-else class="flex justify-end gap-3">
                <RouterLink
                  :to="{ name: 'admin-produto-editar', params: { id: produto.id } }"
                  class="text-xs font-medium underline"
                >
                  Editar
                </RouterLink>
                <button
                  type="button"
                  class="text-xs text-neutral-500 underline hover:text-red-600"
                  @click="confirmandoExclusao = produto.id"
                >
                  Excluir
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <nav v-if="totalPaginas > 1" class="mt-6 flex items-center justify-center gap-3">
      <button type="button" class="btn-secundario px-3 py-2" :disabled="pagina <= 1" @click="mudarPagina(pagina - 1)">
        Anterior
      </button>
      <span class="text-sm text-neutral-600">{{ pagina }} de {{ totalPaginas }}</span>
      <button
        type="button"
        class="btn-secundario px-3 py-2"
        :disabled="pagina >= totalPaginas"
        @click="mudarPagina(pagina + 1)"
      >
        Próxima
      </button>
    </nav>
  </div>
</template>
