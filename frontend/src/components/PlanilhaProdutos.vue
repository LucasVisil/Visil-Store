<script setup lang="ts">
import { computed, ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';

interface Relatorio {
  simulacao: boolean;
  linhasLidas: number;
  produtosCriados: string[];
  produtosAtualizados: string[];
  variacoesCriadas: string[];
  variacoesAtualizadas: string[];
  estoqueIgnorado: string[];
  erros: { linha: number; mensagem: string }[];
}

const emit = defineEmits<{ importado: [] }>();

const campoArquivo = ref<HTMLInputElement>();
const arquivo = ref<File | null>(null);
const relatorio = ref<Relatorio | null>(null);
const baixando = ref(false);
const enviando = ref(false);
const erro = ref('');
const sucesso = ref('');

const temErros = computed(() => (relatorio.value?.erros.length ?? 0) > 0);
const nadaAFazer = computed(() => {
  const r = relatorio.value;
  if (!r) return true;
  return (
    r.produtosCriados.length === 0 &&
    r.produtosAtualizados.length === 0 &&
    r.variacoesCriadas.length === 0 &&
    r.variacoesAtualizadas.length === 0
  );
});

async function baixar() {
  baixando.value = true;
  erro.value = '';
  try {
    const { data } = await http.get('/admin/produtos/planilha', { responseType: 'blob' });
    const url = URL.createObjectURL(data as Blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `produtos-${new Date().toISOString().slice(0, 10)}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    // A resposta de erro vem como blob aqui, então não dá para ler a mensagem do servidor.
    erro.value = 'Não foi possível gerar a planilha.';
  } finally {
    baixando.value = false;
  }
}

function escolherArquivo(evento: Event) {
  const selecionado = (evento.target as HTMLInputElement).files?.[0] ?? null;
  if (!selecionado) return;

  arquivo.value = selecionado;
  relatorio.value = null;
  sucesso.value = '';
  // Simula assim que o arquivo entra: ninguém deveria aplicar sem antes ver o que muda.
  enviar(false);
}

async function enviar(confirmar: boolean) {
  if (!arquivo.value) return;

  enviando.value = true;
  erro.value = '';
  sucesso.value = '';
  try {
    const formulario = new FormData();
    formulario.append('arquivo', arquivo.value);

    const { data } = await http.post<Relatorio>('/admin/produtos/planilha', formulario, {
      params: { confirmar },
      timeout: 120_000,
    });
    relatorio.value = data;

    if (confirmar && data.erros.length === 0) {
      sucesso.value = 'Catálogo atualizado.';
      arquivo.value = null;
      if (campoArquivo.value) campoArquivo.value.value = '';
      emit('importado');
    }
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível processar a planilha.');
    relatorio.value = null;
  } finally {
    enviando.value = false;
  }
}

function cancelar() {
  arquivo.value = null;
  relatorio.value = null;
  erro.value = '';
  sucesso.value = '';
  if (campoArquivo.value) campoArquivo.value.value = '';
}
</script>

<template>
  <section class="cartao mt-6">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-sm font-semibold">Atualização em massa por planilha</h2>
        <p class="mt-1 text-xs text-neutral-500">
          Baixe o catálogo em Excel, edite e suba de volta. Você vê o que vai mudar antes de aplicar.
        </p>
      </div>

      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-secundario" :disabled="baixando" @click="baixar">
          {{ baixando ? 'Gerando...' : 'Baixar planilha' }}
        </button>
        <button
          type="button"
          class="btn-secundario"
          :disabled="enviando"
          @click="campoArquivo?.click()"
        >
          {{ enviando ? 'Lendo...' : 'Subir planilha' }}
        </button>
        <input
          ref="campoArquivo"
          type="file"
          accept=".xlsx"
          class="hidden"
          @change="escolherArquivo"
        />
      </div>
    </div>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
    <p v-if="sucesso" class="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
      {{ sucesso }}
    </p>

    <div v-if="relatorio" class="mt-4 rounded-lg border border-neutral-200 p-4">
      <p class="text-xs font-medium uppercase tracking-wide text-neutral-500">
        {{ relatorio.simulacao ? 'Simulação — nada foi gravado ainda' : 'Resultado' }}
      </p>
      <p class="mt-1 text-sm text-neutral-600">
        {{ relatorio.linhasLidas }} linha(s) lida(s) em <strong>{{ arquivo?.name }}</strong>
      </p>

      <dl class="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-lg bg-neutral-50 p-3">
          <dt class="text-xs text-neutral-500">Produtos novos</dt>
          <dd class="text-lg font-semibold">{{ relatorio.produtosCriados.length }}</dd>
        </div>
        <div class="rounded-lg bg-neutral-50 p-3">
          <dt class="text-xs text-neutral-500">Produtos atualizados</dt>
          <dd class="text-lg font-semibold">{{ relatorio.produtosAtualizados.length }}</dd>
        </div>
        <div class="rounded-lg bg-neutral-50 p-3">
          <dt class="text-xs text-neutral-500">Variações novas</dt>
          <dd class="text-lg font-semibold">{{ relatorio.variacoesCriadas.length }}</dd>
        </div>
        <div class="rounded-lg bg-neutral-50 p-3">
          <dt class="text-xs text-neutral-500">Variações atualizadas</dt>
          <dd class="text-lg font-semibold">{{ relatorio.variacoesAtualizadas.length }}</dd>
        </div>
      </dl>

      <details v-if="relatorio.produtosCriados.length" class="mt-3 text-sm">
        <summary class="cursor-pointer text-neutral-600">Ver produtos que serão criados</summary>
        <ul class="mt-2 list-inside list-disc text-neutral-600">
          <li v-for="p in relatorio.produtosCriados" :key="p">{{ p }}</li>
        </ul>
      </details>

      <p
        v-if="relatorio.estoqueIgnorado.length"
        class="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"
      >
        Estoque ignorado em {{ relatorio.estoqueIgnorado.length }} variação(ões) que já existiam —
        o valor da planilha seria um retrato antigo. Ajuste o estoque pela tela do produto.
      </p>

      <div v-if="temErros" class="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
        <p class="font-medium">
          {{ relatorio.erros.length }} problema(s). Nada foi aplicado — corrija e suba de novo.
        </p>
        <ul class="mt-2 space-y-1">
          <li v-for="(item, indice) in relatorio.erros.slice(0, 15)" :key="indice">
            Linha {{ item.linha }}: {{ item.mensagem }}
          </li>
        </ul>
        <p v-if="relatorio.erros.length > 15" class="mt-2 text-xs">
          e mais {{ relatorio.erros.length - 15 }}...
        </p>
      </div>

      <p v-else-if="nadaAFazer" class="mt-3 text-sm text-neutral-500">
        A planilha não muda nada no catálogo.
      </p>

      <div v-if="relatorio.simulacao" class="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          class="btn-primario"
          :disabled="enviando || temErros || nadaAFazer"
          @click="enviar(true)"
        >
          {{ enviando ? 'Aplicando...' : 'Aplicar mudanças' }}
        </button>
        <button type="button" class="btn-secundario" @click="cancelar">Cancelar</button>
      </div>
    </div>
  </section>
</template>
