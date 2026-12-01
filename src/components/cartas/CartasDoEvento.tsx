"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { CartaNoir } from "@/components/cartas/CartaNoir"
import { cartasApi, type Carta } from "@/lib/cartas"

/**
 * Cartas do pódio da categoria que está aberta no Ranking. Evento encerrado sem cartas ainda
 * mostra quando elas saem (7 dias depois do fim, com 8+ inscritos pelo site).
 */
export function CartasDoEvento({ tournamentId, categoria, encerrado }: { tournamentId: string; categoria: string | null; encerrado: boolean }) {
    const [cartas, setCartas] = useState<Carta[] | null>(null)

    useEffect(() => {
        let ativo = true
        cartasApi.doEvento(tournamentId).then((c) => ativo && setCartas(c)).catch(() => ativo && setCartas([]))
        return () => {
            ativo = false
        }
    }, [tournamentId])

    if (cartas === null) return null
    const daCategoria = cartas.filter((c) => !categoria || c.categoria === categoria).sort((a, b) => a.lugar - b.lugar)
    if (daCategoria.length === 0) {
        return encerrado && cartas.length === 0 ? (
            <p className="type-caption text-muted-foreground">
                Cartas do pódio saem 7 dias depois do fim, quando o evento tem 8 ou mais inscritos pelo Imperium.
            </p>
        ) : null
    }
    return (
        <section aria-label="Cartas do pódio">
            <h3 className="type-label text-foreground">Cartas do pódio</h3>
            <ul className="mt-3 grid grid-cols-3 gap-3">
                {daCategoria.map((c) => (
                    <li key={c.codigo} className="min-w-0">
                        <CartaNoir carta={c} />
                        <Link href={`/carta/${c.codigo}`} className="type-caption mt-1.5 block truncate text-center text-muted-foreground hover:underline">
                            {c.status === "RESERVADA" ? "Guardada" : c.nome.split(" ")[0]} · ver
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    )
}
