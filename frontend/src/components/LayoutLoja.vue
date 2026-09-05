<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { http } from '@/api/http';
import type { Categoria } from '@/api/tipos';
import { useConfigStore } from '@/stores/config';
import { useCarrinhoStore } from '@/stores/carrinho';
import { useAuthStore } from '@/stores/auth';

const configStore = useConfigStore();
const carrinho = useCarrinhoStore();
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const categorias = ref<Categoria[]>([]);
const menuAberto = ref(false);
const termoBusca = ref((route.query.q as string) ?? '');

const config = computed(() => configStore.config);
const anoAtual = new Date().getFullYear();

const linkWhatsapp = computed(() => {
  const numero = config.value?.whatsapp?.replace(/\D/g, '');
  return numero ? `https://wa.me/55${numero}` : null;
});

const linkInstagram = computed(() => {
  const perfil = config.value?.instagram?.replace('@', '').trim();
  return perfil ? `https://instagram.com/${perfil}` : null;
});

onMounted(async () => {
  try {
    const { data } = await http.get<Categoria[]>('/categorias');
    categorias.value = data;
  } catch {
    categorias.value = [];
  }
});

function buscar() {
  const termo = termoBusca.value.trim();
  if (!termo) return;
  menuAberto.value = false;
  void router.push({ name: 'busca', query: { q: termo } });
}
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <header class="sticky top-0 z-40 border-b border-neutral-200 bg-white">
      <div class="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <button
          class="p-2 md:hidden"
          type="button"
          aria-label="Abrir menu"
          @click="menuAberto = !menuAberto"
        >
          <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <RouterLink :to="{ name: 'home' }" class="flex shrink-0 items-center gap-2">
          <img
            v-if="config?.logoUrl"
            :src="config.logoUrl"
            :alt="config.nomeLoja"
            class="h-9 w-9 shrink-0 rounded-full object-cover"
          />
          <span v-else class="text-lg font-bold tracking-tight">
            {{ config?.nomeLoja ?? 'Loja' }}
          </span>
        </RouterLink>

        <form class="ml-auto hidden max-w-md flex-1 md:flex" @submit.prevent="buscar">
          <input
            v-model="termoBusca"
            type="search"
            placeholder="Buscar produtos"
            class="campo rounded-r-none"
            aria-label="Buscar produtos"
          />
          <button type="submit" class="btn-primario rounded-l-none px-4" aria-label="Buscar">
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" />
              <path stroke-linecap="round" d="m20 20-3.5-3.5" />
            </svg>
          </button>
        </form>

        <nav class="ml-auto flex items-center gap-1 md:ml-0">
          <RouterLink
            :to="{ name: auth.logado ? 'minha-conta' : 'login' }"
            class="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-neutral-100 sm:block"
          >
            {{ auth.logado ? auth.usuario?.nome.split(' ')[0] : 'Entrar' }}
          </RouterLink>

          <RouterLink
            :to="{ name: 'rastrear' }"
            class="hidden rounded-lg px-3 py-2 text-sm font-medium hover:bg-neutral-100 sm:block"
          >
            Meu pedido
          </RouterLink>

          <RouterLink
            :to="{ name: 'carrinho' }"
            class="relative rounded-lg p-2 hover:bg-neutral-100"
            aria-label="Abrir carrinho"
          >
            <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l2.4 12.3a2 2 0 0 0 2 1.7h7.7a2 2 0 0 0 2-1.6L20 7H6" />
              <circle cx="10" cy="20" r="1.2" />
              <circle cx="17" cy="20" r="1.2" />
            </svg>
            <span
              v-if="carrinho.totalItens > 0"
              class="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primaria px-1 text-[11px] font-bold text-primaria-contraste"
            >
              {{ carrinho.totalItens }}
            </span>
          </RouterLink>
        </nav>
      </div>

      <nav class="hidden border-t border-neutral-100 md:block">
        <ul class="mx-auto flex max-w-6xl gap-6 px-4 py-2 text-sm">
          <li v-for="categoria in categorias" :key="categoria.id">
            <RouterLink
              :to="{ name: 'categoria', params: { slug: categoria.slug } }"
              class="font-medium text-neutral-600 hover:text-primaria"
              active-class="text-primaria"
            >
              {{ categoria.nome }}
            </RouterLink>
          </li>
        </ul>
      </nav>

      <div v-if="menuAberto" class="border-t border-neutral-100 md:hidden">
        <form class="flex p-4" @submit.prevent="buscar">
          <input
            v-model="termoBusca"
            type="search"
            placeholder="Buscar produtos"
            class="campo rounded-r-none"
            aria-label="Buscar produtos"
          />
          <button type="submit" class="btn-primario rounded-l-none px-4">Buscar</button>
        </form>
        <ul class="space-y-1 px-4 pb-4">
          <li v-for="categoria in categorias" :key="categoria.id">
            <RouterLink
              :to="{ name: 'categoria', params: { slug: categoria.slug } }"
              class="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-neutral-100"
              @click="menuAberto = false"
            >
              {{ categoria.nome }}
            </RouterLink>
          </li>
          <li class="border-t border-neutral-100 pt-2">
            <RouterLink
              :to="{ name: auth.logado ? 'minha-conta' : 'login' }"
              class="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-neutral-100"
              @click="menuAberto = false"
            >
              {{ auth.logado ? 'Minha conta' : 'Entrar ou cadastrar' }}
            </RouterLink>
          </li>
          <li>
            <RouterLink
              :to="{ name: 'rastrear' }"
              class="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-neutral-100"
              @click="menuAberto = false"
            >
              Acompanhar pedido
            </RouterLink>
          </li>
        </ul>
      </div>
    </header>

    <main class="flex-1">
      <RouterView />
    </main>

    <footer class="mt-16 border-t border-neutral-200 bg-secundaria">
      <div class="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p class="text-sm font-bold">{{ config?.nomeLoja ?? 'Loja' }}</p>
          <p v-if="config?.cnpj" class="mt-1 text-xs text-neutral-600">CNPJ {{ config.cnpj }}</p>
        </div>

        <div>
          <p class="text-sm font-semibold">Ajuda</p>
          <ul class="mt-2 space-y-1 text-sm text-neutral-600">
            <li>
              <RouterLink :to="{ name: 'rastrear' }" class="hover:text-primaria">
                Acompanhar pedido
              </RouterLink>
            </li>
            <li>
              <RouterLink :to="{ name: 'privacidade' }" class="hover:text-primaria">
                Política de privacidade
              </RouterLink>
            </li>
          </ul>
        </div>

        <div>
          <p class="text-sm font-semibold">Contato</p>
          <ul class="mt-2 space-y-1 text-sm text-neutral-600">
            <li v-if="linkWhatsapp">
              <a :href="linkWhatsapp" target="_blank" rel="noopener" class="hover:text-primaria">
                WhatsApp {{ config?.whatsapp }}
              </a>
            </li>
            <li v-if="linkInstagram">
              <a :href="linkInstagram" target="_blank" rel="noopener" class="hover:text-primaria">
                Instagram {{ config?.instagram }}
              </a>
            </li>
          </ul>
        </div>
      </div>

      <p class="border-t border-neutral-200 px-4 py-4 text-center text-xs text-neutral-500">
        © {{ anoAtual }} {{ config?.nomeLoja ?? 'Loja' }}. Todos os direitos reservados.
      </p>
    </footer>
  </div>
</template>
