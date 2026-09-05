# Loja virtual white-label — situação atual, custos e próximos passos

Documento de apoio para a Visil montar proposta comercial e priorizar o desenvolvimento.
Duas audiências diferentes: as seções **1 a 4** servem de base para a conversa com o cliente;
as seções **5 e 6** são internas.

> **Sobre os números:** os preços de infraestrutura vêm das tabelas públicas dos fornecedores e
> mudam sem aviso — confirme antes de fechar contrato. As faixas de preço de venda na seção 4 são
> um ponto de partida construído sobre o custo, **não** pesquisa de mercado do seu nicho.
> Cotação usada: **US$ 1 = R$ 5,50**.

---

## 1. O que já está pronto

Plataforma completa de e-commerce de moda, entregue como **template white-label**: cada lojista
recebe uma instância independente — banco, deploy, domínio e contas de pagamento e frete próprios.

### Loja (cliente final)

| Recurso | Situação |
| --- | --- |
| Catálogo com categorias, busca e paginação | pronto |
| Variação por tamanho e cor, com estoque por variação | pronto |
| Carrinho persistente no aparelho | pronto |
| Cálculo de frete por CEP (Melhor Envio) | pronto |
| Checkout com compra rápida **sem cadastro** | pronto |
| Cadastro e login opcionais | pronto |
| Pagamento por Pix, boleto e cartão (Mercado Pago) | pronto |
| Protocolo do pedido e consulta pública (protocolo + e-mail ou CPF) | pronto |
| Área do cliente com histórico, status e rastreio | pronto |
| Política de privacidade (LGPD) | pronto |
| App instalável (PWA) em celular, tablet e computador | pronto |

### Painel do lojista

| Recurso | Situação |
| --- | --- |
| Visão geral: pedidos pendentes, vendas do dia, **alerta de estoque baixo** | pronto |
| Produtos: cadastro, grade de variações, fotos com reordenação por arrastar | pronto |
| Categorias e banners da home | pronto |
| Pedidos: filtro por status, geração de etiqueta, atualização de status | pronto |
| Configurações: nome, logo, cores, contato, política de trocas | pronto |

### Decisões técnicas que protegem o lojista

- **Reserva de estoque no checkout.** O item fica preso por 15 minutos enquanto o cliente paga.
  Dois compradores não levam a mesma última peça.
- **Preço e frete recalculados no servidor.** O que vem do navegador é ignorado no total —
  não dá para forjar valores manipulando a página.
- **O pagamento só é confirmado pelo webhook do Mercado Pago.** A resposta do navegador nunca
  muda o status do pedido, o que fecha a porta para pedido "pago" sem dinheiro ter entrado.
- **Dados de cartão nunca passam pelo servidor.** O Payment Brick tokeniza dentro do domínio do
  Mercado Pago, o que mantém a operação fora do escopo pesado de PCI-DSS.
- **Produto já vendido não é excluído, é desativado** — o histórico dos pedidos antigos continua
  íntegro.

### PWA e responsividade

Instalável na tela inicial de Android, iOS, Windows e macOS, com ícone próprio, atalhos para
sacola e rastreio, e funcionamento parcial offline (catálogo já visitado e fotos ficam em cache;
finalizar compra exige conexão).

Layout mobile-first construído em quatro faixas: **celular** (abaixo de 640px, 2 colunas),
**tablet retrato** (640–1024px, 3 colunas com menu e busca completos), **notebook** (1024–1280px,
4 colunas) e **monitor grande** (acima de 1280px, 5 colunas). Campos com 16px no celular para
o Safari não dar zoom ao focar, alvos de toque de 44px, respeito à *safe area* de aparelhos com
notch e à preferência de menos animação do sistema.

*Ainda não houve verificação visual em aparelho nem em emulador — os breakpoints estão
implementados e o build compila, mas conferir as quatro faixas na tela é um passo pendente,
principalmente no iPhone, onde o Safari tem particularidades próprias.*

---

## 2. O que **não** está incluído

Precisa estar claro na proposta, para não virar expectativa frustrada:

- **Emissão de nota fiscal** — continua manual, fora do sistema.
- **Cupons de desconto e promoções automáticas.**
- **Avaliações de produto.**
- **Marketplace / split de pagamento** — o dinheiro cai direto na conta do lojista.
- **Integração com marketplaces** (Mercado Livre, Shopee) e com ERP.
- **Produção de conteúdo:** fotos, textos e cadastro do catálogo inicial. Se a Visil for fazer,
  cobre à parte ou embuta no setup.

---

## 3. Custo de operar cada instância

### Custo fixo mensal, por loja

| Serviço | Plano | Custo | Observação |
| --- | --- | --- | --- |
| Railway (API + MySQL) | Hobby | US$ 5 + uso | ~R$ 28 na base; loja pequena costuma caber no crédito incluso |
| Netlify (site) | Free | R$ 0 | 100 GB de banda e 300 min de build por mês |
| Cloudinary (fotos) | Free | R$ 0 | 25 créditos/mês |
| Resend (e-mails) | Free | R$ 0 | 3.000 e-mails/mês, teto de 100/dia |
| Domínio `.com.br` | Registro.br | ~R$ 40/ano | ≈ R$ 3,33/mês |
| **Total de partida** | | **≈ R$ 31–60/mês** | conforme o consumo no Railway |

### Custo variável — não é da Visil, mas entra na conta do lojista

| Item | Taxa aproximada |
| --- | --- |
| Mercado Pago — Pix | ~0,99% por transação |
| Mercado Pago — cartão | ~3,79% a 4,98%, conforme o prazo de recebimento |
| Mercado Pago — boleto | valor fixo por boleto pago |
| Melhor Envio | sem mensalidade; paga-se o frete de cada envio |

**Deixe explícito na proposta que essas taxas são do lojista e cobradas direto pelo gateway.**
É a origem mais comum de mal-entendido em contrato de e-commerce.

### Quando cada camada estoura

| Faixa | Pedidos/mês | Infra necessária | Custo/mês |
| --- | --- | --- | --- |
| **Inicial** | até ~300 | tudo no free/Hobby | R$ 31–60 |
| **Crescimento** | 300–1.500 | Railway com mais uso; Resend pago (US$ 20) | R$ 140–250 |
| **Escala** | 1.500+ | Railway Pro (US$ 20 + uso); CDN de imagens dedicada | R$ 350–600 |

**Atenção ao Cloudinary.** O salto do plano gratuito para o pago é grande (US$ 89/mês). Uma loja
com catálogo grande e muita visita chega lá antes de o faturamento justificar. A recomendação é
migrar as imagens para **Cloudflare R2** ou **Bunny.net** antes disso — custo na casa de poucos
dólares para o mesmo volume. Trocar depois é trabalhoso; vale planejar cedo.

---

## 4. Sugestão de precificação

Faixas construídas a partir do custo, com margem para suporte e manutenção. **Valide contra o
seu mercado antes de usar.**

### Implantação (uma vez)

O template já existe, então a implantação é configuração e não desenvolvimento: criar as contas
de infraestrutura, apontar o domínio, aplicar a identidade visual, treinar o lojista.

| Pacote | O que inclui | Faixa |
| --- | --- | --- |
| **Básico** | Instância no ar, domínio, identidade aplicada, treinamento de 1h. Catálogo por conta do lojista. | R$ 2.500 – 3.500 |
| **Completo** | O do Básico + cadastro de até 50 produtos com fotos que o lojista fornecer + configuração de Mercado Pago e Melhor Envio junto com ele. | R$ 4.500 – 6.500 |

Uma alavanca comercial que costuma funcionar: **reduzir o setup pela metade em troca de contrato
de 12 meses de manutenção.** Melhora sua previsibilidade e baixa a barreira de entrada.

### Manutenção mensal

| Plano | Inclui | Sugestão |
| --- | --- | --- |
| **Essencial** | Hospedagem, atualizações de segurança, suporte por e-mail em até 2 dias úteis. Até 300 pedidos/mês. | R$ 249/mês |
| **Crescimento** | Essencial + suporte no WhatsApp em até 1 dia útil + até 2h/mês de ajustes. Até 1.500 pedidos/mês. | R$ 449/mês |
| **Escala** | Crescimento + infra dedicada + até 6h/mês de ajustes + relatório mensal. | R$ 799/mês |

Sobre a margem: no plano Essencial, o custo de infra fica em torno de R$ 31–60. O que você está
cobrando de verdade é **disponibilidade, suporte e responsabilidade** — não servidor. Vale dizer
isso com todas as letras na proposta, senão o cliente compara com o preço de uma hospedagem
compartilhada e a conversa emperra.

### O que deixar em contrato

- Taxas de Mercado Pago e Melhor Envio são do lojista, cobradas direto por eles.
- Nota fiscal é responsabilidade do lojista (hoje o sistema não emite).
- Limite de horas de ajuste por mês, e o valor da hora excedente.
- Prazo de resposta por plano (SLA).
- O que acontece com os dados se o contrato terminar (exportação e prazo de retenção).

---

## 5. Próximos passos — o que ajustar antes do primeiro cliente real

### Bloqueadores (fazer antes de vender)

1. **Testes automatizados.** Hoje são zero. O código foi verificado por compilação e teste manual
   de rotas, não por suíte de testes. Reserva de estoque, cálculo de total e o webhook de
   pagamento são os três pontos onde um bug custa dinheiro de verdade. **Estimativa: 16–24h.**
2. **Teste ponta a ponta em sandbox.** Nenhuma chamada real ao Mercado Pago, Melhor Envio ou
   Cloudinary foi executada — faltavam credenciais. Precisa de uma compra completa em sandbox,
   incluindo o webhook chegando de fora. **Estimativa: 4–8h.**
3. **Backup do banco.** O plano Hobby do Railway não faz backup automático. Sem isso, um acidente
   apaga o histórico de pedidos do lojista. **Estimativa: 4h.**
4. **Monitoramento de erros.** Hoje só há log no Railway, que ninguém lê proativamente. Um Sentry
   (plano gratuito) avisa quando um checkout quebra em produção. **Estimativa: 3h.**
5. **Fluxo de exclusão de dados (LGPD).** A política está escrita, mas não existe o procedimento
   para atender um pedido de exclusão. **Estimativa: 6h.**

### Risco que precisa de decisão sua

6. **SEO.** O site é renderizado no navegador (SPA). O Google indexa, mas com desvantagem clara
   frente a concorrentes com renderização no servidor — e tráfego orgânico é o canal mais barato
   para loja de moda. Três caminhos:
   - *Não fazer nada* e apostar em Instagram e tráfego pago. Custo zero, teto de crescimento baixo.
   - *Pré-renderizar* as páginas de produto e categoria no build. **~16h**, resolve boa parte.
   - *Migrar para Nuxt* (SSR de verdade). **~60–80h**, melhor resultado, refaz o frontend.

   Minha recomendação: pré-renderização agora, e reavaliar quando algum cliente depender de
   orgânico para crescer.

### Alto valor comercial (os primeiros pedidos que você vai ouvir)

7. **Cupons de desconto.** É o pedido nº 1 de lojista de moda. **~12h.**
8. **Pixel do Meta e Google Analytics.** Pedido no primeiro dia por quem faz tráfego pago. **~6h.**
9. **Frete grátis acima de um valor.** Alavanca direta de ticket médio. **~4h.**
10. **Recuperação de carrinho abandonado** por e-mail. **~12h.**
11. **Avaliações de produto.** Prova social converte. **~16h.**

### Melhorias de operação

12. Múltiplos endereços salvos por cliente. **~8h.**
13. Relatório de vendas por período, exportável. **~10h.**
14. Integração de nota fiscal (NFe.io ou Focus NFe) — tira trabalho manual recorrente do lojista
    e vira argumento de venda do plano superior. **~24h.**

---

## 6. O ponto de atenção do modelo de negócio

A arquitetura de **uma instância por cliente** foi a decisão certa para começar: isola falhas,
cada lojista usa a própria conta de pagamento, e um problema numa loja não derruba as outras.

O custo dela é operacional e **cresce em linha reta**. Com 20 clientes, são 20 projetos no Railway,
20 deploys, 20 bancos para monitorar e atualizar. Uma correção de segurança precisa ser aplicada
20 vezes.

Dois marcos para vigiar:

- **A partir de ~10 clientes:** automatize a criação de instância (script de provisionamento) e o
  deploy em lote. Sem isso, o tempo de manutenção começa a comer a margem.
- **A partir de ~25 clientes:** vale reavaliar o modelo multi-tenant. Seria trabalho real —
  o schema hoje não tem identificador de loja (por decisão de projeto), então seria preciso
  adicioná-lo em todas as tabelas, revisar cada consulta e migrar os dados existentes. Estimativa
  grosseira: 80–120h. É uma decisão que muda o custo de operação de forma permanente e não deve
  ser tomada às pressas.

Enquanto isso, o modelo atual sustenta bem a fase de validação e os primeiros clientes.
