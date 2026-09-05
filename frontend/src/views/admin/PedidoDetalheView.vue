<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { PedidoAdminDetalhe, StatusPedido } from '@/api/tipos';
import { cep as formatarCep, CORES_STATUS, cpf as formatarCpf, dataHora, moeda, ROTULOS_STATUS, telefone as formatarTelefone } from '@/composables/useFormato';

const route = useRoute();
const id = Number(route.params.id);

const pedido = ref<PedidoAdminDetalhe | null>(null);
const carregando = ref(true);
const erro = ref('');
const aviso = ref('');
const processando = ref(false);

/** Mesmas transições permitidas pelo backend, para não oferecer botão que vai falhar. */
const TRANSICOES: Record<StatusPedido, StatusPedido[]> = {
  PENDENTE: ['PAGO', 'CANCELADO'],
  PAGO: ['SEPARACAO', 'CANCELADO'],
  SEPARACAO: ['ENVIADO', 'CANCELADO'],
  ENVIADO: ['ENTREGUE'],
  ENTREGUE: [],
  CANCELADO: [],
};

const proximosStatus = computed(() =>
  pedido.value ? TRANSICOES[pedido.value.status] : [],
);

const podeGerarEtiqueta = computed(
  () => pedido.value && ['PAGO', 'SEPARACAO'].includes(pedido.value.status) && !pedido.value.melhorEnvioId,
);

async function carregar() {
  carregando.value = true;
  try {
    const { data } = await http.get<PedidoAdminDetalhe>(`/admin/pedidos/${id}`);
    pedido.value = data;
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível carregar o pedido.');
  } finally {
    carregando.value = false;
  }
}

async function mudarStatus(status: StatusPedido) {
  processando.value = true;
  erro.value = '';
  aviso.value = '';
  try {
    await http.put(`/admin/pedidos/${id}/status`, { status });
    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível alterar o status.');
  } finally {
    processando.value = false;
  }
}

async function gerarEtiqueta() {
  processando.value = true;
  erro.value = '';
  aviso.value = '';
  try {
    const { data } = await http.post<{ modalidadeColeta: string | null }>(
      `/admin/pedidos/${id}/etiqueta`,
    );

    aviso.value =
      data.modalidadeColeta === 'agencia'
        ? 'Etiqueta gerada. Esta transportadora exige postagem em agência.'
        : 'Etiqueta gerada. A transportadora fará a coleta no endereço de origem.';

    await carregar();
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível gerar a etiqueta.');
  } finally {
    processando.value = false;
  }
}

onMounted(carregar);
</script>

<template>
  <div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-lg font-bold">Pedido</h1>
      <RouterLink :to="{ name: 'admin-pedidos' }" class="text-sm underline">Voltar</RouterLink>
    </div>

    <p v-if="carregando" class="mt-6 text-sm text-neutral-500">Carregando...</p>
    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>
    <p v-if="aviso" class="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-800">{{ aviso }}</p>

    <div v-if="pedido" class="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
      <div class="space-y-6">
        <section class="cartao">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="font-mono text-base font-bold">{{ pedido.protocolo }}</p>
              <p class="text-xs text-neutral-500">Feito em {{ dataHora(pedido.criadoEm) }}</p>
            </div>
            <span class="rounded-full px-3 py-1 text-xs font-semibold" :class="CORES_STATUS[pedido.status]">
              {{ ROTULOS_STATUS[pedido.status] }}
            </span>
          </div>

          <div v-if="proximosStatus.length" class="mt-5 flex flex-wrap gap-2 border-t border-neutral-100 pt-4">
            <button
              v-for="status in proximosStatus"
              :key="status"
              type="button"
              class="text-sm"
              :class="status === 'CANCELADO' ? 'btn-secundario text-red-600' : 'btn-primario'"
              :disabled="processando"
              @click="mudarStatus(status)"
            >
              Marcar como {{ ROTULOS_STATUS[status].toLowerCase() }}
            </button>
          </div>
        </section>

        <section class="cartao">
          <h2 class="text-sm font-semibold">Itens</h2>

          <div class="mt-3 overflow-x-auto">
            <table class="w-full text-left text-sm">
              <thead class="text-xs uppercase text-neutral-500">
                <tr>
                  <th class="py-2 pr-3">Produto</th>
                  <th class="py-2 pr-3">SKU</th>
                  <th class="py-2 pr-3 text-right">Qtd.</th>
                  <th class="py-2 pr-3 text-right">Unitário</th>
                  <th class="py-2 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in pedido.itens" :key="item.id" class="border-t border-neutral-100">
                  <td class="py-2 pr-3">
                    <p class="font-medium">{{ item.produto }}</p>
                    <p class="text-xs text-neutral-500">{{ item.tamanho }} · {{ item.cor }}</p>
                  </td>
                  <td class="py-2 pr-3 font-mono text-xs">{{ item.sku }}</td>
                  <td class="py-2 pr-3 text-right">{{ item.quantidade }}</td>
                  <td class="py-2 pr-3 text-right">{{ moeda(item.precoUnitario) }}</td>
                  <td class="py-2 text-right font-semibold">
                    {{ moeda(item.precoUnitario * item.quantidade) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <dl class="mt-4 space-y-1 border-t border-neutral-200 pt-4 text-sm">
            <div class="flex justify-between">
              <dt class="text-neutral-600">Subtotal</dt>
              <dd>{{ moeda(pedido.subtotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-neutral-600">
                Frete<span v-if="pedido.freteServico"> · {{ pedido.freteServico }}</span>
              </dt>
              <dd>{{ moeda(pedido.frete) }}</dd>
            </div>
            <div class="flex justify-between pt-1 text-base font-bold">
              <dt>Total</dt>
              <dd>{{ moeda(pedido.total) }}</dd>
            </div>
          </dl>
        </section>

        <section class="cartao">
          <h2 class="text-sm font-semibold">Envio</h2>

          <p v-if="pedido.fretePrazoDias" class="mt-2 text-sm text-neutral-600">
            Prazo contratado: até {{ pedido.fretePrazoDias }} dia(s) útil(eis).
          </p>

          <div v-if="pedido.codigoRastreio" class="mt-3 rounded-lg bg-neutral-50 p-3">
            <p class="text-xs text-neutral-500">Código de rastreio</p>
            <p class="font-mono text-sm font-semibold">{{ pedido.codigoRastreio }}</p>
          </div>

          <div class="mt-4 flex flex-wrap gap-3">
            <button
              v-if="podeGerarEtiqueta"
              type="button"
              class="btn-primario"
              :disabled="processando"
              @click="gerarEtiqueta"
            >
              {{ processando ? 'Gerando...' : 'Gerar etiqueta' }}
            </button>

            <a
              v-if="pedido.urlEtiqueta"
              :href="pedido.urlEtiqueta"
              target="_blank"
              rel="noopener"
              class="btn-secundario"
            >
              Imprimir etiqueta
            </a>
          </div>

          <p v-if="pedido.status === 'PENDENTE'" class="mt-3 text-xs text-neutral-500">
            A etiqueta só pode ser gerada depois que o pagamento for confirmado.
          </p>
        </section>
      </div>

      <aside class="space-y-6">
        <section class="cartao">
          <h2 class="text-sm font-semibold">Cliente</h2>
          <dl class="mt-3 space-y-2 text-sm">
            <div>
              <dt class="text-xs text-neutral-500">Nome</dt>
              <dd>{{ pedido.nomeCliente }}</dd>
            </div>
            <div>
              <dt class="text-xs text-neutral-500">E-mail</dt>
              <dd class="break-all">{{ pedido.emailCliente }}</dd>
            </div>
            <div>
              <dt class="text-xs text-neutral-500">CPF</dt>
              <dd>{{ formatarCpf(pedido.cpfCliente) }}</dd>
            </div>
            <div>
              <dt class="text-xs text-neutral-500">Telefone</dt>
              <dd>{{ formatarTelefone(pedido.telefoneCliente) }}</dd>
            </div>
          </dl>
        </section>

        <section class="cartao">
          <h2 class="text-sm font-semibold">Endereço de entrega</h2>
          <address class="mt-3 text-sm not-italic leading-relaxed text-neutral-700">
            {{ pedido.logradouro }}, {{ pedido.numero }}<br />
            <span v-if="pedido.complemento">{{ pedido.complemento }}<br /></span>
            {{ pedido.bairro }}<br />
            {{ pedido.cidade }}/{{ pedido.uf }}<br />
            CEP {{ formatarCep(pedido.cep) }}
          </address>
        </section>

        <section v-if="pedido.pagamento" class="cartao">
          <h2 class="text-sm font-semibold">Pagamento</h2>
          <dl class="mt-3 space-y-2 text-sm">
            <div>
              <dt class="text-xs text-neutral-500">Método</dt>
              <dd class="capitalize">{{ pedido.pagamento.metodo }}</dd>
            </div>
            <div>
              <dt class="text-xs text-neutral-500">Status no gateway</dt>
              <dd>{{ pedido.pagamento.status }}</dd>
            </div>
            <div>
              <dt class="text-xs text-neutral-500">ID Mercado Pago</dt>
              <dd class="font-mono text-xs">{{ pedido.pagamento.gatewayId }}</dd>
            </div>
          </dl>
        </section>
      </aside>
    </div>
  </div>
</template>
