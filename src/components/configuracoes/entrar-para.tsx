import Link from "next/link"

import { Button } from "@/components/ui/button"

/** Quem não está logado: o texto e um botão Entrar que volta para esta tela. */
export function EntrarPara({ texto, volta }: { texto: string; volta: string }) {
    return (
        <div className="mt-8 flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4">
            <p className="type-label text-foreground">{texto}</p>
            <Button asChild>
                <Link href={`/sign-in?redirect_url=${encodeURIComponent(volta)}`}>Entrar</Link>
            </Button>
        </div>
    )
}
