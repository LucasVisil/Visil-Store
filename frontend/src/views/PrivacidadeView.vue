<script setup lang="ts">
import { computed } from 'vue';
import { useConfigStore } from '@/stores/config';

const config = computed(() => useConfigStore().config);
const nomeLoja = computed(() => config.value?.nomeLoja ?? 'a loja');
</script>

<template>
  <article class="mx-auto max-w-2xl px-4 py-12">
    <h1 class="text-2xl font-bold">Política de privacidade</h1>
    <p class="mt-2 text-sm text-neutral-500">
      Última atualização: {{ new Date().toLocaleDateString('pt-BR') }}
    </p>

    <div class="prose prose-sm mt-8 max-w-none space-y-6 text-sm leading-relaxed text-neutral-700">
      <section>
        <h2 class="text-base font-semibold text-neutral-900">1. Quem trata seus dados</h2>
        <p class="mt-2">
          Os dados pessoais coletados neste site são tratados por {{ nomeLoja }}<span v-if="config?.cnpj">,
          inscrita no CNPJ {{ config.cnpj }}</span>, na condição de controladora, nos termos da Lei
          13.709/2018 (LGPD).
        </p>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">2. Quais dados coletamos</h2>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li><strong>Identificação:</strong> nome completo, CPF, e-mail e telefone.</li>
          <li><strong>Entrega:</strong> CEP, endereço, número, complemento, bairro, cidade e UF.</li>
          <li><strong>Pedido:</strong> itens comprados, valores e status de pagamento e envio.</li>
          <li>
            <strong>Acesso:</strong> dados técnicos gerados pela navegação, como endereço IP e
            registros de acesso.
          </li>
        </ul>
        <p class="mt-2">
          <strong>Não armazenamos dados de cartão de crédito.</strong> O pagamento é processado
          diretamente pelo Mercado Pago, e nossos servidores recebem apenas um token que não permite
          reconstruir o número do cartão.
        </p>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">3. Para que usamos</h2>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>Processar o pedido, o pagamento e a entrega (execução de contrato).</li>
          <li>Emitir documentos fiscais e cumprir obrigações legais.</li>
          <li>Enviar avisos transacionais sobre o andamento do seu pedido.</li>
          <li>Prevenir fraudes e garantir a segurança da loja.</li>
        </ul>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">4. Com quem compartilhamos</h2>
        <p class="mt-2">
          Compartilhamos apenas o necessário para concluir sua compra: o Mercado Pago (processamento
          do pagamento), o Melhor Envio e a transportadora escolhida (entrega) e nosso provedor de
          e-mail transacional. Não vendemos nem cedemos seus dados para fins publicitários de
          terceiros.
        </p>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">5. Por quanto tempo guardamos</h2>
        <p class="mt-2">
          Dados de pedidos são mantidos pelo prazo exigido pela legislação fiscal e civil (em regra,
          cinco anos). Depois disso, são eliminados ou anonimizados.
        </p>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">6. Seus direitos</h2>
        <p class="mt-2">
          Você pode solicitar confirmação de tratamento, acesso, correção, anonimização, portabilidade
          ou eliminação dos seus dados, além de revogar consentimento. Para exercer qualquer desses
          direitos, fale conosco pelos canais de contato no rodapé do site.
        </p>
      </section>

      <section>
        <h2 class="text-base font-semibold text-neutral-900">7. Cookies</h2>
        <p class="mt-2">
          Utilizamos armazenamento local do navegador para manter sua sacola de compras e sua sessão
          ativa. Esses dados ficam no seu dispositivo e são essenciais para o funcionamento da loja.
        </p>
      </section>

      <section v-if="config?.politicaTroca">
        <h2 class="text-base font-semibold text-neutral-900">8. Trocas e devoluções</h2>
        <p class="mt-2 whitespace-pre-line">{{ config.politicaTroca }}</p>
      </section>
    </div>
  </article>
</template>
