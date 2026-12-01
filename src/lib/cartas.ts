import api from "@/lib/api"
import { API_BASE_URL } from "@/lib/api-config"

/** Carta do pódio como vem de /api/cartas. */
export interface Carta {
    id: string
    codigo: string
    temporada: number
    numero: number
    lugar: 1 | 2 | 3
    categoria: string
    nivel: "ELITE" | "AMADOR" | "INICIANTE" | null
    oficial: boolean
    nome: string
    fotoUrl: string | null
    assinaturaUrl: string | null
    resultado: string | null
    status: "EMITIDA" | "RESERVADA" | "EXPIRADA"
    reservadaAte: string | null
    emitidaEm: string | null
    donoId: string | null
    evento: { id: string; nome: string; data: string | null; local: string | null; distanciaM: number | null; subidaM: number | null }
    souDono: boolean
    podeTrocarNome: boolean
    podeTrocarFoto: boolean
    souOrganizador: boolean
    pedidoNome: string | null
    pedidoMeu: boolean
}

/** Imagem nossa (/api/files/...) vira endereço completo; foto do Clerk já vem completa. */
export const urlDaImagem = (u: string | null | undefined) => (!u ? null : u.startsWith("/api/files/") ? `${API_BASE_URL}${u}` : u)

/** Nº 0014 */
export const numeroDaCarta = (n: number) => String(n).padStart(4, "0")

export const cartasApi = {
    async ver(codigo: string): Promise<Carta> {
        return (await api.get(`/api/cartas/${encodeURIComponent(codigo)}`)).data
    },
    async doUsuario(userId: string): Promise<Carta[]> {
        return (await api.get(`/api/cartas/usuario/${userId}`)).data
    },
    async doEvento(tournamentId: string): Promise<Carta[]> {
        return (await api.get(`/api/cartas/evento/${tournamentId}`)).data
    },
    async pedir(codigo: string): Promise<Carta> {
        return (await api.post(`/api/cartas/${encodeURIComponent(codigo)}/pedir`)).data
    },
    async decidir(codigo: string, aprovar: boolean): Promise<Carta> {
        return (await api.post(`/api/cartas/${encodeURIComponent(codigo)}/pedido`, { aprovar })).data
    },
    async trocarNome(codigo: string, nome: string): Promise<Carta> {
        return (await api.put(`/api/cartas/${encodeURIComponent(codigo)}/nome`, { nome })).data
    },
    async trocarFoto(codigo: string, fotoUrl: string): Promise<Carta> {
        return (await api.put(`/api/cartas/${encodeURIComponent(codigo)}/foto`, { fotoUrl })).data
    },
    async definirAssinatura(url: string): Promise<void> {
        await api.put("/api/cartas/assinatura", { url })
    },
    /** Sobe uma imagem pelo nosso upload e devolve o caminho /api/files/... */
    async subirImagem(arquivo: Blob, nome: string): Promise<string> {
        const form = new FormData()
        form.append("file", arquivo, nome)
        const { data } = await api.post("/api/files/upload/image", form, { headers: { "Content-Type": undefined } })
        const url = data?.data?.publicUrl
        if (typeof url !== "string") throw new Error("O envio da imagem não devolveu o endereço")
        return url
    },
}
