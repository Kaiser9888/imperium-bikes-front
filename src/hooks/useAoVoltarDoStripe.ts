import { useEffect } from "react"

/**
 * Botão voltar do navegador depois de ir ao Stripe: a página volta congelada como estava, com o botão
 * ainda "Redirecionando..." e sem dar para tocar. Aqui ela é avisada para destravar.
 */
export function useAoVoltarDoStripe(destravar: () => void) {
    useEffect(() => {
        const voltou = (evento: PageTransitionEvent) => {
            if (evento.persisted) destravar()
        }
        window.addEventListener("pageshow", voltou)
        return () => window.removeEventListener("pageshow", voltou)
    }, [destravar])
}
