import { env } from '../env.js';

interface Email {
  para: string;
  assunto: string;
  html: string;
}

/**
 * Envio transacional via Resend. Sem EMAIL_API_KEY o envio vira no-op logado,
 * para que o ambiente local funcione sem credenciais.
 */
async function enviar({ para, assunto, html }: Email): Promise<void> {
  if (!env.EMAIL_API_KEY) {
    console.info(`[email] não enviado (EMAIL_API_KEY ausente) para=${para} assunto=${assunto}`);
    return;
  }

  try {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.EMAIL_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: env.EMAIL_REMETENTE, to: para, subject: assunto, html }),
    });
    if (!resposta.ok) {
      console.error(`[email] falha ${resposta.status}: ${await resposta.text()}`);
    }
  } catch (erro) {
    console.error('[email] erro de rede', erro);
  }
}

const moeda = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const linkAcompanhar = (protocolo: string) =>
  `<p><a href="${env.FRONTEND_URL}/rastrear?protocolo=${protocolo}">Acompanhar pedido</a></p>`;

export function emailPedidoCriado(dados: {
  para: string;
  nome: string;
  protocolo: string;
  total: number;
  nomeLoja: string;
}) {
  return enviar({
    para: dados.para,
    assunto: `Pedido ${dados.protocolo} recebido`,
    html: `
      <p>Olá, ${dados.nome}!</p>
      <p>Recebemos seu pedido na ${dados.nomeLoja}.</p>
      <p><strong>Protocolo:</strong> ${dados.protocolo}<br/>
         <strong>Total:</strong> ${moeda(dados.total)}</p>
      <p>Assim que o pagamento for confirmado você recebe um novo aviso.</p>
      ${linkAcompanhar(dados.protocolo)}
    `,
  });
}

export function emailPagamentoConfirmado(dados: {
  para: string;
  nome: string;
  protocolo: string;
  nomeLoja: string;
}) {
  return enviar({
    para: dados.para,
    assunto: `Pagamento confirmado - pedido ${dados.protocolo}`,
    html: `
      <p>Olá, ${dados.nome}!</p>
      <p>O pagamento do pedido <strong>${dados.protocolo}</strong> foi confirmado.</p>
      <p>Já estamos preparando seu envio.</p>
      ${linkAcompanhar(dados.protocolo)}
    `,
  });
}

/**
 * Aviso para quem opera a loja, não para o cliente: o dinheiro de um pedido que já
 * estava confirmado voltou (estorno ou chargeback). O pedido não muda de status
 * sozinho — a mercadoria pode já ter saído, e cancelar não a traz de volta.
 */
export function emailPagamentoRevertido(dados: {
  para: string;
  pedidoId: number;
  protocolo: string;
  motivo: string;
  statusPedido: string;
  total: number;
  nomeCliente: string;
  nomeLoja: string;
}) {
  return enviar({
    para: dados.para,
    assunto: `Atenção: pagamento ${dados.motivo} — pedido ${dados.protocolo}`,
    html: `
      <p>O pagamento do pedido <strong>${dados.protocolo}</strong>, na ${dados.nomeLoja},
         foi <strong>${dados.motivo}</strong> no Mercado Pago.</p>
      <p><strong>Cliente:</strong> ${dados.nomeCliente}<br/>
         <strong>Total:</strong> ${moeda(dados.total)}<br/>
         <strong>Status do pedido na loja:</strong> ${dados.statusPedido}</p>
      <p>O status não foi alterado automaticamente, e o estoque não foi devolvido:
         se a mercadoria já saiu, cancelar o pedido no sistema não a traz de volta.
         Confira o caso e decida o que fazer.</p>
      <p><a href="${env.FRONTEND_URL}/admin/pedidos/${dados.pedidoId}">Abrir o pedido no painel</a></p>
    `,
  });
}

export function emailPedidoEnviado(dados: {
  para: string;
  nome: string;
  protocolo: string;
  codigoRastreio: string | null;
  nomeLoja: string;
}) {
  const rastreio = dados.codigoRastreio
    ? `<p><strong>Código de rastreio:</strong> ${dados.codigoRastreio}</p>`
    : '';

  return enviar({
    para: dados.para,
    assunto: `Pedido ${dados.protocolo} enviado`,
    html: `
      <p>Olá, ${dados.nome}!</p>
      <p>Seu pedido <strong>${dados.protocolo}</strong> foi despachado.</p>
      ${rastreio}
      ${linkAcompanhar(dados.protocolo)}
    `,
  });
}
