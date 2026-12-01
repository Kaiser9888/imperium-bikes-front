"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import { cartasApi, numeroDaCarta, type Carta } from "@/lib/cartas"

/** Cartas do pódio do atleta. Só aparece quando ele tem alguma (não ocupa espaço à toa). */
export function CartasDoPerfil({ userId }: { userId: string }) {
    const [cartas, setCartas] = useState<Carta[]>([])

    useEffect(() => {
        let ativo = true
        cartasApi.doUsuario(userId).then((c) => ativo && setCartas(c)).catch(() => {})
        return () => {
            ativo = false
        }
    }, [userId])

    if (cartas.length === 0) return null
    return (
        <section aria-labelledby="cartas-titulo" className="mt-10">
            <h2 id="cartas-titulo" className="type-h3 text-foreground">
                Cartas do pódio <span className="type-body-small text-muted-foreground tabular-nums">{cartas.length}</span>
            </h2>
            <ul className="-mx-4 mt-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
                {cartas.map((c) => (
                    <li key={c.codigo} className="w-40 shrink-0 sm:w-44">
                        <CartaPodio carta={c} />
                        <Link href={`/carta/${c.codigo}`} className="type-caption mt-2 block text-center text-muted-foreground underline-offset-2 hover:underline">
                            Nº {numeroDaCarta(c.numero)} · {c.evento.nome}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    )
}
