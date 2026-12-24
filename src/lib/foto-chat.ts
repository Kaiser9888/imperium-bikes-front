import api from "@/lib/api"
import { API_BASE_URL } from "@/lib/api-config"
import { diminuirArquivo } from "@/lib/imagem"

const CAMINHO = /\/api\/files\/images\/users\/[\w-]+\/[\w-]+\.\w+$/

/** Fica no nosso armazenamento: o link do Stream vence, e a foto pode ser prova numa disputa. */
export async function enviarFotoDoChat(arquivo: File): Promise<string> {
    const form = new FormData()
    form.append("file", await diminuirArquivo(arquivo))
    // Content-Type indefinido: o navegador define o multipart com o boundary correto
    const { data } = await api.post("/api/files/upload/image", form, { headers: { "Content-Type": undefined } })
    const endereco = fotoDoChat(data?.data?.publicUrl)
    if (!endereco) throw new Error("upload sem URL")
    return endereco
}

/** Só foto do nosso servidor: imagem de outro site entregaria o IP de quem abre a conversa. */
export function fotoDoChat(url: unknown): string | null {
    const caminho = typeof url === "string" ? url.match(CAMINHO)?.[0] : undefined
    return caminho ? API_BASE_URL + caminho : null
}
