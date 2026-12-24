"use client"

import { Share2 } from "lucide-react"
import { toast } from "sonner"

import { cn } from "@/lib/utils"

/** Compartilha a página atual: folha nativa do celular ou, sem ela, copia o link. */
export function ShareButton({
    title,
    url: caminho,
    className,
    variant = "galaxy",
}: {
    title?: string
    /** Link a compartilhar (caminho do site); sem ele, a página atual. */
    url?: string
    className?: string
    /** "line": botão de texto com traço (páginas de torneio). */
    variant?: "galaxy" | "line" | "icon"
}) {
    async function share() {
        const url = caminho ? new URL(caminho, window.location.origin).href : window.location.href
        if (navigator.share) {
            try {
                await navigator.share({ title, url })
            } catch {
                // a pessoa fechou a folha de compartilhamento
            }
            return
        }
        try {
            await navigator.clipboard.writeText(url)
            toast("Link copiado")
        } catch {
            toast.error("Não foi possível copiar o link")
        }
    }

    if (variant === "icon") {
        return (
            <button
                type="button"
                onClick={share}
                aria-label="Compartilhar"
                title="Compartilhar"
                className={cn("inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input bg-surface text-foreground transition-colors hover:bg-surface-muted", className)}
            >
                <Share2 className="size-4" aria-hidden="true" />
            </button>
        )
    }

    if (variant === "line") {
        return (
            <button type="button" onClick={share} className={`line-btn line-btn--sm line-btn--muted ${className ?? ""}`}>
                <Share2 aria-hidden="true" />
                Compartilhar
            </button>
        )
    }

    return (
        <button type="button" onClick={share} className={`galaxy-btn ${className ?? ""}`}>
            <span className="galaxy-btn__stars" aria-hidden="true" />
            <span className="galaxy-btn__content">
                <Share2 aria-hidden="true" />
                Compartilhar
            </span>
        </button>
    )
}
