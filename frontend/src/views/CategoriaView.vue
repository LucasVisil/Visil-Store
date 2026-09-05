<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { http } from '@/api/http';
import type { ProdutoResumo } from '@/api/tipos';
import ProdutoCard from '@/components/ProdutoCard.vue';

const route = useRoute();
const router = useRouter();

const produtos = ref<ProdutoResumo[]>([]);
const total = ref(0);
const totalPaginas = ref(1);
const carregando = ref(true);

const pagina = computed(() => Number(route.query.pagina ?? 1));
const slugCategoria = computed(() => route.params.slug as string | undefined);
const termoBusca = computed(() => route.query.q as string | undefined);

const titulo = computed(() => {
  if (termoBusca.value) return `Resultados para "${termoBusca.value}"`;
  return produtos.value[0]?.categoria.nome ?? 'Produtos';
});

async function carregar() {
  carregando.value = true;
  try {
    const { data } = await http.get<{ itens: ProdutoResumo[]; total: number; totalPaginas: number }>(
      '/produtos',
      {
        params: {
          categoria: slugCategoria.value,
          busca: termoBusca.value,
          pagina: pagina.value,
          porPagina: 24,
        },
      },
    );
    produtos.value = data.itens;
    total.value = data.total;
    totalPaginas.value = data.totalPaginas;
  } finally {
    carregando.value = false;
  }
}

function irParaPagina(destino: number) {
  void router.push({ query: { ...route.query, pagina: destino } });
}

watch(() => [route.params.slug, route.query.q, route.query.pagina], carregar, { immediate: true });
</script>

<template>
  <div class="mx-auto max-w-6xl px-4 py-8">
    <h1 class="text-xl font-bold">{{ titulo }}</h1>
    <p v-if="!carregando" class="mt-1 text-sm text-neutral-500">
      {{ total }} {{ total === 1 ? 'produto encontrado' : 'produtos encontrados' }}
    </p>

    <div v-if="carregando" class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      <div v-for="n in 8" :key="n" class="aspect-[4/5] animate-pulse rounded-xl bg-neutral-100" />
    </div>

    <template v-else>
      <div
        v-if="produtos.length"
        class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
      >
        <ProdutoCard v-for="produto in produtos" :key="produto.id" :produto="produto" />
      </div>

      <div v-else class="py-20 text-center">
        <p class="text-sm text-neutral-500">Nenhum produto encontrado.</p>
        <RouterLink :to="{ name: 'home' }" class="btn-secundario mt-4">
          Voltar para a home
        </RouterLink>
      </div>

      <nav v-if="totalPaginas > 1" class="mt-10 flex items-center justify-center gap-2">
        <button
          class="btn-secundario px-3 py-2"
          :disabled="pagina <= 1"
          type="button"
          @click="irParaPagina(pagina - 1)"
        >
          Anterior
        </button>
        <span class="text-sm text-neutral-600">Página {{ pagina }} de {{ totalPaginas }}</span>
        <button
          class="btn-secundario px-3 py-2"
          :disabled="pagina >= totalPaginas"
          type="button"
          @click="irParaPagina(pagina + 1)"
        >
          Próxima
        </button>
      </nav>
    </template>
  </div>
</template>
