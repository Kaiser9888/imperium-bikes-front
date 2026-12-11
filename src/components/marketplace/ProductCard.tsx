"use client"

import Link from "next/link"
import { BotaoFavorito, favoritoDoCartao } from "@/components/marketplace/BotaoFavorito"
import { ProductImage } from "@/components/marketplace/ProductImage"
import { Price } from "@/components/ui/price"
import { PRODUCT_CONDITIONS } from "@/types/publish/product"

export type ProductCardProps = {
    id: string
    title: string
    price: number
    /** Preço anterior real vindo da API; nunca inventado. */
    oldPrice?: number | null
    /** Serviço "a partir de" (combinado direto). */
    aPartirDe?: boolean
    category?: string
    image?: string | null
    /** NEW, USED...: vira "Novo", "Usado". */
    condicao?: string | null
    /** Cidade e UF: em bike usada, quem compra quer saber se dá para buscar. */
    local?: string | null
    /** Esconde o coração (ex.: anúncios do próprio vendedor). */
    semFavorito?: boolean
}

export function ProductCard({ id, title, price, oldPrice, aPartirDe, category, image, condicao, local, semFavorito = false }: ProductCardProps) {
    const detalhes = [PRODUCT_CONDITIONS.find((c) => c.value === condicao)?.label, local].filter(Boolean).join(" · ")
    const [city, state] = (local ?? "").split(",").map((parte) => parte.trim())

    return (
        <article className="group relative flex flex-col gap-3">
            <Link href={`/produtos/${id}`} className="flex flex-col gap-3 rounded-xl">
                <div className="aspect-square overflow-hidden rounded-xl bg-surface-muted">
                    <ProductImage
                        src={image}
                        alt={title}
                        className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                </div>
                <div className="flex flex-col gap-1">
                    {category && <p className="type-caption text-muted-foreground">{category}</p>}
                    <h3 className="type-body-small line-clamp-2 font-medium text-foreground group-hover:text-primary">
                        {title}
                    </h3>
                    <Price valor={price} valorAntigo={oldPrice} aPartirDe={aPartirDe} className="mt-0.5" />
                    {detalhes && <p className="type-caption truncate text-muted-foreground">{detalhes}</p>}
                </div>
            </Link>

            {!semFavorito && <BotaoFavorito produto={favoritoDoCartao({ id, title, price, capa: image, city, state })} />}
        </article>
    )
}
