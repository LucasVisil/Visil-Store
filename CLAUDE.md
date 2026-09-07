# Instruções para agentes neste repositório

Loja virtual white-label (Vue 3 + Fastify + Prisma + MySQL), uma instância por lojista.
Antes de mexer em qualquer regra de negócio, leia **`DOCUMENTACAO-DO-SISTEMA.md`** —
principalmente o tópico 7, que explica o *porquê* das decisões contraintuitivas. O
`README.md` cobre instalação e deploy.

## Documentação anda junto com o código

Mudou uma regra descrita na documentação? **Atualize o tópico correspondente no mesmo
commit**, sem perguntar. Vale para reserva de estoque, webhook do Mercado Pago,
confirmação de pagamento, importação por planilha, integrações e variáveis de ambiente.
Se a mudança for uma regra que uma loja nova deveria já nascer com ela, atualize também
o prompt do tópico 14.

Documento errado é pior que documento ausente: leva à decisão errada com confiança.

## Convenções

- **Português do Brasil em tudo**: nomes de variáveis, funções, rotas, colunas do banco,
  mensagens de erro e textos de tela.
- **Comentários explicam o porquê**, nunca o que o código faz. Se não há um porquê
  interessante, não há comentário.
- **Mensagens de commit**: assunto sem acentos, no imperativo, dizendo o efeito; corpo
  explicando o motivo e o que quebrava antes. Um commit por mudança coerente.
- Valide toda entrada com Zod; erros sempre no campo `mensagem`.

## Comandos

```bash
cd backend  && npm run dev            # API em watch (porta de PORT, padrão 3333)
cd backend  && npx tsc -p tsconfig.json --noEmit   # checagem de tipos
cd frontend && npm run dev            # loja e painel
cd frontend && npm run build          # build de produção
cd backend  && npm run seed           # config da loja + admin + catálogo
cd backend  && npm run admin:senha -- <email> "<senha>"   # cria/redefine admin
```

Não há suíte de testes. A verificação antes de commitar é `tsc --noEmit` no backend e
`npm run build` no frontend.

## Deploy

Railway (backend + MySQL) e Netlify (frontend) publicam sozinhos a cada push em `main`.
O GitHub Actions **só valida** tipos e build — não crie jobs de deploy ali.

O Netlify tem `frontend` como base directory, então **cancela** o build quando o commit
não toca essa pasta. Um deploy "Canceled" depois de um commit só de backend é o
esperado, não é falha.

## Armadilhas já pagas neste projeto

- **Nunca use `z.coerce.boolean()` em query string.** `Boolean('false')` é `true`, então
  qualquer texto vira verdadeiro. Use os helpers de `backend/src/lib/zodQuery.ts`.
- **O webhook nunca confia no status que vem no corpo** — sempre reconsulta a API do
  Mercado Pago. Caso ignorado responde 200, porque o gateway reenvia tudo que não for
  2xx e retentativa não resolve o que não tem solução.
- **A virada `PENDENTE → PAGO` é uma trava**, feita com UPDATE condicional atômico, e a
  baixa de estoque cai no mesmo commit. Ler o status e só depois gravar faz o estoque
  cair duas vezes na mesma venda.
- **O build no Railway usa `npm install`, não `npm ci`**: o `npm ci` apaga o
  `node_modules` e esbarra no cache montado em `/app/node_modules/.cache`.
- **Sem `EMAIL_API_KEY` nenhum e-mail é enviado**, silenciosamente — o envio vira um
  no-op logado. Sem `MP_WEBHOOK_SECRET`, a assinatura do webhook não é verificada.
