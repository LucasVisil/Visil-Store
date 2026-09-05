<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { mensagemDeErro } from '@/api/http';
import { useAdminAuthStore } from '@/stores/auth';
import { useConfigStore } from '@/stores/config';

const auth = useAdminAuthStore();
const configStore = useConfigStore();
const router = useRouter();
const route = useRoute();

const formulario = reactive({ email: '', senha: '' });
const erro = ref('');
const enviando = ref(false);

async function entrar() {
  enviando.value = true;
  erro.value = '';
  try {
    await auth.entrar(formulario.email, formulario.senha);
    const destino = (route.query.destino as string) ?? '/admin';
    await router.replace(destino);
  } catch (e) {
    erro.value = mensagemDeErro(e, 'E-mail ou senha incorretos.');
  } finally {
    enviando.value = false;
  }
}
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-neutral-100 px-4">
    <div class="w-full max-w-sm">
      <div class="text-center">
        <img
          v-if="configStore.config?.logoUrl"
          :src="configStore.config.logoUrl"
          :alt="configStore.config.nomeLoja"
          class="mx-auto h-16 w-16 rounded-full object-cover"
        />
        <h1 class="mt-3 text-lg font-bold">
          {{ configStore.config?.nomeLoja ?? 'Loja' }}
        </h1>
        <p class="text-sm text-neutral-500">Painel administrativo</p>
      </div>

      <form class="mt-6 rounded-xl border border-neutral-200 bg-white p-6" @submit.prevent="entrar">
        <div>
          <label class="rotulo" for="email">E-mail</label>
          <input
            id="email"
            v-model="formulario.email"
            type="email"
            class="campo"
            autocomplete="username"
            required
          />
        </div>

        <div class="mt-4">
          <label class="rotulo" for="senha">Senha</label>
          <input
            id="senha"
            v-model="formulario.senha"
            type="password"
            class="campo"
            autocomplete="current-password"
            required
          />
        </div>

        <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

        <button type="submit" class="btn-primario mt-6 w-full" :disabled="enviando">
          {{ enviando ? 'Entrando...' : 'Entrar' }}
        </button>
      </form>

      <p class="mt-4 text-center text-xs text-neutral-500">
        Após 5 tentativas erradas o acesso é bloqueado temporariamente.
      </p>
    </div>
  </div>
</template>
