import api from "@/lib/api"
import { desconectarStream } from "@/lib/stream"

/** Tira este aparelho dos avisos. Primeiro no navegador: com o servidor fora, os avisos param do mesmo jeito. */
export async function desligarAvisosNoAparelho() {
    const registro = await navigator.serviceWorker?.getRegistration("/")
    const inscricao = await registro?.pushManager?.getSubscription()
    if (!inscricao) return
    await inscricao.unsubscribe()
    // Sem esperar: se não chegar, o servidor apaga o aparelho sozinho no próximo aviso recusado (410)
    void api.post("/api/celular/cancelar", { endpoint: inscricao.endpoint }).catch(() => {})
}

/** Chame antes de todo signOut: sem isto, o celular seguia recebendo as mensagens da conta que saiu. */
export async function limparAparelho() {
    const limpar = Promise.allSettled([desconectarStream(), desligarAvisosNoAparelho()])
    // Chat ou navegador sem resposta não pode prender ninguém na conta
    await Promise.race([limpar, new Promise((resolve) => setTimeout(resolve, 4000))])
}
