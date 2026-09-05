<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';

interface CategoriaAdmin {
  id: number;
  nome: string;
  slug: string;
  ordem: number;
  ativa: boolean;
  _count: { produtos: number };
}

const categorias = ref<CategoriaAdmin[]>([]);
const carregando = ref(true);
const salvando = ref(false);
const erro = ref('');
const confirmandoExclusao = ref<number | null>(null);

const formulario = reactive({ id: null as number | null, nome: '', ordem: 0, ativa: true });

async function carregar() {
  carregando.value = true;
  try {
    const { data } = await http.get<CategoriaAdmin[]>('/admin/categorias');
    categorias.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar as categorias.');
  } finally {
    carregando.value = false;
  }
}

function editar(categoria: CategoriaAdmin) {
  Object.assign(formulario, {
    id: categoria.id,
    nome: categoria.nome,
    ordem: categoria.ordem,
    ativa: categoria.ativa,
  });
}

function limpar() {
  Object.assign(formulario, { id: null, nome: '', ordem: 0, ativa: true });
}

async function salvar() {
  if (formulario.nome.trim().length < 2) {
    erro.value = 'Informe o nome da categoria.';
    return;
  }

  salvando.value = true;
  erro.value = '';
  try {
    const corpo = { nome: formulario.nome.trim(), ordem: formulario.ordem, ativa: formulario.ativa };

    if (formulario.id) {
      await http.put(`/admin/categorias/${formulario.id}`, corpo);
    } else {
      await http.post('/admin/categorias', corpo);
    }

    limpar();
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível salvar a categoria.');
  } finally {
    salvando.value = false;
  }
}

async function excluir(id: number) {
  erro.value = '';
  try {
    await http.delete(`/admin/categorias/${id}`);
    confirmandoExclusao.value = null;
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível excluir a categoria.');
    confirmandoExclusao.value = null;
  }
}

onMounted(carregar);
</script>

<template>
  <div>
    <h1 class="text-lg font-bold">Categorias</h1>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <div class="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
      <div class="cartao overflow-x-auto p-0">
        <p v-if="carregando" class="p-5 text-sm text-neutral-500">Carregando...</p>

        <p v-else-if="!categorias.length" class="p-5 text-sm text-neutral-500">
          Nenhuma categoria cadastrada. Crie a primeira ao lado.
        </p>

        <table v-else class="w-full text-left text-sm">
          <thead class="bg-neutral-50 text-xs uppercase text-neutral-500">
            <tr>
              <th class="px-4 py-3">Nome</th>
              <th class="px-4 py-3">Endereço</th>
              <th class="px-4 py-3 text-right">Ordem</th>
              <th class="px-4 py-3 text-right">Produtos</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="categoria in categorias" :key="categoria.id" class="border-t border-neutral-100">
              <td class="px-4 py-3 font-medium">{{ categoria.nome }}</td>
              <td class="px-4 py-3 font-mono text-xs text-neutral-500">/{{ categoria.slug }}</td>
              <td class="px-4 py-3 text-right">{{ categoria.ordem }}</td>
              <td class="px-4 py-3 text-right">{{ categoria._count.produtos }}</td>
              <td class="px-4 py-3">
                <span
                  class="rounded-full px-2 py-0.5 text-xs font-semibold"
                  :class="categoria.ativa ? 'bg-emerald-100 text-emerald-800' : 'bg-neutral-200 text-neutral-600'"
                >
                  {{ categoria.ativa ? 'Ativa' : 'Oculta' }}
                </span>
              </td>
              <td class="px-4 py-3 text-right">
                <div v-if="confirmandoExclusao === categoria.id" class="flex justify-end gap-2">
                  <button type="button" class="text-xs font-semibold text-red-600 underline" @click="excluir(categoria.id)">
                    Confirmar
                  </button>
                  <button type="button" class="text-xs underline" @click="confirmandoExclusao = null">
                    Cancelar
                  </button>
                </div>
                <div v-else class="flex justify-end gap-3">
                  <button type="button" class="text-xs font-medium underline" @click="editar(categoria)">
                    Editar
                  </button>
                  <button
                    type="button"
                    class="text-xs text-neutral-500 underline hover:text-red-600"
                    @click="confirmandoExclusao = categoria.id"
                  >
                    Excluir
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <form class="cartao h-fit" @submit.prevent="salvar">
        <h2 class="text-sm font-semibold">
          {{ formulario.id ? 'Editar categoria' : 'Nova categoria' }}
        </h2>

        <div class="mt-4 space-y-4">
          <div>
            <label class="rotulo" for="nome">Nome</label>
            <input id="nome" v-model="formulario.nome" class="campo" required />
          </div>

          <div>
            <label class="rotulo" for="ordem">Ordem no menu</label>
            <input id="ordem" v-model.number="formulario.ordem" type="number" min="0" class="campo" />
          </div>

          <label class="flex items-center gap-2 text-sm">
            <input v-model="formulario.ativa" type="checkbox" class="rounded text-primaria focus:ring-primaria" />
            Visível na loja
          </label>
        </div>

        <div class="mt-5 flex gap-2">
          <button v-if="formulario.id" type="button" class="btn-secundario flex-1" @click="limpar">
            Cancelar
          </button>
          <button type="submit" class="btn-primario flex-1" :disabled="salvando">
            {{ salvando ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>

        <p class="mt-3 text-xs text-neutral-500">
          Categorias com produtos não podem ser excluídas — desative-as para tirar do menu.
        </p>
      </form>
    </div>
  </div>
</template>
