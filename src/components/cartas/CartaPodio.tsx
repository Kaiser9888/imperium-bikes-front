"use client"

import type { Carta } from "@/lib/cartas"
import { CartaEstilo } from "./CartaEstilos"
import { CartaMar } from "./CartaMar"
import { CartaNoir } from "./CartaNoir"

/**
 * Escolhe o design pela categoria: Edição Oficial (conta Oficial) = Veludo bordado; Elite = Noir;
 * Amador = Grafite; Iniciante = Tinta fluida. Evento antigo, sem nível, usa o do Amador.
 * A partir da Temporada 2027: Onda Dourada, Cromo, Ignição e Maré Cheia, na mesma ordem.
 * A temporada vem da data do evento: as cartas de 2026 continuam com o modelo de 2026.
 */
export function CartaPodio({ carta, recorte, vazia, mostruario, className }: { carta: Carta; recorte?: boolean; vazia?: boolean; mostruario?: boolean; className?: string }) {
    if (carta.temporada >= 2027) {
        const modelo = carta.oficial ? "ouro" : carta.nivel === "ELITE" ? "cromo" : carta.nivel === "INICIANTE" ? "mare" : "ignicao"
        return <CartaMar carta={carta} modelo={modelo} recorte={recorte} vazia={vazia} mostruario={mostruario} className={className} />
    }
    if (carta.oficial) return <CartaEstilo carta={carta} estilo="veludo" recorte={recorte} vazia={vazia} mostruario={mostruario} className={className} />
    if (carta.nivel === "ELITE") return <CartaNoir carta={carta} recorte={recorte} vazia={vazia} mostruario={mostruario} className={className} />
    if (carta.nivel === "INICIANTE") return <CartaEstilo carta={carta} estilo="fluido" recorte={recorte} vazia={vazia} mostruario={mostruario} className={className} />
    return <CartaEstilo carta={carta} estilo="grafite" recorte={recorte} vazia={vazia} mostruario={mostruario} className={className} />
}
