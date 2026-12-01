"use client"

import Link from "next/link"
import { useEffect, useState } from "react"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import type { NivelCategoria } from "@/lib/categorias-evento"
import { cartasApi, type Carta } from "@/lib/cartas"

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
    // vaga vazia: uma carta "molde" no estilo da categoria, sem atleta
    const vaga = (lugar: 1 | 2 | 3): Carta => ({
        id: `vaga-${lugar}`, codigo: "", temporada: Number(eventoData.slice(0, 4)) || new Date().getFullYear(), numero: 0, lugar,
        categoria: categoria ?? "Geral", nivel, oficial, nome: "", fotoUrl: null, assinaturaUrl: null, resultado: null, status: "RESERVADA",
        reservadaAte: null, emitidaEm: null, donoId: null,
        evento: { id: tournamentId, nome: eventoNome, data: eventoData, local: null, distanciaM: null, subidaM: null },
        souDono: false, podeTrocarNome: false, podeTrocarFoto: false, souOrganizador: false, pedidoNome: null, pedidoMeu: false,
    })
    const ordem: (1 | 2 | 3)[] = [2, 1, 3]

    return (
        <section aria-label="Cartas do pódio">
            <h3 className="type-label text-foreground">Cartas do pódio</h3>
            <ul className="mt-4 grid grid-cols-3 items-end gap-2 sm:gap-4">
                {ordem.map((lugar) => {
                    const c = daCategoria.find((x) => x.lugar === lugar)
                    return (
                        <li key={lugar} className={lugar === 1 ? "-translate-y-4 sm:-translate-y-6" : undefined}>
                            <CartaPodio carta={c ?? vaga(lugar)} vazia={!c} />
                            {c ? (
                                <Link href={`/carta/${c.codigo}`} className="type-caption mt-1.5 block truncate text-center text-muted-foreground hover:underline">
                                    {c.status === "RESERVADA" ? "Guardada" : c.nome.split(" ")[0]} · ver
                                </Link>
                            ) : (
                                <span className="type-caption mt-1.5 block text-center text-muted-foreground">{lugar}º lugar</span>
                            )}
                        </li>
                    )
                })}
            </ul>
            {encerrado && daCategoria.length === 0 && (
                <p className="type-caption mt-3 text-muted-foreground">
                    As cartas saem 7 dias depois do fim, quando o evento tem 8 ou mais inscritos pelo Imperium.
                </p>
            )}
        </section>
    )
}
