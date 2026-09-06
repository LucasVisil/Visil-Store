# Loja virtual — template white-label

Plataforma de e-commerce de moda pronta para ser clonada por cliente. **Não é multi-tenant:**
cada lojista recebe uma instância independente — banco próprio, deploy próprio, domínio próprio,
conta própria de Mercado Pago e de Melhor Envio. Não existe split de pagamento, comissionamento
nem painel central agregando lojas.

- **Frontend:** Vue 3 (Composition API) + TypeScript + Tailwind + Pinia + Vue Router → Netlify
- **Backend:** Fastify + TypeScript + Prisma + Zod → Railway
- **Banco:** MySQL (Railway)
- **Pagamento:** Mercado Pago (Payment Brick + webhook)
- **Frete:** Melhor Envio (cotação, etiqueta, rastreio)
- **Imagens:** Cloudinary (upload direto do navegador)

---

## Estrutura

```
.
├── catalogo/                    fotos originais dos produtos (fonte do seed)
├── scripts/
│   ├── preparar-banco.ps1       cria banco + usuário + migrations + seed (Windows)
│   └── preparar-banco.sh        o mesmo, para bash/Linux/macOS
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma        modelo de dados completo
│   │   ├── catalogo.ts          catálogo inicial: categorias, produtos e grades
│   │   ├── imagensCatalogo.ts   publica as fotos em frontend/public/catalogo
│   │   └── seed.ts              config da loja + admin + catálogo + banners
│   └── src/
│       ├── app.ts               montagem do Fastify (CORS, rate limit, erros)
│       ├── server.ts            bootstrap e desligamento gracioso
│       ├── env.ts               validação das variáveis de ambiente (Zod)
│       ├── lib/                 prisma, hash, protocolo, CPF, slug, dinheiro
│       ├── plugins/auth.ts      JWT (access curto + refresh) para admin e cliente
│       ├── routes/              um arquivo por área da API
│       ├── services/            Mercado Pago, Melhor Envio, Cloudinary, e-mail, estoque
│       └── jobs/                liberação de reservas expiradas
├── frontend/
│   ├── public/_redirects        fallback de SPA para o Netlify
│   └── src/
│       ├── api/                 cliente HTTP (refresh automático) e tipos
│       ├── components/          layouts, cards, carrossel, upload, Payment Brick
│       ├── composables/         formatação (moeda, CPF, CEP, status)
│       ├── router/              rotas públicas e do painel, com guardas
│       ├── stores/              config (tema), carrinho, autenticação
│       └── views/               telas da loja e de `views/admin/` do painel
└── .github/workflows/deploy.yml verificação de tipos e build (não publica)
```

---

## Rodando localmente

Pré-requisitos: Node 20+, MySQL 8 instalado e rodando.

### Caminho rápido: um comando prepara o banco inteiro

O script cria o schema, cria um usuário MySQL dedicado à aplicação (o backend
nunca se conecta como root), grava o `DATABASE_URL` e os segredos de JWT em
`backend/.env`, aplica as migrations e semeia loja, catálogo e banners.

```powershell
# Windows (PowerShell) — pergunta a senha do root em seguida
powershell -ExecutionPolicy Bypass -File scripts\preparar-banco.ps1
```

```bash
# Linux/macOS/Git Bash
bash scripts/preparar-banco.sh <senha-do-root-mysql>
```

Parâmetros úteis do script PowerShell: `-NomeBanco`, `-UsuarioApp`, `-NomeLoja`,
`-AdminEmail`, `-AdminSenha` e `-Recriar` (apaga e recria o banco, pedindo
confirmação). Credenciais padrão do painel: `admin@loja.local` / `admin12345` —
troque-as antes de publicar.

### Ou passo a passo

```bash
cd backend
cp .env.example .env          # preencha DATABASE_URL e os segredos
npm install
npx prisma migrate deploy     # ou `migrate dev` para criar novas migrations
npm run seed                  # LojaConfig + admin + catálogo + banners
npm run dev                   # http://localhost:3333
```

Variáveis do seed: `NOME_LOJA`, `ADMIN_NOME`, `ADMIN_EMAIL`, `ADMIN_SENHA` e
`SEED_CATALOGO=false` para subir uma instância sem catálogo nenhum.

### Catálogo e fotos

`backend/prisma/catalogo.ts` descreve categorias, produtos, grades de tamanho e
estoque inicial. As fotos ficam em `catalogo/` na raiz, com o nome original do
fornecedor; o seed as publica em `frontend/public/catalogo/` já renomeadas para
`<slug-do-produto>-1.webp`, `-2.webp`… casando pelo prefixo numérico do arquivo
(campo `origem` de cada produto).

```bash
npm run catalogo:imagens      # republica só as fotos, sem tocar no banco
npm run seed                  # atualiza o banco com as fotos novas
```

O seed é idempotente: produtos são casados pelo slug e variações pelo SKU. Nome,
preço, descrição e fotos são atualizados a cada execução, mas **o estoque de uma
variação que já existe nunca é sobrescrito** — o que manda nele é o painel.

### Frontend

```bash
cd frontend
cp .env.example .env          # VITE_API_URL=http://localhost:3333
npm install
npm run dev                   # http://localhost:5173
```

Painel administrativo em `/admin/login`.

### Webhook em desenvolvimento

O Mercado Pago precisa alcançar sua API por uma URL pública. Suba um túnel e aponte
`API_PUBLIC_URL` para ele:

```bash
ngrok http 3333
# .env → API_PUBLIC_URL="https://xxxx.ngrok-free.app"
```

Sem isso o Pix nunca sai de `PENDENTE` no ambiente local.

---

## Variáveis de ambiente

### Backend

| Variável | Obrigatória | Para quê |
| --- | --- | --- |
| `DATABASE_URL` | sim | string de conexão MySQL |
| `JWT_SECRET` | sim | assina o access token (30 min) |
| `JWT_REFRESH_SECRET` | sim | assina o refresh token (7 dias) |
| `MP_ACCESS_TOKEN` | sim | conta Mercado Pago **do lojista** |
| `MP_PUBLIC_KEY` | sim | exposta ao navegador via `/api/config` |
| `MP_WEBHOOK_SECRET` | recomendada | valida a assinatura `x-signature` do webhook |
| `MELHOR_ENVIO_TOKEN` | sim | conta Melhor Envio **do lojista** |
| `MELHOR_ENVIO_AMBIENTE` | sim | `sandbox` ou `producao` |
| `MELHOR_ENVIO_CEP_ORIGEM` | sim | CEP de onde as encomendas saem |
| `MELHOR_ENVIO_USER_AGENT` | sim | exigido pela API (`Loja (contato@loja.com.br)`) |
| `CLOUDINARY_URL` | sim | `cloudinary://api_key:api_secret@cloud_name` |
| `EMAIL_API_KEY` | opcional | Resend; sem ela os e-mails viram log |
| `EMAIL_REMETENTE` | opcional | remetente dos e-mails transacionais |
| `API_PUBLIC_URL` | sim em prod | URL pública desta API, usada no `notification_url` |
| `FRONTEND_URL` | sim | origem liberada no CORS e base dos links de e-mail |
| `PORT` | não | padrão 3333 (o Railway injeta a sua) |

Gere os segredos com `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

### Frontend

| Variável | Para quê |
| --- | --- |
| `VITE_API_URL` | URL da API no Railway (sem `/api` no fim) |

---

## Deploy

### Backend + MySQL no Railway

1. **New Project → Deploy from GitHub repo**, selecionando este repositório.
2. No serviço criado, **Settings → Root Directory: `backend`**.
3. **New → Database → MySQL** no mesmo projeto. O Railway cria `MYSQL_URL`.
4. No serviço do backend, **Variables**: `DATABASE_URL = ${{MySQL.MYSQL_URL}}` e todas as
   variáveis da tabela acima.
5. **Settings → Networking → Generate Domain**. Use esse domínio em `API_PUBLIC_URL` e no
   `VITE_API_URL` do frontend.

`railway.json` já define o start como `npx prisma migrate deploy && node dist/server.js` —
as migrations rodam sozinhas a cada deploy. O healthcheck aponta para `/health`.

Depois do primeiro deploy, crie o admin:

```bash
railway run --service <nome-do-servico> npm run seed
```

### Frontend no Netlify

1. **Add new site → Import from GitHub**.
2. **Base directory:** `frontend` · **Build command:** `npm run build` · **Publish:** `frontend/dist`.
3. **Environment variables:** `VITE_API_URL = https://<seu-backend>.up.railway.app`.
4. O SPA fallback já vem em `frontend/public/_redirects` e em `netlify.toml`
   (`/* /index.html 200`) — sem isso, recarregar `/produto/algo` devolve 404.

### Domínio próprio do lojista

- No Netlify: **Domain settings → Add custom domain** e siga as instruções de DNS
  (`CNAME www → <site>.netlify.app`, apex via ALIAS/ANAME ou os IPs do Netlify).
- Depois de propagado, atualize `FRONTEND_URL` no Railway para o domínio final —
  senão o CORS bloqueia a loja em produção.
- HTTPS é emitido automaticamente pelo Netlify (Let's Encrypt).

### Integração contínua

`.github/workflows/deploy.yml` valida tipos e build das duas pontas em todo push e PR.
Ele **não publica**: quem publica são as integrações do Railway e do Netlify com o
repositório, que disparam sozinhas a cada push em `main`. O Netlify tem `frontend`
como base directory, então cancela o build quando o commit não toca nessa pasta —
um deploy "Canceled" logo depois de um commit só de backend é o esperado, não falha.

Única configuração no repositório: a variable `VITE_API_URL`, usada no build do frontend.

---

## Integrações

### Mercado Pago

O frontend usa o **Payment Brick** (`sdk.mercadopago.com/js/v2`, carregado no `index.html`).
O cartão é tokenizado dentro do iframe do Mercado Pago: o backend recebe apenas o token, o que
mantém a aplicação fora do escopo pesado de PCI-DSS. Pix e boleto não geram token.

O `MP_ACCESS_TOKEN` fica só no ambiente do backend — nunca no banco nem no bundle do navegador.

**O webhook é a única fonte de verdade sobre o pagamento.** `POST /api/webhooks/mercadopago`
confere a assinatura `x-signature`, **reconsulta a API** (nunca confia no status que veio no corpo)
e só então move o pedido para `PAGO` ou `CANCELADO`. A resposta do navegador nunca muda status.

Configure o webhook no painel do Mercado Pago apontando para
`https://<sua-api>/api/webhooks/mercadopago`, evento **Pagamentos**, e copie a chave secreta
para `MP_WEBHOOK_SECRET`.

### Melhor Envio

Cotação em `POST /api/frete/cotacao`; compra da etiqueta em `POST /api/admin/pedidos/:id/etiqueta`
(carrinho → checkout → geração → impressão), com rastreio em seguida.

O valor do frete é **recalculado no servidor** ao criar o pedido: o preço que veio do navegador
nunca entra no total.

A modalidade de coleta vem da transportadora escolhida e é devolvida na resposta da etiqueta
(`agencia` = o lojista posta; `coleta` = a transportadora busca). O painel mostra esse aviso —
não presuma postagem em agência.

### Cloudinary

`POST /api/admin/uploads/assinatura` devolve uma assinatura de curta duração; o navegador envia
o arquivo direto para o Cloudinary. O banco guarda apenas a URL e o `public_id`. Nada de base64.

---

## Decisões que valem conhecer antes de mexer

**Reserva de estoque.** Criar o pedido grava linhas em `ReservaEstoque` com validade de 15 minutos.
O estoque exibido na loja é sempre `estoque − reservas ativas`, então dois clientes não compram a
mesma última peça. O estoque só é debitado de fato quando o pagamento é confirmado
(`baixarEstoqueDoPedido`, idempotente). Um job de minuto em minuto cancela pedidos cujas reservas
venceram.

**Preços.** O carrinho do navegador é sugestão. Ao criar o pedido o backend relê preço e frete do
banco e da API do Melhor Envio — o cliente não consegue forjar valores.

**Produtos vendidos não são excluídos.** Excluir um produto ou variação com histórico quebraria os
pedidos antigos; nesses casos o sistema desativa em vez de apagar, e avisa na resposta.

**Consulta pública de pedido.** Exige protocolo **e** e-mail ou CPF. Protocolo inexistente e dados
que não conferem devolvem a mesma mensagem, para não confirmar a existência de um pedido a quem
não conhece o comprador.

**Tema white-label.** Nenhum dado de marca está no código. `GET /api/config` devolve nome, logo,
cores e contatos; o store de configuração aplica as cores como CSS custom properties
(`--color-primary`, `--color-secondary`) e o Tailwind as consome pelas classes `primaria` e
`secundaria`. Trocar a identidade de um cliente é preencher a tela de Configurações — não é
alterar código.

---

## Checklist para abrir uma instância nova

1. Clonar o repositório para o repositório do cliente.
2. Criar o projeto no Railway (MySQL + serviço com root `backend`) e preencher as variáveis.
3. Rodar `npm run seed` com `NOME_LOJA`, `ADMIN_EMAIL` e `ADMIN_SENHA` do cliente.
4. Criar o site no Netlify apontando para `frontend`, com `VITE_API_URL`.
5. Apontar o domínio do lojista para o Netlify e atualizar `FRONTEND_URL` no Railway.
6. Cadastrar as credenciais **do lojista**: Mercado Pago, Melhor Envio, Cloudinary.
7. Registrar o webhook do Mercado Pago e salvar `MP_WEBHOOK_SECRET`.
8. Entrar em `/admin`, preencher Configurações (logo, cores, contato, política de trocas) e
   cadastrar categorias, produtos e banners.
9. Testar uma compra ponta a ponta em sandbox antes de virar a chave para produção.

---

## Fora do escopo do MVP

Nota fiscal eletrônica (emissão continua manual, fora do sistema), cupons e promoções automáticas,
avaliações de produto, split de pagamento/marketplace e qualquer painel central agregando lojas.
