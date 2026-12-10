import type { Metadata } from "next"
import { buscarPublico, imagemAbsoluta, previa, resumo } from "@/lib/seo"

type Perfil = {
    fullName?: string | null
    bio?: string | null
    city?: string | null
    state?: string | null
    avatarUrl?: string | null
    capaUrl?: string | null
}

type Props = { params: Promise<{ id: string }>; children: React.ReactNode }

/** Prévia do perfil ao compartilhar o link: nome, cidade, bio e capa (ou foto). */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
    const { id } = await params
    const p = await buscarPublico<Perfil>(`/api/users/${encodeURIComponent(id)}`)
    // Perfil inexistente, excluído ou fora do ar: prévia genérica e fora do Google
    if (!p?.fullName) return { title: "Perfil | Imperium Bikes", robots: { index: false } }

    const local = [p.city, p.state].filter(Boolean).join("/")
    return previa({
        titulo: p.fullName,
        descricao: [local, resumo(p.bio, 140)].filter(Boolean).join(" — ") || "Perfil no Imperium Bikes",
        imagem: imagemAbsoluta(p.capaUrl) ?? imagemAbsoluta(p.avatarUrl),
        caminho: `/perfil/${id}`,
    })
}

export default function PerfilLayout({ children }: Props) {
    return children
}
