<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAdminAuthStore } from '@/stores/auth';
import { useConfigStore } from '@/stores/config';

const auth = useAdminAuthStore();
const configStore = useConfigStore();
const router = useRouter();

const menuAberto = ref(false);
const nomeLoja = computed(() => configStore.config?.nomeLoja ?? 'Painel');

// `exato` só para a visão geral: sua rota é /admin, prefixo de todas as outras.
const itens = [
  { nome: 'admin-dashboard', rotulo: 'Visão geral', exato: true },
  { nome: 'admin-pedidos', rotulo: 'Pedidos' },
  { nome: 'admin-produtos', rotulo: 'Produtos' },
  { nome: 'admin-categorias', rotulo: 'Categorias' },
  { nome: 'admin-banners', rotulo: 'Banners' },
  { nome: 'admin-config', rotulo: 'Configurações' },
];

const ATIVO = 'bg-primaria text-primaria-contraste hover:bg-primaria';

function sair() {
  auth.sair();
  void router.push({ name: 'admin-login' });
}
</script>

<template>
  <div class="min-h-screen bg-neutral-50">
    <header class="border-b border-neutral-200 bg-white">
      <div class="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <button
          type="button"
          class="p-2 md:hidden"
          aria-label="Abrir menu"
          @click="menuAberto = !menuAberto"
        >
          <svg class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
            <path stroke-linecap="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <img
          v-if="configStore.config?.logoUrl"
          :src="configStore.config.logoUrl"
          :alt="nomeLoja"
          class="h-8 w-8 shrink-0 rounded-full object-cover"
        />
        <p class="text-sm font-bold">{{ nomeLoja }} · Painel</p>

        <div class="ml-auto flex items-center gap-3">
          <RouterLink :to="{ name: 'home' }" class="hidden text-xs underline sm:block" target="_blank">
            Ver loja
          </RouterLink>
          <span class="hidden text-xs text-neutral-500 sm:block">{{ auth.admin?.nome }}</span>
          <button type="button" class="text-xs font-medium underline" @click="sair">Sair</button>
        </div>
      </div>
    </header>

    <div class="mx-auto flex max-w-7xl gap-6 px-4 py-6">
      <aside
        class="w-56 shrink-0"
        :class="menuAberto ? 'fixed inset-x-4 top-16 z-30 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg' : 'hidden md:block'"
      >
        <nav>
          <ul class="space-y-1">
            <li v-for="item in itens" :key="item.nome">
              <RouterLink
                :to="{ name: item.nome }"
                class="block rounded-lg px-3 py-2 text-sm font-medium text-neutral-600 transition hover:bg-neutral-100"
                :active-class="item.exato ? '' : ATIVO"
                :exact-active-class="ATIVO"
                @click="menuAberto = false"
              >
                {{ item.rotulo }}
              </RouterLink>
            </li>
          </ul>
        </nav>
      </aside>

      <main class="min-w-0 flex-1">
        <RouterView />
      </main>
    </div>
  </div>
</template>
