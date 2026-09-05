import { z, ZodIssueCode, ZodParsedType } from 'zod';

/**
 * Mensagens padrão do Zod em português.
 * Só entram em cena quando a regra não define uma mensagem própria — as mensagens
 * específicas de cada rota continuam valendo.
 */
const mapaPtBr: z.ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined || issue.received === ZodParsedType.null) {
        return { message: 'Campo obrigatório.' };
      }
      return { message: `Tipo inválido: esperado ${issue.expected}.` };

    case ZodIssueCode.invalid_enum_value:
      return { message: `Valor inválido. Use um destes: ${issue.options.join(', ')}.` };

    case ZodIssueCode.invalid_string:
      if (issue.validation === 'email') return { message: 'Informe um e-mail válido.' };
      if (issue.validation === 'url') return { message: 'Informe uma URL válida.' };
      return { message: 'Formato inválido.' };

    case ZodIssueCode.too_small:
      if (issue.type === 'string') {
        return issue.minimum === 1
          ? { message: 'Campo obrigatório.' }
          : { message: `Informe ao menos ${issue.minimum} caracteres.` };
      }
      if (issue.type === 'array') {
        return { message: `Informe ao menos ${issue.minimum} item(ns).` };
      }
      return { message: `O valor mínimo é ${issue.minimum}.` };

    case ZodIssueCode.too_big:
      if (issue.type === 'string') {
        return { message: `Use no máximo ${issue.maximum} caracteres.` };
      }
      if (issue.type === 'array') {
        return { message: `Informe no máximo ${issue.maximum} item(ns).` };
      }
      return { message: `O valor máximo é ${issue.maximum}.` };

    case ZodIssueCode.not_multiple_of:
      return { message: `O valor deve ser múltiplo de ${issue.multipleOf}.` };

    default:
      return { message: ctx.defaultError };
  }
};

export function aplicarMensagensPtBr() {
  z.setErrorMap(mapaPtBr);
}
