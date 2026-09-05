<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { http } from '@/api/http';
import type { Banner, Categoria, ProdutoResumo } from '@/api/tipos';
import CarrosselBanners from '@/components/CarrosselBanners.vue';
import ProdutoCard from '@/components/ProdutoCard.vue';

const banners = ref<Banner[]>([]);
const destaques = ref<ProdutoResumo[]>([]);
const novidades = ref<ProdutoResumo[]>([]);
const categorias = ref<Categoria[]>([]);
const carregando = ref(true);
const falhou = ref(false);

async function recarregar() {
  carregando.value = true;
  falhou.value = false;
  try {
    const [respBanners, respDestaques, respNovidades, respCategorias] = await Promise.all([
      http.get<Banner[]>('/banners'),
      http.get<{ itens: ProdutoResumo[] }>('/produtos', { params: { destaque: true, porPagina: 8 } }),
      http.get<{ itens: ProdutoResumo[] }>('/produtos', { params: { porPagina: 8 } }),
      http.get<Categoria[]>('/categorias'),
    ]);

    banners.value = respBanners.data;
    destaques.value = respDestaques.data.itens;
    novidades.value = respNovidades.data.itens;
    categorias.value = respCategorias.data;
  } catch {
    // API fora do ar ou aparelho offline: a home mostra o aviso em vez de quebrar.
    falhou.value = true;
  } finally {
    carregando.value = false;
  }
}

onMounted(recarregar);
</script>

<template>
  <div>
    <CarrosselBanners :banners="banners" />

    <div v-if="carregando" class="mx-auto max-w-6xl px-4 py-12">
      <div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        <div v-for="n in 8" :key="n" class="aspect-[4/5] animate-pulse rounded-xl bg-neutral-100" />
      </div>
    </div>

    <template v-else>
      <section v-if="categorias.length" class="mx-auto max-w-6xl px-4 pt-10">
        <h2 class="text-lg font-bold">Categorias</h2>
        <div class="mt-4 flex flex-wrap gap-2">
          <RouterLink
            v-for="categoria in categorias"
            :key="categoria.id"
            :to="{ name: 'categoria', params: { slug: categoria.slug } }"
            class="rounded-full border border-neutral-300 px-4 py-2 text-sm font-medium transition hover:border-primaria hover:text-primaria"
          >
            {{ categoria.nome }}
          </RouterLink>
        </div>
      </section>

      <section v-if="destaques.length" class="mx-auto max-w-6xl px-4 pt-12">
        <h2 class="text-lg font-bold">Destaques</h2>
        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <ProdutoCard v-for="produto in destaques" :key="produto.id" :produto="produto" />
        </div>
      </section>

      <section v-if="novidades.length" class="mx-auto max-w-6xl px-4 pt-12">
        <h2 class="text-lg font-bold">Novidades</h2>
        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <ProdutoCard v-for="produto in novidades" :key="produto.id" :produto="produto" />
        </div>
      </section>

      <div v-if="falhou" class="mx-auto max-w-6xl px-4 py-20 text-center">
        <p class="text-sm text-neutral-600">
          Não conseguimos carregar o catálogo agora. Verifique sua conexão e tente de novo.
        </p>
        <button type="button" class="btn-secundario mt-4" @click="recarregar">
          Tentar novamente
        </button>
      </div>

      <p
        v-else-if="!destaques.length && !novidades.length"
        class="mx-auto max-w-6xl px-4 py-20 text-center text-sm text-neutral-500"
      >
        Ainda não há produtos publicados nesta loja.
      </p>
    </template>
  </div>
</template>
