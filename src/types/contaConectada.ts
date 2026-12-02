// types/contaConectada.ts
export interface ContaConectadaResponse {
  temConta: boolean;
  onboardingCompleto: boolean;
  /** Cadastro enviado e o Stripe conferindo: não mandar de volta ao formulário. */
  emAnalise?: boolean;
  /** Vende normalmente, mas a Stripe está segurando o depósito no banco (conta "Restrita"). */
  saqueBloqueado?: boolean;
  /** Há dados a enviar à Stripe; sem isso, é só esperar a análise. */
  temPendencia?: boolean;
  /** O último depósito no banco voltou (conta bancária errada). */
  repasseFalhou?: boolean;
  onboardingUrl?: string;
}