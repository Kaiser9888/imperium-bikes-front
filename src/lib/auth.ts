import { ptBR } from "@clerk/localizations"

/** Só aceita caminho interno, para o ?redirect_url= não levar a outro site. */
export function destinoSeguro(redirectUrl: string | string[] | undefined): string {
    const url = Array.isArray(redirectUrl) ? redirectUrl[0] : redirectUrl
    return url && url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\") ? url : "/"
}

/** Situações em que a tradução do Clerk falta ou não diz o que fazer. */
const MENSAGENS: Record<string, string> = {
    form_identifier_exists__email_address: "Este e-mail já tem conta. Toque em Entrar, no fim desta tela.",
    form_username_invalid_length: "O nome de usuário precisa ter de 4 a 64 caracteres.",
    form_identifier_not_found: "Não achamos conta com esse e-mail ou nome de usuário. Confira ou toque em Cadastre-se.",
    strategy_for_user_invalid: "Esta conta entra pelo Google. Use o botão Continuar com Google.",
    verification_expired: "O código venceu. Peça outro em Reenviar código.",
    verification_failed: "Muitas tentativas com o código errado. Peça outro em Reenviar código.",
    too_many_requests: "Muitas tentativas seguidas. Espere um minuto e tente de novo.",
    user_locked: "Conta bloqueada por alguns minutos, por excesso de tentativas. Tente mais tarde.",
}

/** Traduz o erro do Clerk pelo código; sem tradução, devolve uma mensagem genérica. */
export function mensagemDeErro(error: unknown): string {
    const { code, errors } = (error ?? {}) as { code?: unknown; errors?: { code?: unknown; meta?: { paramName?: unknown } }[] }
    const codigo = errors?.[0]?.code ?? code
    const traducoes = { ...(ptBR.unstable__errors as Record<string, unknown> | undefined), ...MENSAGENS }
    // O Clerk separa o campo do código: "form_identifier_exists" + "email_address"
    for (const chave of [`${codigo}__${errors?.[0]?.meta?.paramName}`, String(codigo)]) {
        const traduzida = traducoes[chave]
        if (typeof traduzida === "string" && traduzida) return traduzida
    }
    return "Não foi possível concluir. Confira os dados e tente novamente."
}
