"use client"

import { Heart } from "lucide-react"

import { toggleFavorite, type FavoriteProduct } from "@/lib/favorites"
import { useFavoritos } from "@/lib/use-favoritos"
import { cn } from "@/lib/utils"

/** Coração por cima da foto de um cartão de anúncio. Fica fora do link do cartão. */
export function BotaoFavorito({ produto, className }: { produto: FavoriteProduct; className?: string }) {
    const favorite = useFavoritos().some((item) => item.id === produto.id)
    return (
        <button
            type="button"
            onClick={() => toggleFavorite(produto)}
            aria-label={favorite ? `Remover ${produto.title} dos favoritos` : `Adicionar ${produto.title} aos favoritos`}
            aria-pressed={favorite}
            className={cn(
                "absolute right-2 top-2 flex size-10 cursor-pointer items-center justify-center rounded-full bg-surface/90 text-foreground shadow-sm backdrop-blur transition-transform hover:scale-105 active:scale-95",
                className,
            )}
        >
            <Heart className={cn("size-[18px]", favorite && "fill-accent text-accent")} aria-hidden="true" />
        </button>
    )
}

/** Monta o favorito a partir do que um cartão tem (capa, cidade, UF). */
export function favoritoDoCartao(p: { id: string; title: string; price: number; capa?: string | null; city?: string | null; state?: string | null }): FavoriteProduct {
    return {
        id: p.id,
        title: p.title,
        price: Number(p.price),
        images: p.capa ? [{ id: "capa", url: p.capa, isMain: true, displayOrder: 0 }] : [],
        city: p.city || undefined,
        state: p.state || undefined,
        status: "ACTIVE",
    }
}
