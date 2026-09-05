export class ErroHttp extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
    this.name = 'ErroHttp';
  }
}

export const naoEncontrado = (recurso: string) => new ErroHttp(404, `${recurso} não encontrado.`);
export const requisicaoInvalida = (mensagem: string) => new ErroHttp(400, mensagem);
export const naoAutorizado = (mensagem = 'Credenciais inválidas.') => new ErroHttp(401, mensagem);
