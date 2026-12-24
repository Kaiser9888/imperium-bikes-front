import api from "@/lib/api"
import { ANUNCIOS_ABERTOS } from "@/lib/anuncios"

/** Os mesmos ids aceitos pelo backend (SupportController). */
export const CATEGORIAS_SUPORTE = [
    { id: "IDEIA", label: "Ideia para melhorar o site" },
    { id: "ERRO", label: "Erro no site (versão beta)" },
    { id: "COMPRAS", label: "Compras e pedidos" },
    { id: "VENDAS", label: "Vendas e anúncios de produtos" },
    { id: "PAGAMENTOS", label: "Pagamentos, Carteira e saques" },
    { id: "EVENTOS", label: "Eventos" },
    { id: "VIDEOS", label: ANUNCIOS_ABERTOS ? "Vídeos e monetização" : "Vídeos" },
    ...(ANUNCIOS_ABERTOS ? [{ id: "ANUNCIOS", label: "Anunciar nos vídeos" }] : []),
    { id: "CONTA", label: "Conta e login" },
    { id: "PRIVACIDADE", label: "Privacidade e meus dados (LGPD)" },
    { id: "DENUNCIA", label: "Denúncia ou uso indevido de conteúdo" },
    { id: "OUTRO", label: "Outro assunto" },
]

export type Chamado = {
    id: string
    category: string
    subject: string
    message: string
    status: "OPEN" | "ANSWERED"
    answer: string | null
    createdAt: string
    answeredAt: string | null
    userName: string | null
    userEmail: string | null
}

export const CHAMADOS_POR_PAGINA = 50

export const suporteService = {
    async abrir(dados: { category: string; subject: string; message: string }): Promise<Chamado> {
        return (await api.post("/api/support", dados)).data
    },
    async meus(): Promise<Chamado[]> {
        return (await api.get("/api/support/mine", { params: { size: 50 } })).data.content
    },
    // ---- admin
    async porStatus(status: Chamado["status"], page = 0): Promise<{ content: Chamado[]; last: boolean }> {
        return (await api.get("/api/support", { params: { status, page, size: CHAMADOS_POR_PAGINA } })).data
    },
    async responder(id: string, answer: string): Promise<Chamado> {
        return (await api.post(`/api/support/${id}/answer`, { answer })).data
    },
}
