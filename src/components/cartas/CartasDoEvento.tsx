"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import type { NivelCategoria } from "@/lib/categorias-evento"
import { AVISO_ILUSTRATIVA, cartaIlustrativa, cartasApi, type Carta } from "@/lib/cartas"

/**
 * Pódio de cartas da categoria aberta no Ranking: sempre três vagas (2º, 1º mais alto, 3º).
 * Antes do resultado as cartas aparecem vazias, no estilo do nível; quando saem, ganham o atleta.
 */
export function CartasDoEvento({
    tournamentId,
    eventoNome,
    eventoData,
    categoria,
    nivel,
    oficial,
    encerrado,
}: {
    tournamentId: string
    eventoNome: string
    eventoData: string
    categoria: string | null
    nivel: NivelCategoria | null
    oficial: boolean
    encerrado: boolean
}) {
    const [cartas, setCartas] = useState<Carta[]>([])

    useEffect(() => {
        let ativo = true
        cartasApi.doEvento(tournamentId).then((c) => ativo && setCartas(c)).catch(() => {})
        return () => {
            ativo = false
        }
    }, [tournamentId])

    const daCategoria = cartas.filter((c) => !categoria || c.categoria === categoria)
    // vaga sem dono: carta ilustrativa no modelo da categoria
    const vaga = (lugar: 1 | 2 | 3) =>
        cartaIlustrativa({
            lugar, oficial, nivel, categoria: categoria ?? "Geral",
            temporada: Number(eventoData.slice(0, 4)) || new Date().getFullYear(),
            eventoId: tournamentId, eventoNome, eventoData,
        })
    const ordem: (1 | 2 | 3)[] = [2, 1, 3]

    return (
        <section aria-label="Cartas do pódio">
            <h3 className="type-label text-foreground">Cartas do pódio</h3>
            <ul className="mt-4 grid grid-cols-3 items-end gap-2 sm:gap-4">
                {ordem.map((lugar) => {
                    // Empate: mais de uma carta no mesmo lugar; mostra a primeira e um link para cada
                    const doLugar = daCategoria.filter((x) => x.lugar === lugar)
                    const c = doLugar[0]
                    return (
                        <li key={lugar} className={lugar === 1 ? "-translate-y-4 sm:-translate-y-6" : undefined}>
                            <CartaPodio carta={c ?? vaga(lugar)} vazia={!c} recorte={!c} />
                            {c ? (
                                doLugar.map((x) => (
                                    <Link key={x.codigo} href={`/carta/${x.codigo}`} className="type-caption mt-1.5 block truncate text-center text-muted-foreground hover:underline">
                                        {x.status === "RESERVADA" ? "Guardada" : x.nome.split(" ")[0]} · ver
                                    </Link>
                                ))
                            ) : (
                                <span className="type-caption mt-1.5 block text-center text-muted-foreground">{lugar}º lugar</span>
                            )}
                        </li>
                    )
                })}
            </ul>
            {daCategoria.length < 3 && (
                <p className="type-caption mt-3 text-muted-foreground">
                    {AVISO_ILUSTRATIVA}
                    {encerrado && daCategoria.length === 0 && " As cartas saem 7 dias depois do fim, para categorias com 8 ou mais inscritos pelo Imperium."}
                </p>
            )}
        </section>
    )
}
