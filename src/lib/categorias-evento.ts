/**
 * Categorias do evento com nível (que define a carta do pódio), valor de inscrição e premiação.
 * Júnior, Master e Feminino são idade e gênero: vão no nome ("Elite Feminino"), não no nível.
 */
export type NivelCategoria = "ELITE" | "AMADOR" | "INICIANTE"

export const NIVEIS: { valor: NivelCategoria; rotulo: string; explica: string }[] = [
    { valor: "ELITE", rotulo: "Elite", explica: "O topo, atletas mais fortes" },
    { valor: "AMADOR", rotulo: "Amador", explica: "O meio, a maioria das pessoas" },
    { valor: "INICIANTE", rotulo: "Iniciante", explica: "Quem está começando" },
]

export const rotuloDoNivel = (n: NivelCategoria | null | undefined) => NIVEIS.find((x) => x.valor === n)?.rotulo ?? null

/** Como vem da API. nivel null = evento antigo, criado antes dos níveis. */
export interface CategoriaEvento {
    nome: string
    nivel: NivelCategoria | null
    valor: number
    premiacao: string | null
}

/** Como fica no formulário (campos de texto). */
export interface CategoriaForm {
    nome: string
    nivel: NivelCategoria | ""
    valor: string
    premiacao: string
}

export const MAX_CATEGORIAS = 12
export const VALOR_MINIMO = 10
export const VALOR_MAXIMO = 500

export function lerCategorias(bruto: unknown): CategoriaEvento[] {
    if (!Array.isArray(bruto)) return []
    return bruto.flatMap((c) => {
        const r = (c ?? {}) as Record<string, unknown>
        if (typeof r.nome !== "string" || !r.nome) return []
        const nivel = r.nivel === "ELITE" || r.nivel === "AMADOR" || r.nivel === "INICIANTE" ? r.nivel : null
        return [{ nome: r.nome, nivel, valor: Number(r.valor ?? 0), premiacao: typeof r.premiacao === "string" && r.premiacao ? r.premiacao : null }]
    })
}

export const paraForm = (lista: CategoriaEvento[]): CategoriaForm[] =>
    lista.map((c) => ({ nome: c.nome, nivel: c.nivel ?? "", valor: c.valor > 0 ? String(c.valor) : "", premiacao: c.premiacao ?? "" }))

export const paraApi = (lista: CategoriaForm[]): CategoriaEvento[] =>
    lista
        .filter((c) => c.nome.trim())
        .map((c) => ({ nome: c.nome.trim().slice(0, 50), nivel: (c.nivel || null) as NivelCategoria | null, valor: Number(c.valor) || 0, premiacao: c.premiacao.trim() || null }))

/** O que falta para salvar; null quando está tudo certo. */
export function problemaNasCategorias(lista: CategoriaForm[]): string | null {
    const nomes = new Set<string>()
    for (const c of lista) {
        const nome = c.nome.trim()
        if (!nome) return "Dê um nome para cada categoria (ou tire a que está vazia)."
        if (nomes.has(nome.toLowerCase())) return `A categoria ${nome} aparece duas vezes.`
        nomes.add(nome.toLowerCase())
        if (!c.nivel) return `Escolha o nível da categoria ${nome}.`
        const v = Number(c.valor) || 0
        if (v > 0 && v < VALOR_MINIMO) return `Na categoria ${nome}, a inscrição paga é de no mínimo R$ 10,00 (ou deixe grátis).`
        if (v > VALOR_MAXIMO) return `Na categoria ${nome}, a inscrição pode ser de até R$ 500,00.`
    }
    return null
}

/** Maior valor entre as categorias: diz se o evento é pago. */
export const maiorValor = (lista: CategoriaForm[]) => lista.reduce((m, c) => Math.max(m, Number(c.valor) || 0), 0)
