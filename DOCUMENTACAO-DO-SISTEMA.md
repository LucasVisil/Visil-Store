# Visil Store — documentação completa do sistema

Documento de referência da plataforma: o que ela faz, como é construída, o que cada
integração exige e como colocá-la no ar. O último tópico é um **prompt pronto** para
gerar uma loja semelhante para outro cliente, do zero.

Atualizado em 07/09/2026.

---

## 1. O que é

Loja virtual completa de moda, entregue como **template white-label**. Cada lojista
recebe uma instância independente: banco próprio, deploy próprio, domínio próprio e
contas próprias de pagamento e frete. Não existe painel central agregando lojas, e o
schema não tem identificador de loja — o isolamento é por instância.

Duas frentes na mesma base de código:

- **Loja** (cliente final): catálogo, carrinho, checkout com Pix/boleto/cartão, frete
  por CEP, acompanhamento de pedido e área do cliente.
- **Painel** (lojista): produtos, categorias, banners, pedidos, etiquetas de envio,
  configuração visual da loja e atualização de catálogo em massa por planilha.

---

## 2. Arquitetura e stack

| Camada | Tecnologia | Hospedagem |
| --- | --- | --- |
| Frontend | Vue 3 (Composition API), TypeScript, Tailwind, Pinia, Vue Router, vite-plugin-pwa | Netlify |
| Backend | Fastify, TypeScript, Prisma, Zod, @fastify/jwt | Railway |
| Banco | MySQL 8 | Railway |
| Imagens | Cloudinary (upload assinado, direto do navegador) | — |
| Pagamento | Mercado Pago (Checkout Transparente / Payment Brick) | — |
| Frete | Melhor Envio (cotação, etiqueta, rastreio) | — |
| E-mail | Resend | — |

O frontend é uma SPA: o navegador renderiza tudo e conversa com a API por HTTP. A API
é stateless, autenticada por JWT, e o banco é a única fonte de verdade.

### Autenticação

Dois papéis independentes, com sessões separadas no `localStorage`:

- **admin** — painel, exigido por `app.exigirAdmin`.
- **cliente** — área do cliente, exigido por `app.exigirCliente`.

Cada sessão tem **access token de 30 minutos** e **refresh token de 7 dias**, assinados
com segredos diferentes (`JWT_SECRET` e `JWT_REFRESH_SECRET`), para que vazar um não
comprometa o outro. O cliente HTTP do frontend renova o access automaticamente quando
recebe 401 e repete a requisição uma vez.

### Limites de requisição

Teto global de 300 requisições por minuto, com limites próprios onde faz diferença:

| Rota | Limite |
| --- | --- |
| `POST /admin/login` | 5 por 5 minutos |
| `PUT /admin/senha` | 5 por 15 minutos |
| `POST /pedidos` | 10 por minuto |
| `POST /pagamentos` | 10 por minuto |
| `POST /frete/cotacao` | 30 por minuto |
| `POST /admin/produtos/planilha` | 20 por 5 minutos |
| `POST /webhooks/mercadopago` | isento — o Mercado Pago dispara em rajada |

### CORS

Restrito à `FRONTEND_URL`. Em desenvolvimento libera também `localhost:5173` e
qualquer IP de rede local (RFC 1918), para abrir a loja no celular sem reconfigurar a
cada IP que o roteador entrega.

---

## 3. Estrutura do repositório

```
backend/
  prisma/
    schema.prisma            modelo de dados
    seed.ts                  configuração da loja + admin + catálogo + banners
    definirSenhaAdmin.ts     cria/redefine a senha do administrador
    catalogo.ts              catálogo inicial (categorias, produtos, grades)
    imagensCatalogo.ts       publica as fotos em frontend/public/catalogo
  src/
    app.ts                   montagem do Fastify (CORS, multipart, rate limit, erros)
    server.ts                bootstrap e desligamento gracioso
    env.ts                   validação das variáveis de ambiente (Zod)
    lib/                     prisma, hash, protocolo, CPF, slug, dinheiro, zodQuery
    plugins/auth.ts          JWT (access + refresh) para admin e cliente
    routes/                  um arquivo por área da API
    services/                Mercado Pago, Melhor Envio, Cloudinary, e-mail, estoque,
                             planilha de produtos e importação
    jobs/                    liberação de reservas expiradas
frontend/
  public/_redirects          fallback de SPA no Netlify
  src/
    api/                     cliente HTTP (refresh automático) e tipos
    components/              layouts, cards, carrossel, upload, Payment Brick, planilha
    composables/             formatação (moeda, CPF, CEP, status) e PWA
    router/                  rotas públicas e do painel, com guardas
    stores/                  config (tema), carrinho, autenticação
    views/                   telas da loja e de views/admin/ do painel
catalogo/                    fotos originais do fornecedor
scripts/                     preparação do banco local (PowerShell e bash)
.github/workflows/deploy.yml verificação de tipos e build (não publica)
```

---

## 4. Modelo de dados

| Tabela | Papel | Pontos que importam |
| --- | --- | --- |
| `Categoria` | agrupa produtos | `slug` único, `ordem`, `ativa` |
| `Produto` | item do catálogo | `slug` único; preço e preço promocional; `ativo`, `destaque`; peso e dimensões da embalagem (exigidos pela cotação de frete) |
| `VariacaoProduto` | tamanho/cor de um produto | `sku` único; único também por `(produtoId, tamanho, cor)`; `estoque` e `estoqueMinimo` |
| `ImagemProduto` | fotos | `url` do Cloudinary, `ordem` para arrastar |
| `ReservaEstoque` | trava temporária | `expiraEm`, `liberada` — é o que impede vender a mesma peça duas vezes |
| `Pedido` | pedido | `protocolo` único; snapshot de cliente e endereço; `status`; subtotal, frete, total; dados do envio |
| `ItemPedido` | linha do pedido | guarda `precoUnitario` no momento da compra |
| `Pagamento` | cobrança | um por pedido (`pedidoId` único); `gatewayId`, `metodo`, `status`, QR/linha do boleto |
| `Cliente` | conta opcional | e-mail único, senha em bcrypt |
| `Admin` | operador do painel | e-mail único, senha em bcrypt |
| `LojaConfig` | identidade da loja | nome, logo, cores, WhatsApp, Instagram, CNPJ, política de trocas |
| `Banner` | carrossel da home | imagem, link, ordem, ativo |

### Status do pedido e transições permitidas

```
PENDENTE  → PAGO, CANCELADO
PAGO      → SEPARACAO, CANCELADO
SEPARACAO → ENVIADO, CANCELADO
ENVIADO   → ENTREGUE
ENTREGUE  → (final)
CANCELADO → (final)
```

A validação está no backend: não dá para marcar como entregue um pedido que nunca foi
pago.

---

## 5. Funcionalidades da loja

- **Catálogo** com categorias, busca por nome, paginação e ordenação com destaques
  primeiro.
- **Página de produto** com galeria, seleção de tamanho e cor, e disponibilidade real
  (estoque menos reservas ativas).
- **Carrinho** persistente no aparelho (`localStorage`).
- **Frete por CEP** com as opções reais do Melhor Envio (transportadora, preço, prazo).
- **Checkout sem cadastro** (compra rápida) ou com conta.
- **Pagamento** por Pix (QR e copia-e-cola), boleto (linha digitável) e cartão de
  crédito parcelado, pelo Payment Brick.
- **Confirmação com sondagem**: a tela consulta o pedido a cada 5 segundos até o
  webhook confirmar o pagamento.
- **Protocolo do pedido** e consulta pública por protocolo + e-mail ou CPF, sem login.
- **Área do cliente** com histórico, status e rastreio.
- **Política de privacidade** (LGPD) e política de trocas, editáveis no painel.
- **PWA instalável** em Android, iOS, Windows e macOS, com ícone próprio, atalhos para
  sacola e rastreio e catálogo já visitado disponível offline. Finalizar compra exige
  conexão.

---

## 6. Funcionalidades do painel

- **Visão geral**: pedidos pendentes, pedidos a separar, vendas do dia, últimos 8
  pedidos e alerta de estoque baixo — calculado sobre o estoque livre, não o bruto.
- **Produtos**: cadastro completo, grade de variações, fotos com reordenação por
  arrastar, ativação/desativação. Produto que já foi vendido não é excluído, é
  desativado, para o histórico dos pedidos continuar íntegro.
- **Atualização em massa por planilha** (detalhada no tópico 7).
- **Categorias** e **banners** da home.
- **Pedidos**: filtro por status, detalhe completo, avanço de status, geração de
  etiqueta no Melhor Envio e código de rastreio.
- **Configurações**: nome da loja, logo, cores, contatos, CNPJ, política de trocas.
- **Sua conta**: troca da própria senha, exigindo a senha atual.

---

## 7. Regras de negócio que protegem o lojista

Estas são as decisões que mais importam. Cada uma existe por um motivo específico.

### Reserva de estoque no checkout

Ao criar o pedido, cada item vira uma `ReservaEstoque` com validade de **15 minutos**.
A disponibilidade mostrada na loja é `estoque - reservas ativas`. Dois compradores não
levam a mesma última peça enquanto um deles paga. Um job roda a cada minuto, cancela
pedidos pendentes cuja reserva expirou e devolve o estoque.

### Preço e frete recalculados no servidor

Nada que vem do navegador entra no total. O backend relê preço, promoção e frete a
partir do banco e da cotação — manipular a página não muda o valor cobrado.

### O pagamento só é confirmado pelo webhook

A resposta do navegador nunca muda o status do pedido. O webhook confere a assinatura
`x-signature`, **reconsulta a API do Mercado Pago** (nunca confia no status que veio no
corpo) e só então move o pedido. Isso fecha a porta para pedido "pago" sem dinheiro ter
entrado.

### Confirmação atômica, para o estoque cair uma vez só

A virada `PENDENTE → PAGO` é feita com um UPDATE condicional atômico e a baixa de
estoque acontece no mesmo commit. De duas chamadas simultâneas — a resposta do cartão
aprovado na hora e o webhook do mesmo pagamento, que chegam quase juntos — só uma passa.

### Notificação de tentativa anterior é ignorada

O pedido guarda um pagamento só, o da tentativa vigente. Como o Mercado Pago entrega
notificações fora de ordem e reenvia as antigas, uma notificação cujo `gatewayId` não é
o vigente é registrada e descartada. Sem isso, a notificação atrasada de um cartão
recusado sobrescreveria o Pix em aberto.

### Cartão recusado não mata o pedido

`rejected` é recusa de uma tentativa, não fim do pedido: o pedido continua `PENDENTE` e
o cliente pode pagar por outro meio enquanto a reserva estiver de pé.

### Estorno depois de pago avisa o lojista

`refunded` ou `charged_back` de pedido já confirmado **não** muda o status nem devolve
estoque — se a peça já saiu, cancelar no sistema não a traz de volta, e a decisão é do
lojista. Mas gera log de erro e e-mail para os administradores, com cliente, total,
status atual e link direto para o pedido.

### Dados de cartão nunca passam pelo servidor

O Payment Brick tokeniza dentro do domínio do Mercado Pago. O backend recebe só o
token, o que mantém a operação fora do escopo pesado de PCI-DSS.

### Atualização em massa por planilha, sem duplicar nem inventar estoque

Fluxo: **Baixar planilha → editar no Excel → Subir planilha → conferir a simulação →
Aplicar**. Uma linha por variação; os dados do produto se repetem nas linhas dele.

- As chaves são `slug_produto` e `sku`, que saem preenchidas no arquivo. Nada é casado
  por nome, que muda o tempo todo.
- Variação nova ainda passa por uma conferência do par tamanho/cor dentro do produto:
  cadastrar um `G/Preto` que já existe com outro SKU é recusado, apontando o SKU certo.
- **O estoque da planilha só vale para variação nova.** Nas que já existem o valor é
  ignorado e o relatório diz em quantas: entre baixar e subir o arquivo pode ter havido
  venda, e gravar o número de volta ressuscitaria peça vendida.
- Produto ausente da planilha não é tocado, então dá para subir só as linhas editadas.
- Célula vazia significa "não mexer neste campo". Para tirar promoção, escreva `0` ou
  `-` em `preco_promocional`.
- Subir o arquivo **primeiro simula**: a importação roda inteira, mede tudo e desfaz. O
  botão de aplicar só aparece depois. Aplicar é tudo-ou-nada — qualquer erro cancela a
  operação inteira.
- Fotos não entram por planilha: cadastre o produto e suba as imagens pelo painel.

Colunas: `slug_produto`, `nome`, `categoria_slug`, `preco`, `preco_promocional`,
`descricao`, `ativo_produto`, `destaque`, `peso_g`, `altura_cm`, `largura_cm`,
`comprimento_cm`, `sku`, `tamanho`, `cor`, `cor_hex`, `estoque_inicial`,
`estoque_minimo`, `ativo_variacao`. Teto de 5.000 linhas e 10 MB por arquivo.

---

## 8. Integrações externas

### Mercado Pago

- **Produto:** Checkout Transparente. O frontend carrega o SDK v2 e monta o **Payment
  Brick** com a `MP_PUBLIC_KEY`; o backend cria a cobrança com o `MP_ACCESS_TOKEN`.
- **Meios:** Pix, boleto e cartão de crédito.
- **Boleto exige endereço completo do pagador** — sem isso o Mercado Pago responde 500.
- **Idempotência:** a chave enviada é `protocolo + tipo de pagamento`, para uma
  requisição repetida não cobrar duas vezes.
- **Webhook:** `POST {API_PUBLIC_URL}/api/webhooks/mercadopago`, cadastrado no painel do
  Mercado Pago. A `notification_url` só é enviada quando existe URL pública de verdade;
  em desenvolvimento, sem túnel, a cobrança sai sem webhook.
- **Assinatura:** com `MP_WEBHOOK_SECRET` configurado, o webhook valida `x-signature`
  (HMAC-SHA256 sobre `id:...;request-id:...;ts:...;`). **Sem a variável, a verificação é
  pulada** — aceitável em sandbox, indesejável em produção.
- **Notificação de pagamento inexistente (404)** encerra com 200: reenviar não resolve,
  e o Mercado Pago reenvia tudo que não for 2xx.
- Onde obter: painel do Mercado Pago → *Suas integrações* → sua aplicação → *Credenciais
  de produção* e *Webhooks*. Credenciais de teste e de produção não se misturam: o
  segredo do webhook precisa ser o do mesmo ambiente das credenciais em uso.

### Melhor Envio

- **Cotação** (`/me/shipment/calculate`) na página do produto e no checkout, a partir do
  CEP de origem da loja e das dimensões e peso do produto.
- **Etiqueta**: inserção no carrinho do Melhor Envio, compra e geração de etiqueta pelo
  painel; o código de rastreio volta para o pedido.
- **Ambiente:** `sandbox` ou `producao` — muda a URL base da API.
- **User-Agent obrigatório**: a API do Melhor Envio exige identificação com contato.
- Onde obter: painel do Melhor Envio → *Integrações* → token de API.

### Cloudinary

- Upload **assinado**: o backend devolve uma assinatura e o navegador envia a imagem
  direto para o Cloudinary. Nenhuma imagem passa pelo backend nem vira base64 no banco.
- A `CLOUDINARY_URL` malformada é neutralizada no boot com aviso: a loja sobe, só o
  envio de imagens fica indisponível. Sem upload é ruim; fora do ar é pior.
- Onde obter: painel do Cloudinary → *API Environment variable*.
- **Atenção ao custo:** o salto do plano gratuito para o pago é grande. Com catálogo
  grande e muita visita, planeje migrar para Cloudflare R2 ou Bunny.net antes disso.

### Resend (e-mail transacional)

Quatro mensagens: pedido recebido, pagamento confirmado, pedido enviado (com rastreio) e
**aviso de pagamento revertido** para o lojista. Sem `EMAIL_API_KEY` o envio vira no-op
logado — a loja funciona e ninguém recebe e-mail, silenciosamente. O remetente precisa
ser de um domínio verificado no Resend.

---

## 9. Variáveis de ambiente

### Backend (Railway)

| Variável | Obrigatória | Observação |
| --- | --- | --- |
| `DATABASE_URL` | **sim** | string do MySQL; no Railway, `${{MySQL.MYSQL_URL}}` |
| `JWT_SECRET` | **sim** | mínimo 16 caracteres, aleatório |
| `JWT_REFRESH_SECRET` | **sim** | outro valor, diferente do anterior |
| `MP_ACCESS_TOKEN` | produção | credencial privada do Mercado Pago |
| `MP_PUBLIC_KEY` | produção | credencial pública, usada pelo Brick |
| `MP_WEBHOOK_SECRET` | produção | sem ela a assinatura do webhook não é verificada |
| `MELHOR_ENVIO_TOKEN` | produção | token de API |
| `MELHOR_ENVIO_AMBIENTE` | não | `sandbox` (padrão) ou `producao` |
| `MELHOR_ENVIO_CEP_ORIGEM` | produção | CEP de onde as peças saem |
| `MELHOR_ENVIO_USER_AGENT` | não | identificação com e-mail de contato |
| `CLOUDINARY_URL` | produção | `cloudinary://api_key:api_secret@cloud_name` |
| `EMAIL_API_KEY` | produção | sem ela **nenhum e-mail é enviado** |
| `EMAIL_REMETENTE` | produção | remetente de domínio verificado |
| `FRONTEND_URL` | **sim** | domínio da loja; é o que o CORS libera |
| `API_PUBLIC_URL` | produção | URL pública desta API, usada no webhook |
| `PORT` | não | o Railway injeta a sua |
| `NODE_ENV` | não | `production` em produção |

### Frontend (Netlify)

| Variável | Observação |
| --- | --- |
| `VITE_API_URL` | URL da API no Railway, **sem** `/api` no fim |
| `VITE_APP_NOME` | nome do app instalado (PWA) |
| `VITE_APP_COR_TEMA` | cor da barra do app |
| `VITE_APP_COR_FUNDO` | cor de fundo da splash |

O manifest do PWA é gerado no build, então mudar estas três exige republicar.

---

## 10. Deploy e operação

### Railway (backend + MySQL)

1. *New Project → Deploy from GitHub repo*.
2. No serviço, **Settings → Root Directory: `backend`**.
3. *New → Database → MySQL* no mesmo projeto.
4. Em *Variables*, preencher a tabela do tópico 9.
5. *Settings → Networking → Generate Domain*. Esse domínio vai em `API_PUBLIC_URL` e no
   `VITE_API_URL` do frontend.

`railway.json` define o start como `npx prisma migrate deploy && node dist/server.js`, e
o build como `npm install --no-audit --no-fund && npm run build`. As migrations rodam
sozinhas a cada deploy. O healthcheck aponta para `/health`. O builder é o **Railpack**;
o `npm install` é proposital, porque `npm ci` esbarra no cache montado em
`/app/node_modules/.cache`.

Depois do primeiro deploy, crie o administrador:

```bash
railway run --service <servico> npm run admin:senha -- lojista@dominio.com "senha-forte"
```

### Netlify (frontend)

1. *Add new site → Import from GitHub*.
2. **Base directory:** `frontend` · **Build:** `npm run build` · **Publish:** `frontend/dist`.
3. Em *Environment variables*, as quatro `VITE_*`.
4. O fallback de SPA já vem em `public/_redirects` e no `netlify.toml`.

Como o base directory é `frontend`, o Netlify **cancela** o build quando o commit não
toca essa pasta. Um deploy "Canceled" depois de um commit só de backend é o esperado,
não falha.

### Domínio próprio

No Netlify, *Domain settings → Add custom domain*, com `CNAME www` e apex por
ALIAS/ANAME. Depois de propagado, atualize `FRONTEND_URL` no Railway — senão o CORS
bloqueia a loja. O HTTPS é emitido automaticamente.

### CI

`.github/workflows/deploy.yml` **só valida** tipos e build, em todo push e PR. Quem
publica são as integrações nativas do Railway e do Netlify com o repositório.

### Comandos úteis

```bash
npm run dev                  # backend em watch
npm run seed                 # config da loja + admin + catálogo + banners
npm run admin:senha -- <email> "<senha>" ["<nome>"]
npm run catalogo:imagens     # republica as fotos sem tocar no banco
npx prisma migrate dev       # cria migration a partir do schema
```

Variáveis reconhecidas pelo seed: `NOME_LOJA`, `ADMIN_NOME`, `ADMIN_EMAIL`,
`ADMIN_SENHA` e `SEED_CATALOGO=false` para uma instância sem catálogo. O seed **não**
troca a senha de um admin existente — para isso existe o `admin:senha`.

### Webhook em desenvolvimento

Sem URL pública o Mercado Pago recusa a `notification_url`, e a cobrança sai sem
webhook. Use um túnel (`ngrok http 4301`), coloque a URL em `API_PUBLIC_URL` e
reinicie o backend.

---

## 11. Rotas da API

Prefixo `/api`, exceto `/health`.

### Públicas

```
GET  /health
GET  /config
GET  /categorias
GET  /produtos                    filtros: categoria, busca, destaque, paginação
GET  /produtos/:idOuSlug
GET  /banners
POST /frete/cotacao
POST /pedidos
GET  /pedidos/:protocolo          consulta pública (protocolo + e-mail ou CPF)
POST /pagamentos
GET  /pagamentos/:protocolo       sondagem da tela de confirmação
POST /webhooks/mercadopago
POST /clientes/cadastro
POST /clientes/login
POST /clientes/refresh
```

### Cliente autenticado

```
GET  /clientes/me
PUT  /clientes/me
GET  /clientes/me/pedidos
```

### Painel (admin autenticado)

```
POST   /admin/login
POST   /admin/refresh
GET    /admin/me
PUT    /admin/senha
GET    /admin/dashboard
GET    /admin/config              PUT /admin/config
GET    /admin/categorias          POST, PUT /:id, DELETE /:id
GET    /admin/banners             POST, PUT /:id, DELETE /:id
GET    /admin/produtos            POST, GET /:id, PUT /:id, DELETE /:id
PUT    /admin/produtos/:id/imagens/ordem
GET    /admin/produtos/planilha   baixa o catálogo em .xlsx
POST   /admin/produtos/planilha   sobe a planilha (?confirmar=true aplica)
GET    /admin/pedidos             GET /:id, PUT /:id/status
POST   /admin/pedidos/:id/etiqueta
POST   /admin/uploads/assinatura
```

---

## 12. Limitações conhecidas

- **Sem emissão de nota fiscal** — continua manual, fora do sistema.
- **Sem cupons de desconto** e sem promoções automáticas.
- **Sem avaliações de produto.**
- **Sem integração com marketplaces** (Mercado Livre, Shopee) nem com ERP.
- **Sem testes automatizados.** A verificação é por compilação e teste manual de rotas.
- **SEO limitado**: a loja é uma SPA. O Google indexa, mas com desvantagem frente a
  concorrentes com renderização no servidor. Pré-renderizar as páginas de produto no
  build resolve boa parte; migrar para Nuxt resolve de vez, ao custo de refazer o
  frontend.
- **Backup do banco** não é automático no plano Hobby do Railway.
- **Uma instância por cliente**: o custo operacional cresce em linha reta. A partir de
  ~10 clientes, vale automatizar o provisionamento; a partir de ~25, reavaliar
  multi-tenant — o que exigiria identificador de loja em todas as tabelas.

---

## 13. Pendências de produção desta instância

Diferente do tópico anterior, que descreve o que o sistema não faz por decisão de
escopo, estas são coisas que **deveriam estar funcionando e não estão**. Nenhuma
aparece quebrada em painel nenhum: a loja sobe, os pedidos entram, e a falha é
silenciosa. Situação em 07/09/2026.

### Nenhum e-mail transacional está sendo enviado

`EMAIL_API_KEY` e `EMAIL_REMETENTE` não existem no serviço do Railway, e sem a chave o
`services/email.ts` vira um no-op logado. Na prática: o cliente não recebe "pedido
recebido", "pagamento confirmado" nem "pedido enviado" com o rastreio, e o **aviso de
estorno não chega ao lojista**.

Está **bloqueado por falta de domínio próprio**. A loja ainda responde em
`visil-store.netlify.app`, e o Resend — como qualquer serviço de e-mail transacional —
só envia de domínio comprovado por DNS. Um endereço `@gmail.com` não serve como
remetente. O remetente de sandbox `onboarding@resend.dev` funciona sem verificação, mas
só entrega para o e-mail dono da conta, o que resolveria o aviso ao lojista e não os
e-mails aos clientes.

Quando o domínio for registrado, três coisas destravam no mesmo movimento: o remetente
verificado no Resend, o domínio próprio no Netlify e o `FRONTEND_URL` no Railway.

**Enquanto isso:** acompanhar os pedidos pelo painel e avisar o cliente por WhatsApp. O
comprador depende só da tela de confirmação e da página de rastreio.

### A assinatura do webhook não é verificada

`MP_WEBHOOK_SECRET` não existe no Railway, e `env.ts` lhe dá `default('')` — o que faz o
webhook pular a conferência de `x-signature`. Qualquer um que descubra a URL pode postar
nela.

O dano é contido de propósito: o status nunca vem do corpo da notificação, sempre da
consulta autenticada à API do Mercado Pago. Um post forjado só faz o servidor reconsultar
um pagamento que já é da loja — vira ruído, não pedido pago sem dinheiro. Ainda assim é
porta aberta, e fechá-la é adicionar uma variável.

**Cuidado ao resolver:** o segredo precisa ser o do **mesmo ambiente** das credenciais em
uso. Um segredo de teste com credenciais de produção rejeita toda notificação real com
401, e os pedidos param de ser confirmados. É melhor não ter a variável do que ter a
errada.

### O Pix nunca foi testado de ponta a ponta

A criação da cobrança está verificada — QR e copia-e-cola são gerados, o pedido nasce
com reserva de estoque, e o webhook processa a notificação. O que nunca rodou é o trecho
final: Pix pago virando pedido `PAGO`.

Não é possível fechar isso em sandbox: o QR de teste não é pagável, e o simulador de
notificações do painel não resolve, porque o webhook reconsulta a API — que continuaria
respondendo `pending`. Isso é a proteção funcionando como projetada; o preço é que a
prova final exige **uma cobrança real de valor baixo em produção**.

---

## 14. Prompt para criar uma loja semelhante para outro cliente

O texto abaixo é para ser colado inteiro em um agente de codificação, em um diretório
vazio. Substitua os campos entre `<>` antes de enviar. Ele descreve o sistema completo,
as regras que não podem ser negociadas e o roteiro de publicação com as contas de cada
serviço.

---

**INÍCIO DO PROMPT — copie a partir daqui**

Você vai construir, do zero, uma loja virtual completa de <NICHO, ex.: moda masculina>
para o lojista <NOME DA LOJA>, pronta para vender no Brasil. Trabalhe em português do
Brasil: nomes de variáveis, funções, rotas, colunas do banco, comentários e textos de
tela. Comentários devem explicar **por que** o código é assim, nunca repetir o que ele
faz.

## Identidade desta instância

- Nome da loja: <NOME DA LOJA>
- Domínio: <dominio.com.br>
- Nicho e público: <descreva>
- Cor principal: <#RRGGBB> · Cor de fundo: <#RRGGBB>
- CEP de origem das entregas: <00000-000>
- Contato: <e-mail> · WhatsApp <00000000000> · Instagram <@perfil>

## Stack obrigatória

- Frontend: Vue 3 com Composition API e `<script setup>`, TypeScript, Tailwind, Pinia,
  Vue Router, vite-plugin-pwa. Publicado no Netlify.
- Backend: Fastify, TypeScript, Prisma, Zod, @fastify/jwt, @fastify/cors,
  @fastify/rate-limit, @fastify/multipart. Publicado no Railway.
- Banco: MySQL 8.
- Integrações: Mercado Pago (Checkout Transparente com Payment Brick), Melhor Envio,
  Cloudinary, Resend.
- Uma instância isolada por lojista: banco, deploy, domínio e contas próprios. Sem
  identificador de loja no schema e sem painel central.

## Modelo de dados

Crie estas tabelas com Prisma: `Categoria`, `Produto`, `VariacaoProduto`,
`ImagemProduto`, `ReservaEstoque`, `Pedido`, `ItemPedido`, `Pagamento`, `Cliente`,
`Admin`, `LojaConfig`, `Banner`.

Exigências:
- `Produto.slug` único; `VariacaoProduto.sku` único e também único por
  `(produtoId, tamanho, cor)`; `Pagamento.pedidoId` único; `Pedido.protocolo` único.
- `Produto` guarda peso em gramas e altura, largura e comprimento em centímetros, porque
  a cotação de frete exige.
- `ItemPedido` guarda o preço unitário praticado no momento da compra.
- `Pedido` guarda um snapshot de nome, e-mail, CPF, telefone e endereço do comprador —
  compra rápida não gera cadastro, e o histórico não pode depender de um cliente que
  pode nem existir.
- Status do pedido: PENDENTE, PAGO, SEPARACAO, ENVIADO, ENTREGUE, CANCELADO, com as
  transições validadas no backend: PENDENTE→PAGO/CANCELADO, PAGO→SEPARACAO/CANCELADO,
  SEPARACAO→ENVIADO/CANCELADO, ENVIADO→ENTREGUE.

## Funcionalidades da loja

Catálogo com categorias, busca e paginação; página de produto com galeria e seleção de
tamanho e cor mostrando disponibilidade real; carrinho persistente no aparelho; cálculo
de frete por CEP com as opções reais do Melhor Envio; checkout com compra rápida sem
cadastro ou com conta; pagamento por Pix, boleto e cartão parcelado; tela de confirmação
que sonda o status a cada 5 segundos; protocolo do pedido com consulta pública por
protocolo mais e-mail ou CPF; área do cliente com histórico e rastreio; página de
política de privacidade (LGPD) e de trocas; PWA instalável com ícone próprio, atalhos
para sacola e rastreio e catálogo visitado disponível offline.

## Funcionalidades do painel

Visão geral com pedidos pendentes, pedidos a separar, vendas do dia, últimos pedidos e
alerta de estoque baixo calculado sobre o estoque livre (descontando reservas ativas);
produtos com grade de variações e fotos reordenáveis por arrastar; categorias; banners
da home; pedidos com filtro por status, avanço de status, geração de etiqueta e código
de rastreio; configurações de identidade da loja; troca da própria senha.

## Regras que não podem ser negociadas

1. **Reserva de estoque no checkout.** Criar o pedido gera reservas com 15 minutos de
   validade. A disponibilidade exibida é estoque menos reservas ativas. Um job a cada
   minuto cancela pedidos pendentes com reserva expirada e devolve o estoque.
2. **Preço e frete recalculados no servidor.** Nada que venha do navegador entra no
   total.
3. **Só o webhook confirma pagamento.** A resposta do navegador nunca muda status. O
   webhook confere a assinatura `x-signature` e **reconsulta a API do gateway** antes de
   decidir; jamais confia no status que veio no corpo.
4. **Confirmação atômica.** A virada PENDENTE→PAGO deve ser um UPDATE condicional
   (`where: { id, status: 'PENDENTE' }`) e a baixa de estoque tem que cair no mesmo
   commit. Cartão aprovado na hora e webhook chegam quase juntos; ler o status e só
   depois gravar faz o estoque cair duas vezes na mesma venda.
5. **Notificação de tentativa anterior é ignorada.** Se o `gatewayId` da notificação não
   for o do pagamento vigente do pedido, registre e responda 200 sem alterar nada.
6. **`rejected` não cancela o pedido** — é recusa de uma tentativa. O pedido segue
   PENDENTE para o cliente tentar outro meio; quem cancela é o job de reservas.
7. **Estorno ou chargeback de pedido já pago não muda status nem devolve estoque**, mas
   gera log de erro e e-mail para os administradores. A decisão é do lojista, que
   precisa ser avisado.
8. **Webhook responde 200 para caso ignorado**, inclusive pagamento inexistente (404 no
   gateway): o Mercado Pago reenvia tudo que não for 2xx, e retentativa eterna não
   resolve o que não tem solução. Falhas transitórias, sim, devem propagar erro.
9. **Dados de cartão nunca passam pelo backend.** Use o Payment Brick, que tokeniza no
   domínio do gateway.
10. **Produto já vendido não é excluído, é desativado**, para o histórico dos pedidos
    continuar íntegro.
11. **Idempotência na cobrança**: envie `protocolo + tipo de pagamento` como chave de
    idempotência.
12. **Boleto exige endereço completo do pagador**, senão o gateway recusa.
13. **Nunca use `z.coerce.boolean()` em query string**: `Boolean('false')` é `true`.
    Escreva um helper que só aceite `'true'` e `'1'` como verdadeiro.

## Atualização de catálogo em massa por planilha

Implemente exportação e importação de produtos em `.xlsx` (biblioteca `exceljs`, upload
por `@fastify/multipart`):

- **Uma linha por variação**, com os dados do produto repetidos nas linhas dele. Colunas:
  `slug_produto`, `nome`, `categoria_slug`, `preco`, `preco_promocional`, `descricao`,
  `ativo_produto`, `destaque`, `peso_g`, `altura_cm`, `largura_cm`, `comprimento_cm`,
  `sku`, `tamanho`, `cor`, `cor_hex`, `estoque_inicial`, `estoque_minimo`,
  `ativo_variacao`. Inclua uma segunda aba com as instruções em português.
- **Chaves de correspondência:** `slug_produto` e `sku`. Nunca case por nome.
- **Antes de criar variação**, confira o par `(produto, tamanho, cor)`: se já existir com
  outro SKU, recuse a linha apontando o SKU correto. É por aí que entram peça repetida e
  estoque que não existe.
- **Estoque da planilha vale só para variação nova.** Para as existentes, ignore o valor
  e informe no relatório quantas foram ignoradas — entre baixar e subir o arquivo pode
  ter havido venda.
- **Produto ausente da planilha não é alterado nem desativado**, para permitir subir um
  arquivo com poucas linhas.
- **Célula vazia significa "não mexer"**; `0` ou `-` em `preco_promocional` remove a
  promoção.
- **Simulação obrigatória:** subir o arquivo roda a importação inteira dentro de uma
  transação, mede tudo e desfaz, devolvendo um relatório com criados, atualizados,
  estoques ignorados e erros por linha. Só depois de ver isso o lojista pode aplicar,
  com `?confirmar=true`. Aplicar é tudo-ou-nada: qualquer erro cancela a operação.
- Teto de 5.000 linhas e 10 MB por arquivo. Fotos não entram por planilha.

## Autenticação e limites

Dois papéis independentes, admin e cliente, com access token de 30 minutos e refresh de
7 dias, assinados com segredos diferentes. Senhas em bcrypt. O frontend renova o access
automaticamente ao receber 401 e repete a requisição uma vez.

Rate limit global de 300/minuto, com limites próprios: login 5 por 5 minutos, troca de
senha 5 por 15 minutos, criação de pedido e de pagamento 10 por minuto, cotação de frete
30 por minuto, importação de planilha 20 por 5 minutos. O webhook fica **isento**.

CORS restrito ao domínio da loja; em desenvolvimento, libere `localhost` e a rede local.

## Ferramentas de operação

- `npm run seed` — cria configuração da loja, administrador e, opcionalmente, catálogo
  inicial. Idempotente, e **não** sobrescreve a senha de um admin existente.
- `npm run admin:senha -- <email> "<senha>" ["<nome>"]` — cria ou redefine o
  administrador. É a saída para senha esquecida, e roda em produção com `railway run`.
- Rota autenticada de troca de senha que **exige a senha atual**, não só o token.
- Validação das variáveis de ambiente no boot com Zod, derrubando o processo com
  mensagem clara se faltar algo obrigatório. `CLOUDINARY_URL` malformada deve apenas
  desabilitar o upload com aviso, nunca derrubar a loja.

## Publicação — roteiro completo

Entregue também um README com este passo a passo.

**1. Cloudinary.** Crie a conta, copie a *API Environment variable*
(`cloudinary://api_key:api_secret@cloud_name`) e use como `CLOUDINARY_URL`. O upload de
imagem deve ser assinado pelo backend e enviado direto do navegador para o Cloudinary —
nenhuma imagem passa pelo servidor nem vira base64 no banco.

**2. Melhor Envio.** Crie a conta, cadastre o endereço de origem, gere o token de API em
*Integrações*. Configure `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_AMBIENTE`
(`sandbox` para testar, `producao` para vender), `MELHOR_ENVIO_CEP_ORIGEM` e um
`MELHOR_ENVIO_USER_AGENT` com e-mail de contato, que a API exige. Implemente cotação,
compra de etiqueta e rastreio.

**3. Mercado Pago.** Crie a aplicação em *Suas integrações*, tipo Checkout Transparente.
Pegue `MP_ACCESS_TOKEN` e `MP_PUBLIC_KEY` — de teste para desenvolver, de produção para
vender, sem misturar. Cadastre o webhook apontando para
`https://<api>/api/webhooks/mercadopago` e guarde a chave secreta em `MP_WEBHOOK_SECRET`,
do **mesmo ambiente** das credenciais: o segredo errado rejeita toda notificação real e
os pedidos param de ser confirmados.

**4. Resend.** Crie a conta, verifique o domínio do lojista, gere a API key. Configure
`EMAIL_API_KEY` e `EMAIL_REMETENTE`. Implemente quatro mensagens: pedido recebido,
pagamento confirmado, pedido enviado com rastreio, e aviso de estorno para o lojista.
Sem a chave, o envio deve virar um no-op logado, e isso precisa estar documentado — é
uma falha silenciosa clássica.

**5. Railway (backend + MySQL).** Novo projeto a partir do repositório, *Root Directory*
`backend`, mais um serviço MySQL no mesmo projeto. `DATABASE_URL = ${{MySQL.MYSQL_URL}}`
e as demais variáveis. Gere o domínio público em *Networking* e use em `API_PUBLIC_URL`.
Configure start como `npx prisma migrate deploy && node dist/server.js` e healthcheck em
`/health`. Use `npm install` no build, não `npm ci`, porque o `npm ci` apaga o
`node_modules` e esbarra no cache montado em `/app/node_modules/.cache`. Depois do
primeiro deploy, crie o admin com `railway run ... npm run admin:senha`.

**6. Netlify (frontend).** Novo site a partir do repositório, *base directory*
`frontend`, build `npm run build`, publish `frontend/dist`. Variáveis `VITE_API_URL`
(sem `/api` no fim), `VITE_APP_NOME`, `VITE_APP_COR_TEMA`, `VITE_APP_COR_FUNDO`. Inclua
`public/_redirects` com `/* /index.html 200`, senão recarregar uma rota interna dá 404.

**7. Domínio.** Aponte o domínio no Netlify (CNAME para `www`, ALIAS/ANAME no apex).
Depois de propagado, atualize `FRONTEND_URL` no Railway, senão o CORS bloqueia a loja.

**8. CI.** Configure GitHub Actions apenas para validar tipos e build em push e PR. Não
crie jobs de deploy: Railway e Netlify publicam sozinhos a partir do repositório, e um
segundo caminho só duplica o que já funciona.

## Qualidade esperada

- Valide toda entrada com Zod, com mensagens de erro em português.
- Handler de erro único, devolvendo sempre o campo `mensagem`.
- Layout mobile-first, com campos de 16px no celular (senão o Safari dá zoom ao focar),
  alvos de toque de 44px e respeito à safe area e à preferência de menos animação.
- Escreva testes automatizados para os três pontos onde um bug custa dinheiro: reserva
  de estoque, cálculo do total e processamento do webhook.
- Nunca registre segredos em log. Nunca devolva hash de senha em resposta de API.

Entregue o projeto rodando localmente com um comando de preparação do banco, um README
com o roteiro acima e o catálogo inicial semeado.

**FIM DO PROMPT**

---

### Como adaptar para cada novo cliente

1. Troque o bloco **Identidade desta instância** — é a única parte específica da loja.
2. Ajuste a lista de categorias e a grade de tamanhos ao nicho: roupa usa P/M/G/GG,
   calçado usa numeração, joia costuma ter tamanho único.
3. Se o lojista não vende por variação (produto sem tamanho/cor), mantenha a tabela de
   variações mesmo assim, com uma variação padrão por produto. Tirar a variação do
   modelo depois é muito mais caro do que carregá-la sem uso.
4. Cada cliente precisa das **próprias contas** de Mercado Pago, Melhor Envio,
   Cloudinary e Resend. O dinheiro cai direto na conta dele e as taxas são cobradas
   direto pelo gateway — deixe isso explícito em contrato.
