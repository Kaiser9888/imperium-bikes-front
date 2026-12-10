"use client";

import { useEffect, useState } from "react";
import { Check, Link2, Share2 } from "lucide-react";
import { toast } from "sonner";

/**
 * Copia o link do vídeo. Sem `path`, usa a página atual. Com `compartilhar`, no celular abre o
 * compartilhar do aparelho (WhatsApp, Instagram...); no computador continua copiando.
 */
export function CopyLinkButton({ path, className = "", compartilhar = false }: { path?: string; className?: string; compartilhar?: boolean }) {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);

    async function copy() {
        const url = path ? `${window.location.origin}${path}` : window.location.href;
        const celular = window.matchMedia("(pointer: coarse)").matches;
        if (compartilhar && celular && typeof navigator.share === "function") {
            try {
                await navigator.share({ url, title: document.title });
            } catch {
                // fechou a janela de compartilhar: nada a fazer
            }
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
        } catch {
            toast.error("Não foi possível copiar o link");
        }
    }

    return (
        <button
            type="button"
            onClick={copy}
            data-copied={copied}
            aria-label={copied ? "Link copiado" : compartilhar ? "Compartilhar" : "Copiar link"}
            className={`copy-link-btn ${className}`}
        >
            <span aria-hidden="true">
                {compartilhar ? <Share2 /> : <Link2 />}
                {compartilhar ? "Compartilhar" : "Copiar link"}
            </span>
            <span aria-hidden="true">
                <Check />
                Copiado!
            </span>
        </button>
    );
}
