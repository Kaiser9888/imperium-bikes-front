import { useEffect } from "react"

/**
 * Enquanto `ativo`, pergunta antes de fechar, recarregar ou tocar num link ou no Voltar da página.
 * ponytail: o gesto de voltar do celular não passa por aqui; se fizer falta, tratar o popstate.
 */
export function useConfirmarSaida(ativo: boolean, pergunta: string, outrosAlvos = "") {
    useEffect(() => {
        if (!ativo) return
        const aoFechar = (e: BeforeUnloadEvent) => {
            e.preventDefault()
            e.returnValue = ""
        }
        const aoTocar = (e: MouseEvent) => {
            const alvo = (e.target as Element | null)?.closest?.(`a[href]:not([target="_blank"]), .back-btn${outrosAlvos && `, ${outrosAlvos}`}`)
            if (!alvo || window.confirm(pergunta)) return
            e.preventDefault()
            e.stopPropagation()
        }
        window.addEventListener("beforeunload", aoFechar)
        document.addEventListener("click", aoTocar, true)
        return () => {
            window.removeEventListener("beforeunload", aoFechar)
            document.removeEventListener("click", aoTocar, true)
        }
    }, [ativo, pergunta, outrosAlvos])
}
