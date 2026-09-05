<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';
import UploadImagens from '@/components/UploadImagens.vue';

interface BannerAdmin {
  id: number;
  imagemUrl: string;
  linkUrl: string | null;
  ordem: number;
  ativo: boolean;
}

const banners = ref<BannerAdmin[]>([]);
const carregando = ref(true);
const erro = ref('');
const confirmandoExclusao = ref<number | null>(null);

async function carregar() {
  carregando.value = true;
  try {
    const { data } = await http.get<BannerAdmin[]>('/admin/banners');
    banners.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar os banners.');
  } finally {
    carregando.value = false;
  }
}

async function criar(imagens: { url: string }[]) {
  erro.value = '';
  try {
    let proximaOrdem = banners.value.length;
    for (const imagem of imagens) {
      await http.post('/admin/banners', {
        imagemUrl: imagem.url,
        ordem: proximaOrdem++,
        ativo: true,
      });
    }
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível criar o banner.');
  }
}

async function atualizar(banner: BannerAdmin) {
  erro.value = '';
  try {
    await http.put(`/admin/banners/${banner.id}`, {
      linkUrl: banner.linkUrl?.trim() || null,
      ordem: banner.ordem,
      ativo: banner.ativo,
    });
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível atualizar o banner.');
    await carregar();
  }
}

async function excluir(id: number) {
  erro.value = '';
  try {
    await http.delete(`/admin/banners/${id}`);
    confirmandoExclusao.value = null;
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível excluir o banner.');
  }
}

onMounted(carregar);
</script>

<template>
  <div>
    <h1 class="text-lg font-bold">Banners da home</h1>
    <p class="mt-1 text-sm text-neutral-600">
      Imagens do carrossel no topo da loja. Use proporção 21:7 (ex.: 1680 × 560 px).
    </p>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <div class="mt-6 max-w-md">
      <UploadImagens pasta="banners" rotulo="Enviar banner" @enviado="criar" />
    </div>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>

    <p v-else-if="!banners.length" class="mt-6 text-sm text-neutral-500">
      Nenhum banner cadastrado. A home mostra os produtos diretamente.
    </p>

    <ul v-else class="mt-6 space-y-4">
      <li v-for="banner in banners" :key="banner.id" class="cartao">
        <div class="grid gap-4 sm:grid-cols-[200px_1fr]">
          <div class="overflow-hidden rounded-lg bg-neutral-100">
            <img :src="banner.imagemUrl" alt="" class="aspect-[21/7] w-full object-cover" />
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label class="rotulo" :for="`link-${banner.id}`">Link ao clicar (opcional)</label>
              <input
                :id="`link-${banner.id}`"
                v-model="banner.linkUrl"
                class="campo"
                placeholder="/categoria/camisetas"
                @blur="atualizar(banner)"
              />
            </div>

            <div>
              <label class="rotulo" :for="`ordem-${banner.id}`">Ordem</label>
              <input
                :id="`ordem-${banner.id}`"
                v-model.number="banner.ordem"
                type="number"
                min="0"
                class="campo"
                @change="atualizar(banner)"
              />
            </div>

            <div class="flex items-end justify-between gap-3">
              <label class="flex items-center gap-2 text-sm">
                <input
                  v-model="banner.ativo"
                  type="checkbox"
                  class="rounded text-primaria focus:ring-primaria"
                  @change="atualizar(banner)"
                />
                Ativo
              </label>

              <div v-if="confirmandoExclusao === banner.id" class="flex gap-2">
                <button type="button" class="text-xs font-semibold text-red-600 underline" @click="excluir(banner.id)">
                  Confirmar
                </button>
                <button type="button" class="text-xs underline" @click="confirmandoExclusao = null">
                  Cancelar
                </button>
              </div>
              <button
                v-else
                type="button"
                class="text-xs text-neutral-500 underline hover:text-red-600"
                @click="confirmandoExclusao = banner.id"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      </li>
    </ul>
  </div>
</template>
