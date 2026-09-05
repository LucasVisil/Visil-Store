<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useConfigStore } from '@/stores/config';

/**
 * Payment Brick do Mercado Pago.
 * Os dados do cartão são tokenizados aqui, dentro do iframe do Mercado Pago:
 * o backend recebe apenas o token, nunca o número do cartão.
 */
const props = defineProps<{
  valor: number;
  email: string;
  cpf: string;
}>();

const emit = defineEmits<{
  (e: 'pagar', dados: {
    tipoPagamento: 'pix' | 'boleto' | 'cartao';
    metodoPagamentoId: string;
    token?: string;
    parcelas?: number;
    emissorId?: string;
  }): void;
  (e: 'erro', mensagem: string): void;
}>();

const configStore = useConfigStore();
const container = ref<HTMLDivElement | null>(null);
const carregando = ref(true);
const indisponivel = ref('');

let brick: { unmount(): void } | null = null;

interface FormDataBrick {
  token?: string;
  payment_method_id: string;
  issuer_id?: string;
  installments?: number;
}

/** O Brick devolve o meio escolhido; traduzimos para o vocabulário da nossa API. */
function tipoDe(metodo: string): 'pix' | 'boleto' | 'cartao' {
  if (metodo === 'pix') return 'pix';
  if (metodo.startsWith('bol') || metodo === 'pec') return 'boleto';
  return 'cartao';
}

onMounted(async () => {
  const publicKey = configStore.config?.mercadoPagoPublicKey;

  if (!publicKey) {
    indisponivel.value = 'Pagamento indisponível: a loja ainda não configurou o Mercado Pago.';
    carregando.value = false;
    return;
  }
  if (typeof MercadoPago === 'undefined') {
    indisponivel.value = 'Não foi possível carregar o Mercado Pago. Recarregue a página.';
    carregando.value = false;
    return;
  }

  const mp = new MercadoPago(publicKey, { locale: 'pt-BR' });

  brick = await mp.bricks().create('payment', 'container-pagamento', {
    initialization: {
      amount: props.valor,
      payer: { email: props.email },
    },
    customization: {
      paymentMethods: {
        creditCard: 'all',
        debitCard: 'all',
        bankTransfer: 'all', // Pix
        ticket: 'all', // boleto
        maxInstallments: 12,
      },
      visual: { style: { theme: 'default' } },
    },
    callbacks: {
      onReady: () => {
        carregando.value = false;
      },
      onSubmit: ({ formData }: { formData: FormDataBrick }) => {
        emit('pagar', {
          tipoPagamento: tipoDe(formData.payment_method_id),
          metodoPagamentoId: formData.payment_method_id,
          token: formData.token,
          parcelas: formData.installments,
          emissorId: formData.issuer_id,
        });
        // A promessa resolvida devolve o controle do Brick; o resultado do
        // pagamento é mostrado pela própria tela de checkout.
        return Promise.resolve();
      },
      onError: (erro: { message?: string }) => {
        emit('erro', erro?.message ?? 'Não foi possível processar o pagamento.');
      },
    },
  });
});

onBeforeUnmount(() => brick?.unmount());
</script>

<template>
  <div>
    <p v-if="indisponivel" class="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">
      {{ indisponivel }}
    </p>

    <p v-else-if="carregando" class="py-8 text-center text-sm text-neutral-500">
      Carregando formas de pagamento...
    </p>

    <div id="container-pagamento" ref="container" />
  </div>
</template>
