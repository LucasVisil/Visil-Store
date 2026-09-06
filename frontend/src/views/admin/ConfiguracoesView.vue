<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';
import { useConfigStore } from '@/stores/config';
import UploadImagens from '@/components/UploadImagens.vue';

const configStore = useConfigStore();

const formulario = reactive({
  nomeLoja: '',
  logoUrl: null as string | null,
  corPrimaria: '#111111',
  corSecundaria: '#F5F5F5',
  whatsapp: '',
  instagram: '',
  cnpj: '',
  politicaTroca: '',
});

const carregando = ref(true);
const salvando = ref(false);
const erro = ref('');
const sucesso = ref('');

const senha = reactive({ atual: '', nova: '', confirmacao: '' });
const salvandoSenha = ref(false);
const erroSenha = ref('');
const sucessoSenha = ref('');

onMounted(async () => {
  try {
    const { data } = await http.get<typeof formulario>('/admin/config');
    Object.assign(formulario, {
      ...data,
      whatsapp: data.whatsapp ?? '',
      instagram: data.instagram ?? '',
      cnpj: data.cnpj ?? '',
      politicaTroca: data.politicaTroca ?? '',
    });
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar a configuração.');
  } finally {
    carregando.value = false;
  }
});

function definirLogo(imagens: { url: string }[]) {
  formulario.logoUrl = imagens[0]?.url ?? formulario.logoUrl;
}

async function salvar() {
  salvando.value = true;
  erro.value = '';
  sucesso.value = '';
  try {
    await http.put('/admin/config', {
      nomeLoja: formulario.nomeLoja.trim(),
      logoUrl: formulario.logoUrl || null,
      corPrimaria: formulario.corPrimaria,
      corSecundaria: formulario.corSecundaria,
      whatsapp: formulario.whatsapp.trim() || null,
      instagram: formulario.instagram.trim() || null,
      cnpj: formulario.cnpj.trim() || null,
      politicaTroca: formulario.politicaTroca.trim() || null,
    });

    // Recarrega a configuração pública para o tema mudar sem refresh.
    await configStore.carregar();
    sucesso.value = 'Configuração salva. As mudanças já valem na loja.';
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível salvar a configuração.');
  } finally {
    salvando.value = false;
  }
}

async function trocarSenha() {
  erroSenha.value = '';
  sucessoSenha.value = '';

  // Conferência local: erro de digitação não precisa de ida ao servidor.
  if (senha.nova !== senha.confirmacao) {
    erroSenha.value = 'A nova senha e a confirmação não são iguais.';
    return;
  }

  salvandoSenha.value = true;
  try {
    await http.put('/admin/senha', { senhaAtual: senha.atual, senhaNova: senha.nova });
    senha.atual = '';
    senha.nova = '';
    senha.confirmacao = '';
    sucessoSenha.value = 'Senha alterada. Use a nova no próximo acesso.';
  } catch (e) {
    erroSenha.value = mensagemDeErro(e, 'Não foi possível alterar a senha.');
  } finally {
    salvandoSenha.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-lg font-bold">Configurações da loja</h1>
    <p class="mt-1 text-sm text-neutral-600">
      Identidade visual e dados de contato. Tudo aqui é lido pela loja em tempo de execução.
    </p>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>

    <form v-else class="mt-6 max-w-2xl space-y-6" @submit.prevent="salvar">
      <p v-if="erro" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
      <p v-if="sucesso" class="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{{ sucesso }}</p>

      <section class="cartao">
        <h2 class="text-sm font-semibold">Identidade</h2>

        <div class="mt-4 space-y-4">
          <div>
            <label class="rotulo" for="nome-loja">Nome da loja</label>
            <input id="nome-loja" v-model="formulario.nomeLoja" class="campo" required />
          </div>

          <div>
            <p class="rotulo">Logo</p>
            <div class="flex flex-wrap items-center gap-4">
              <div
                v-if="formulario.logoUrl"
                class="flex h-16 w-32 items-center justify-center rounded-lg border border-neutral-200 bg-white p-2"
              >
                <img :src="formulario.logoUrl" alt="Logo" class="max-h-full max-w-full object-contain" />
              </div>
              <div class="w-56">
                <UploadImagens
                  pasta="loja"
                  :multiplo="false"
                  rotulo="Enviar logo"
                  @enviado="definirLogo"
                />
              </div>
              <button
                v-if="formulario.logoUrl"
                type="button"
                class="text-xs underline"
                @click="formulario.logoUrl = null"
              >
                Remover
              </button>
            </div>
            <p class="mt-2 text-xs text-neutral-500">
              Sem logo, o nome da loja aparece como texto no cabeçalho.
            </p>
          </div>

          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="rotulo" for="cor-primaria">Cor principal</label>
              <div class="flex gap-2">
                <input
                  id="cor-primaria"
                  v-model="formulario.corPrimaria"
                  type="color"
                  class="h-10 w-14 cursor-pointer rounded border border-neutral-300"
                />
                <input v-model="formulario.corPrimaria" class="campo font-mono uppercase" maxlength="7" />
              </div>
              <p class="mt-1 text-xs text-neutral-500">Botões, links e destaques.</p>
            </div>

            <div>
              <label class="rotulo" for="cor-secundaria">Cor de fundo</label>
              <div class="flex gap-2">
                <input
                  id="cor-secundaria"
                  v-model="formulario.corSecundaria"
                  type="color"
                  class="h-10 w-14 cursor-pointer rounded border border-neutral-300"
                />
                <input v-model="formulario.corSecundaria" class="campo font-mono uppercase" maxlength="7" />
              </div>
              <p class="mt-1 text-xs text-neutral-500">Rodapé e blocos de apoio.</p>
            </div>
          </div>

          <div class="rounded-lg border border-neutral-200 p-4">
            <p class="text-xs font-medium text-neutral-500">Prévia</p>
            <div
              class="mt-2 flex items-center gap-3 rounded-lg p-4"
              :style="{ backgroundColor: formulario.corSecundaria }"
            >
              <span
                class="rounded-lg px-4 py-2 text-sm font-semibold"
                :style="{ backgroundColor: formulario.corPrimaria, color: '#fff' }"
              >
                Comprar agora
              </span>
              <span class="text-sm" :style="{ color: formulario.corPrimaria }">Link de destaque</span>
            </div>
          </div>
        </div>
      </section>

      <section class="cartao">
        <h2 class="text-sm font-semibold">Contato e dados legais</h2>

        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label class="rotulo" for="whatsapp">WhatsApp</label>
            <input id="whatsapp" v-model="formulario.whatsapp" class="campo" placeholder="11999998888" />
          </div>
          <div>
            <label class="rotulo" for="instagram">Instagram</label>
            <input id="instagram" v-model="formulario.instagram" class="campo" placeholder="@sualoja" />
          </div>
          <div class="sm:col-span-2">
            <label class="rotulo" for="cnpj">CNPJ</label>
            <input id="cnpj" v-model="formulario.cnpj" class="campo" placeholder="00.000.000/0001-00" />
          </div>
          <div class="sm:col-span-2">
            <label class="rotulo" for="politica">Política de trocas e devoluções</label>
            <textarea id="politica" v-model="formulario.politicaTroca" rows="5" class="campo" />
            <p class="mt-1 text-xs text-neutral-500">
              Aparece na página de política de privacidade da loja.
            </p>
          </div>
        </div>
      </section>

      <button type="submit" class="btn-primario" :disabled="salvando">
        {{ salvando ? 'Salvando...' : 'Salvar configurações' }}
      </button>
    </form>

    <!-- Formulário separado: senha é da sua conta, não da loja, e o envio é outro. -->
    <form v-if="!carregando" class="mt-6 max-w-2xl" @submit.prevent="trocarSenha">
      <section class="cartao">
        <h2 class="text-sm font-semibold">Sua conta</h2>
        <p class="mt-1 text-xs text-neutral-500">
          Troca a senha de acesso ao painel. Você continua logado depois de salvar.
        </p>

        <p v-if="erroSenha" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {{ erroSenha }}
        </p>
        <p v-if="sucessoSenha" class="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
          {{ sucessoSenha }}
        </p>

        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="rotulo" for="senha-atual">Senha atual</label>
            <input
              id="senha-atual"
              v-model="senha.atual"
              type="password"
              class="campo"
              autocomplete="current-password"
              required
            />
          </div>
          <div>
            <label class="rotulo" for="senha-nova">Nova senha</label>
            <input
              id="senha-nova"
              v-model="senha.nova"
              type="password"
              class="campo"
              autocomplete="new-password"
              minlength="8"
              required
            />
            <p class="mt-1 text-xs text-neutral-500">No mínimo 8 caracteres.</p>
          </div>
          <div>
            <label class="rotulo" for="senha-confirmacao">Repita a nova senha</label>
            <input
              id="senha-confirmacao"
              v-model="senha.confirmacao"
              type="password"
              class="campo"
              autocomplete="new-password"
              minlength="8"
              required
            />
          </div>
        </div>

        <button type="submit" class="btn-primario mt-4" :disabled="salvandoSenha">
          {{ salvandoSenha ? 'Alterando...' : 'Alterar senha' }}
        </button>
      </section>
    </form>
  </div>
</template>
