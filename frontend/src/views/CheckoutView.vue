<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { http, mensagemDeErro } from '@/api/http';
import type { OpcaoFrete, RespostaPagamento } from '@/api/tipos';
import { cep as formatarCep, cpf as formatarCpf, moeda, telefone as formatarTelefone } from '@/composables/useFormato';
import { useCarrinhoStore } from '@/stores/carrinho';
import { useAuthStore } from '@/stores/auth';
import PagamentoBrick from '@/components/PagamentoBrick.vue';

type Etapa = 'entrega' | 'identificacao' | 'pagamento';

const router = useRouter();
const carrinho = useCarrinhoStore();
const auth = useAuthStore();

const etapa = ref<Etapa>('entrega');
const erro = ref('');
const processando = ref(false);

// ---------- Entrega ----------
const endereco = reactive({
  cep: '',
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
});

const opcoesFrete = ref<OpcaoFrete[]>([]);
const freteSelecionado = ref<OpcaoFrete | null>(null);
const buscandoCep = ref(false);
const cotandoFrete = ref(false);
// Separado de `erro`: a validação do botão Continuar sobrescrevia a causa real
// da falha na cotação, escondendo justamente o que o cliente precisa saber.
const erroFrete = ref('');

// ---------- Identificação ----------
const cliente = reactive({ nome: '', email: '', cpf: '', telefone: '' });
const modoIdentificacao = ref<'rapida' | 'login'>('rapida');
const login = reactive({ email: '', senha: '' });

// ---------- Pagamento ----------
const protocolo = ref('');
const pagamento = ref<RespostaPagamento | null>(null);

const total = computed(() => carrinho.subtotal + (freteSelecionado.value?.preco ?? 0));

onMounted(() => {
  if (carrinho.vazio) {
    void router.replace({ name: 'carrinho' });
    return;
  }
  if (auth.usuario) {
    cliente.nome = auth.usuario.nome;
    cliente.email = auth.usuario.email;
  }
});

/** Autopreenche o endereço pelo CEP e já cota o frete. */
async function consultarCep() {
  const digitos = endereco.cep.replace(/\D/g, '');
  if (digitos.length !== 8) return;

  buscandoCep.value = true;
  erro.value = '';
  try {
    const resposta = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
    const dados = await resposta.json();

    if (!dados.erro) {
      endereco.logradouro = dados.logradouro ?? '';
      endereco.bairro = dados.bairro ?? '';
      endereco.cidade = dados.localidade ?? '';
      endereco.uf = dados.uf ?? '';
    }
  } catch {
    // ViaCEP fora do ar não impede a compra: o cliente preenche à mão.
  } finally {
    buscandoCep.value = false;
  }

  await cotarFrete();
}

async function cotarFrete() {
  const digitos = endereco.cep.replace(/\D/g, '');
  if (digitos.length !== 8) return;

  cotandoFrete.value = true;
  erro.value = '';
  erroFrete.value = '';
  opcoesFrete.value = [];
  freteSelecionado.value = null;

  try {
    const { data } = await http.post<{ opcoes: OpcaoFrete[] }>('/frete/cotacao', {
      cep: digitos,
      itens: carrinho.paraApi(),
    });
    opcoesFrete.value = data.opcoes;
    freteSelecionado.value = data.opcoes[0] ?? null;
  } catch (e) {
    erroFrete.value = mensagemDeErro(e, 'Não foi possível calcular o frete para este CEP.');
  } finally {
    cotandoFrete.value = false;
  }
}

const enderecoCompleto = computed(
  () =>
    endereco.cep.replace(/\D/g, '').length === 8 &&
    endereco.logradouro.trim().length > 2 &&
    endereco.numero.trim().length > 0 &&
    endereco.bairro.trim().length > 1 &&
    endereco.cidade.trim().length > 1 &&
    endereco.uf.trim().length === 2,
);

const entregaCompleta = computed(
  () => enderecoCompleto.value && freteSelecionado.value !== null,
);

function irParaIdentificacao() {
  if (!entregaCompleta.value) {
    // Dizer "preencha o endereço" com o endereço preenchido só confunde: o que
    // costuma faltar é o frete, e a causa disso já está em `erroFrete`.
    erro.value = enderecoCompleto.value
      ? erroFrete.value || 'Escolha uma opção de frete para continuar.'
      : 'Preencha o endereço completo para calcular o frete.';
    return;
  }
  erro.value = '';
  etapa.value = 'identificacao';
}

async function entrarNaConta() {
  processando.value = true;
  erro.value = '';
  try {
    await auth.entrar(login.email, login.senha);
    cliente.nome = auth.usuario?.nome ?? '';
    cliente.email = auth.usuario?.email ?? '';
    modoIdentificacao.value = 'rapida';
  } catch (e) {
    erro.value = mensagemDeErro(e, 'E-mail ou senha incorretos.');
  } finally {
    processando.value = false;
  }
}

const identificacaoCompleta = computed(
  () =>
    cliente.nome.trim().split(/\s+/).length >= 2 &&
    /.+@.+\..+/.test(cliente.email) &&
    cliente.cpf.replace(/\D/g, '').length === 11 &&
    cliente.telefone.replace(/\D/g, '').length >= 10,
);

/**
 * Cria o pedido PENDENTE. É aqui que o estoque fica reservado (15 minutos),
 * antes de o cliente ver o formulário de pagamento.
 */
async function criarPedido() {
  if (!identificacaoCompleta.value || !freteSelecionado.value) {
    erro.value = 'Confira seus dados antes de continuar.';
    return;
  }

  processando.value = true;
  erro.value = '';
  try {
    const { data } = await http.post<{ protocolo: string }>('/pedidos', {
      itens: carrinho.paraApi(),
      cliente: {
        nome: cliente.nome.trim(),
        email: cliente.email.trim().toLowerCase(),
        cpf: cliente.cpf.replace(/\D/g, ''),
        telefone: cliente.telefone.replace(/\D/g, ''),
      },
      endereco: {
        cep: endereco.cep.replace(/\D/g, ''),
        logradouro: endereco.logradouro.trim(),
        numero: endereco.numero.trim(),
        complemento: endereco.complemento.trim() || null,
        bairro: endereco.bairro.trim(),
        cidade: endereco.cidade.trim(),
        uf: endereco.uf.trim().toUpperCase(),
      },
      freteServicoId: freteSelecionado.value.id,
    });

    protocolo.value = data.protocolo;
    etapa.value = 'pagamento';
  } catch (e) {
    erro.value = mensagemDeErro(e, 'Não foi possível criar o pedido.');
  } finally {
    processando.value = false;
  }
}

/** Recebe o token do Payment Brick e envia a cobrança ao backend. */
async function pagar(dados: {
  tipoPagamento: 'pix' | 'boleto' | 'cartao';
  metodoPagamentoId: string;
  token?: string;
  parcelas?: number;
  emissorId?: string;
}) {
  processando.value = true;
  erro.value = '';
  try {
    const { data } = await http.post<RespostaPagamento>('/pagamentos', {
      protocolo: protocolo.value,
      ...dados,
    });
    pagamento.value = data;
    carrinho.limpar();

    void router.push({ name: 'confirmacao', params: { protocolo: protocolo.value } });
  } catch (e) {
    erro.value = mensagemDeErro(e, 'O pagamento não pôde ser processado.');
  } finally {
    processando.value = false;
  }
}

watch(() => endereco.cep, (valor) => {
  endereco.cep = formatarCep(valor);
});
watch(() => cliente.cpf, (valor) => {
  cliente.cpf = formatarCpf(valor);
});
watch(() => cliente.telefone, (valor) => {
  cliente.telefone = formatarTelefone(valor);
});
</script>

<template>
  <div class="mx-auto max-w-5xl px-4 py-8">
    <h1 class="text-xl font-bold">Finalizar compra</h1>

    <ol class="mt-4 flex gap-2 text-xs font-medium">
      <li
        v-for="(rotulo, chave) in { entrega: '1. Entrega', identificacao: '2. Seus dados', pagamento: '3. Pagamento' }"
        :key="chave"
        class="rounded-full px-3 py-1"
        :class="etapa === chave ? 'bg-primaria text-primaria-contraste' : 'bg-neutral-100 text-neutral-500'"
      >
        {{ rotulo }}
      </li>
    </ol>

    <p v-if="erro" class="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ erro }}</p>

    <div class="mt-6 grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        <!-- Etapa 1: entrega -->
        <section v-show="etapa === 'entrega'" class="cartao">
          <h2 class="text-sm font-semibold">Endereço de entrega</h2>

          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label class="rotulo" for="cep">CEP</label>
              <input
                id="cep"
                v-model="endereco.cep"
                class="campo"
                inputmode="numeric"
                placeholder="00000-000"
                @blur="consultarCep"
              />
              <p v-if="buscandoCep" class="mt-1 text-xs text-neutral-500">Buscando endereço...</p>
            </div>

            <div class="sm:col-span-2">
              <label class="rotulo" for="logradouro">Rua</label>
              <input id="logradouro" v-model="endereco.logradouro" class="campo" />
            </div>

            <div>
              <label class="rotulo" for="numero">Número</label>
              <input id="numero" v-model="endereco.numero" class="campo" />
            </div>

            <div>
              <label class="rotulo" for="complemento">Complemento</label>
              <input id="complemento" v-model="endereco.complemento" class="campo" placeholder="Opcional" />
            </div>

            <div>
              <label class="rotulo" for="bairro">Bairro</label>
              <input id="bairro" v-model="endereco.bairro" class="campo" />
            </div>

            <div class="grid grid-cols-[1fr_80px] gap-2">
              <div>
                <label class="rotulo" for="cidade">Cidade</label>
                <input id="cidade" v-model="endereco.cidade" class="campo" />
              </div>
              <div>
                <label class="rotulo" for="uf">UF</label>
                <input id="uf" v-model="endereco.uf" class="campo uppercase" maxlength="2" />
              </div>
            </div>
          </div>

          <div class="mt-6">
            <div class="flex items-center justify-between">
              <h3 class="text-sm font-semibold">Frete</h3>
              <button type="button" class="text-xs font-medium underline" @click="cotarFrete">
                Recalcular
              </button>
            </div>

            <p v-if="cotandoFrete" class="mt-3 text-sm text-neutral-500">Consultando transportadoras...</p>

            <ul v-else-if="opcoesFrete.length" class="mt-3 space-y-2">
              <li v-for="opcao in opcoesFrete" :key="opcao.id">
                <label
                  class="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition"
                  :class="freteSelecionado?.id === opcao.id ? 'border-primaria ring-1 ring-primaria' : 'border-neutral-300'"
                >
                  <input
                    type="radio"
                    name="frete"
                    class="text-primaria focus:ring-primaria"
                    :value="opcao.id"
                    :checked="freteSelecionado?.id === opcao.id"
                    @change="freteSelecionado = opcao"
                  />
                  <img v-if="opcao.logoUrl" :src="opcao.logoUrl" alt="" class="h-6 w-auto" />
                  <span class="flex-1 text-sm">
                    <span class="font-medium">{{ opcao.empresa }} {{ opcao.nome }}</span>
                    <span class="block text-xs text-neutral-500">
                      até {{ opcao.prazoDias }} dia(s) útil(eis)
                    </span>
                  </span>
                  <span class="text-sm font-semibold">{{ moeda(opcao.preco) }}</span>
                </label>
              </li>
            </ul>

            <p v-else-if="erroFrete" class="erro-campo mt-3">{{ erroFrete }}</p>

            <p v-else class="mt-3 text-sm text-neutral-500">
              Informe o CEP para ver as opções de entrega.
            </p>
          </div>

          <button type="button" class="btn-primario mt-6 w-full" @click="irParaIdentificacao">
            Continuar
          </button>
        </section>

        <!-- Etapa 2: identificação -->
        <section v-show="etapa === 'identificacao'" class="cartao">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-semibold">Seus dados</h2>
            <button
              v-if="!auth.logado"
              type="button"
              class="text-xs font-medium underline"
              @click="modoIdentificacao = modoIdentificacao === 'rapida' ? 'login' : 'rapida'"
            >
              {{ modoIdentificacao === 'rapida' ? 'Já tenho conta' : 'Comprar sem cadastro' }}
            </button>
          </div>

          <form v-if="modoIdentificacao === 'login'" class="mt-4 space-y-4" @submit.prevent="entrarNaConta">
            <div>
              <label class="rotulo" for="login-email">E-mail</label>
              <input id="login-email" v-model="login.email" type="email" class="campo" required />
            </div>
            <div>
              <label class="rotulo" for="login-senha">Senha</label>
              <input id="login-senha" v-model="login.senha" type="password" class="campo" required />
            </div>
            <button type="submit" class="btn-primario w-full" :disabled="processando">
              {{ processando ? 'Entrando...' : 'Entrar' }}
            </button>
            <p class="text-center text-xs text-neutral-500">
              Não tem conta?
              <RouterLink :to="{ name: 'cadastro' }" class="underline">Cadastre-se</RouterLink>
              — ou siga com a compra rápida.
            </p>
          </form>

          <div v-else class="mt-4 grid gap-4 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label class="rotulo" for="nome">Nome completo</label>
              <input id="nome" v-model="cliente.nome" class="campo" autocomplete="name" />
            </div>
            <div>
              <label class="rotulo" for="email">E-mail</label>
              <input id="email" v-model="cliente.email" type="email" class="campo" autocomplete="email" />
              <p class="mt-1 text-xs text-neutral-500">Enviaremos o protocolo do pedido aqui.</p>
            </div>
            <div>
              <label class="rotulo" for="cpf-cliente">CPF</label>
              <input id="cpf-cliente" v-model="cliente.cpf" class="campo" inputmode="numeric" />
            </div>
            <div>
              <label class="rotulo" for="telefone">Telefone</label>
              <input id="telefone" v-model="cliente.telefone" class="campo" inputmode="tel" />
            </div>
          </div>

          <div class="mt-6 flex gap-3">
            <button type="button" class="btn-secundario flex-1" @click="etapa = 'entrega'">
              Voltar
            </button>
            <button
              v-if="modoIdentificacao === 'rapida'"
              type="button"
              class="btn-primario flex-1"
              :disabled="processando"
              @click="criarPedido"
            >
              {{ processando ? 'Criando pedido...' : 'Ir para o pagamento' }}
            </button>
          </div>

          <p class="mt-4 text-xs text-neutral-500">
            Ao continuar você concorda com nossa
            <RouterLink :to="{ name: 'privacidade' }" class="underline">política de privacidade</RouterLink>.
          </p>
        </section>

        <!-- Etapa 3: pagamento -->
        <section v-show="etapa === 'pagamento'" class="cartao">
          <h2 class="text-sm font-semibold">Pagamento</h2>
          <p class="mt-1 text-xs text-neutral-500">
            Protocolo <strong>{{ protocolo }}</strong> · reserva de estoque válida por 15 minutos.
          </p>

          <div class="mt-4">
            <PagamentoBrick
              v-if="etapa === 'pagamento' && protocolo"
              :valor="total"
              :email="cliente.email"
              :cpf="cliente.cpf"
              @pagar="pagar"
              @erro="erro = $event"
            />
          </div>
        </section>
      </div>

      <!-- Resumo -->
      <aside class="h-fit lg:sticky lg:top-24">
        <div class="cartao">
          <h2 class="text-sm font-semibold">Resumo do pedido</h2>

          <ul class="mt-4 space-y-3">
            <li v-for="item in carrinho.itens" :key="item.variacaoProdutoId" class="flex gap-3">
              <div class="h-14 w-12 shrink-0 overflow-hidden rounded bg-neutral-100">
                <img v-if="item.imagem" :src="item.imagem" alt="" class="h-full w-full object-cover" />
              </div>
              <div class="flex-1 text-xs">
                <p class="font-medium">{{ item.nome }}</p>
                <p class="text-neutral-500">
                  {{ item.tamanho }} · {{ item.cor }} · {{ item.quantidade }}x
                </p>
              </div>
              <p class="text-xs font-semibold">{{ moeda(item.precoUnitario * item.quantidade) }}</p>
            </li>
          </ul>

          <dl class="mt-4 space-y-2 border-t border-neutral-200 pt-4 text-sm">
            <div class="flex justify-between">
              <dt class="text-neutral-600">Subtotal</dt>
              <dd>{{ moeda(carrinho.subtotal) }}</dd>
            </div>
            <div class="flex justify-between">
              <dt class="text-neutral-600">Frete</dt>
              <dd>{{ freteSelecionado ? moeda(freteSelecionado.preco) : '—' }}</dd>
            </div>
            <div class="flex justify-between border-t border-neutral-200 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{{ moeda(total) }}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  </div>
</template>
