<script setup lang="ts">
import { ref } from 'vue';
import { http, mensagemDeErro } from '@/api/http';

/**
 * Upload direto do navegador para o Cloudinary usando assinatura do backend.
 * A imagem nunca passa pela nossa API nem vira base64 no banco — o que fica
 * guardado é só a URL final.
 */
const props = withDefaults(
  defineProps<{
    pasta?: 'produtos' | 'banners' | 'loja';
    multiplo?: boolean;
    rotulo?: string;
  }>(),
  { pasta: 'produtos', multiplo: true, rotulo: 'Enviar imagens' },
);

const emit = defineEmits<{
  (e: 'enviado', imagens: { url: string; publicId: string }[]): void;
}>();

const enviando = ref(false);
const erro = ref('');
const progresso = ref(0);

interface Assinatura {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  pasta: string;
  assinatura: string;
}

async function enviarArquivo(arquivo: File, assinatura: Assinatura) {
  const corpo = new FormData();
  corpo.append('file', arquivo);
  corpo.append('api_key', assinatura.apiKey);
  corpo.append('timestamp', String(assinatura.timestamp));
  corpo.append('folder', assinatura.pasta);
  corpo.append('signature', assinatura.assinatura);

  const resposta = await fetch(
    `https://api.cloudinary.com/v1_1/${assinatura.cloudName}/image/upload`,
    { method: 'POST', body: corpo },
  );

  if (!resposta.ok) {
    // O Cloudinary responde {"error":{"message":"..."}}. Sem desempacotar isso a
    // falha chegava ao lojista como um texto cru — ou como mensagem genérica.
    const corpoErro = await resposta.text();
    let motivo = '';
    try {
      motivo = (JSON.parse(corpoErro) as { error?: { message?: string } }).error?.message ?? '';
    } catch {
      motivo = '';
    }
    throw new Error(
      motivo
        ? `O Cloudinary recusou "${arquivo.name}": ${motivo}`
        : `O Cloudinary recusou "${arquivo.name}" (HTTP ${resposta.status}).`,
    );
  }

  const dados = (await resposta.json()) as { secure_url: string; public_id: string };
  return { url: dados.secure_url, publicId: dados.public_id };
}

async function aoSelecionar(evento: Event) {
  const alvo = evento.target as HTMLInputElement;
  const arquivos = [...(alvo.files ?? [])];
  if (!arquivos.length) return;

  const grandeDemais = arquivos.find((a) => a.size > 10 * 1024 * 1024);
  if (grandeDemais) {
    erro.value = `"${grandeDemais.name}" passa de 10 MB. Reduza a imagem antes de enviar.`;
    alvo.value = '';
    return;
  }

  enviando.value = true;
  erro.value = '';
  progresso.value = 0;

  try {
    // Uma assinatura por lote: ela é válida para todos os arquivos da mesma pasta.
    const { data: assinatura } = await http.post<Assinatura>('/admin/uploads/assinatura', {
      pasta: props.pasta,
    });

    const enviadas: { url: string; publicId: string }[] = [];
    for (const arquivo of arquivos) {
      enviadas.push(await enviarArquivo(arquivo, assinatura));
      progresso.value = Math.round((enviadas.length / arquivos.length) * 100);
    }

    emit('enviado', enviadas);
  } catch (e) {
    // Erro vindo da nossa API já tem mensagem própria; o do Cloudinary chega como
    // Error simples e vira o padrão, preservando o motivo real da recusa.
    erro.value = mensagemDeErro(
      e,
      e instanceof Error && e.message ? e.message : 'Falha no envio da imagem.',
    );
  } finally {
    enviando.value = false;
    alvo.value = '';
  }
}
</script>

<template>
  <div>
    <label
      class="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-neutral-300 px-4 py-6 text-center transition hover:border-primaria"
      :class="enviando && 'pointer-events-none opacity-60'"
    >
      <svg class="h-6 w-6 text-neutral-400" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" d="M12 16V4m0 0L8 8m4-4 4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </svg>
      <span class="mt-2 text-sm font-medium">
        {{ enviando ? `Enviando... ${progresso}%` : rotulo }}
      </span>
      <span class="mt-0.5 text-xs text-neutral-500">JPG, PNG ou WEBP até 10 MB</span>
      <input
        type="file"
        class="sr-only"
        accept="image/*"
        :multiple="multiplo"
        :disabled="enviando"
        @change="aoSelecionar"
      />
    </label>

    <p v-if="erro" class="erro-campo">{{ erro }}</p>
  </div>
</template>
