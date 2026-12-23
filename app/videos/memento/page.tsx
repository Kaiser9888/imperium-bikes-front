import type { Metadata } from "next";

import { buscarPublico, imagemAbsoluta, previa, resumo } from "@/lib/seo";
import MementoFeed from "./MementoFeed";

type Memento = { title?: string | null; description?: string | null; userName?: string | null; thumbnailUrl?: string | null; visibility?: string };

/** Prévia do Memento compartilhado (?video=ID) no WhatsApp: miniatura, legenda e autor. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ video?: string | string[] }> }): Promise<Metadata> {
    const { video } = await searchParams;
    const v = typeof video === "string" ? await buscarPublico<Memento>(`/api/videos/${encodeURIComponent(video)}`) : null;
    if (!v) return { title: "Memento | Imperium Bikes" };
    return {
        ...previa({
            titulo: v.title || "Memento",
            descricao: [v.userName && `Por ${v.userName}`, resumo(v.description, 130)].filter(Boolean).join(" — ") || undefined,
            imagem: imagemAbsoluta(v.thumbnailUrl),
            caminho: `/videos/memento?video=${video}`,
            tipo: "video.other",
        }),
        robots: v.visibility && v.visibility !== "PUBLIC" ? { index: false } : undefined,
    };
}

export default function MementoPage() {
    return <MementoFeed />;
}
