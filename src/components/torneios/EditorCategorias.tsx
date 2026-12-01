"use client"

import { Plus, Trash2 } from "lucide-react"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import { cartaIlustrativa } from "@/lib/cartas"
import { MAX_CATEGORIAS, NIVEIS, VALOR_MAXIMO, type CategoriaForm, type NivelCategoria } from "@/lib/categorias-evento"

const CAMPO =
    "h-11 w-full rounded-lg border border-border bg-background px-3 text-base text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-foreground/40 disabled:cursor-not-allowed disabled:opacity-60"

/**
 * Lista de categorias do evento. Cada uma: nome, nível (define a carta do pódio), valor e premiação.
 * travado = já tem inscritos: nome, nível e valor não mudam, só a premiação.
 */
export function EditorCategorias({
    lista,
    onChange,
    travado = false,
    nivelLivre = false,
}: {
    lista: CategoriaForm[]
    onChange: (lista: CategoriaForm[]) => void
    travado?: boolean
    /** Evento antigo com inscritos: pode ganhar o nível, mesmo com o resto travado. */
    nivelLivre?: boolean
}) {
    const nivelTravado = travado && !nivelLivre
    const mudar = (i: number, campo: keyof CategoriaForm, valor: string) => onChange(lista.map((c, k) => (k === i ? { ...c, [campo]: valor } : c)))

    return (
        <div className="flex flex-col gap-3">
            {lista.length > 0 && (
                <ul className="flex flex-col gap-3">
                    {lista.map((c, i) => (
                        <li key={i} className="rounded-xl border border-border bg-surface p-3.5">
                            <div className="flex items-start gap-2">
                                <label className="min-w-0 flex-1">
                                    <span className="sr-only">Nome da categoria {i + 1}</span>
                                    <input
                                        type="text"
                                        value={c.nome}
                                        maxLength={50}
                                        disabled={travado}
                                        onChange={(e) => mudar(i, "nome", e.target.value)}
                                        placeholder="Ex.: Pro, Sub-23, Estreante"
                                        data-plain
                                        className={`${CAMPO} font-semibold`}
                                    />
                                </label>
                                {!travado && (
                                    <button
                                        type="button"
                                        onClick={() => onChange(lista.filter((_, k) => k !== i))}
                                        aria-label={`Tirar a categoria ${c.nome || i + 1}`}
                                        className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                    >
                                        <Trash2 className="size-4" aria-hidden="true" />
                                    </button>
                                )}
                            </div>

                            <div className="mt-3 grid grid-cols-[minmax(0,1fr)_3.6rem] items-end gap-3">
                            <div role="radiogroup" aria-label={`Nível de ${c.nome || "categoria"}`}>
                                <span className="type-caption text-muted-foreground">Nível</span>
                                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                                    {NIVEIS.map((n) => (
                                        <button
                                            key={n.valor}
                                            type="button"
                                            role="radio"
                                            aria-checked={c.nivel === n.valor}
                                            disabled={nivelTravado}
                                            title={n.explica}
                                            onClick={() => mudar(i, "nivel", n.valor)}
                                            className={`type-label h-10 rounded-lg border transition-colors disabled:cursor-not-allowed ${
                                                c.nivel === n.valor ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground hover:border-foreground/40"
                                            } ${nivelTravado && c.nivel !== n.valor ? "opacity-40" : ""}`}
                                        >
                                            {n.rotulo}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <PreviaCarta nivel={c.nivel || null} />
                            </div>

                            <div className="mt-3 grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-2">
                                <label className="flex flex-col gap-1.5">
                                    <span className="type-caption text-muted-foreground">Inscrição</span>
                                    <span className="relative">
                                        <span className="type-label pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true">R$</span>
                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            min={0}
                                            max={VALOR_MAXIMO}
                                            step="0.01"
                                            value={c.valor}
                                            disabled={travado}
                                            onChange={(e) => mudar(i, "valor", e.target.value)}
                                            placeholder="Grátis"
                                            data-plain
                                            className={`${CAMPO} pl-10 tabular-nums`}
                                        />
                                    </span>
                                </label>
                                <label className="flex flex-col gap-1.5">
                                    <span className="type-caption text-muted-foreground">Premiação (opcional)</span>
                                    <input
                                        type="text"
                                        value={c.premiacao}
                                        maxLength={200}
                                        onChange={(e) => mudar(i, "premiacao", e.target.value)}
                                        placeholder="Ex.: R$ 500 + troféu"
                                        data-plain
                                        className={CAMPO}
                                    />
                                </label>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {!travado && lista.length < MAX_CATEGORIAS && (
                <button
                    type="button"
                    onClick={() => onChange([...lista, { nome: "", nivel: lista.length === 0 ? "ELITE" : "AMADOR", valor: lista.at(-1)?.valor ?? "", premiacao: "" }])}
                    className="type-label inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border px-4 text-foreground transition-colors hover:border-foreground/40"
                >
                    <Plus className="size-4" aria-hidden="true" />
                    {lista.length === 0 ? "Separar em categorias" : "Adicionar categoria"}
                </button>
            )}
        </div>
    )
}

/** Miniatura da carta que o nível gera (ilustrativa). */
export function PreviaCarta({ nivel }: { nivel: NivelCategoria | null }) {
    if (!nivel) return <span className="grid aspect-[5/7] w-full place-items-center rounded-md border border-dashed border-border text-[10px] text-muted-foreground">carta</span>
    return (
        <span className="block w-full" title="A carta que os três primeiros desta categoria ganham">
            <CartaPodio carta={cartaIlustrativa({ lugar: 1, oficial: false, nivel, categoria: "", temporada: new Date().getFullYear(), eventoId: `previa-${nivel}` })} vazia recorte />
        </span>
    )
}

/** Evento sem categorias: o organizador escolhe o nível de todo mundo (define a carta do pódio). */
export function EscolherNivel({ valor, onChange, travado = false }: { valor: NivelCategoria | ""; onChange: (n: NivelCategoria) => void; travado?: boolean }) {
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_4.6rem] items-end gap-3">
            <div role="radiogroup" aria-label="Nível do evento">
                <div className="grid grid-cols-3 gap-1.5">
                    {NIVEIS.map((n) => (
                        <button
                            key={n.valor}
                            type="button"
                            role="radio"
                            aria-checked={valor === n.valor}
                            disabled={travado}
                            title={n.explica}
                            onClick={() => onChange(n.valor)}
                            className={`type-label h-11 rounded-lg border transition-colors disabled:cursor-not-allowed ${
                                valor === n.valor ? "border-foreground bg-foreground text-background" : "border-border bg-background text-foreground hover:border-foreground/40"
                            }`}
                        >
                            {n.rotulo}
                        </button>
                    ))}
                </div>
                <p className="type-caption mt-2 text-muted-foreground">{NIVEIS.find((n) => n.valor === valor)?.explica ?? "Escolha o nível de quem vai correr."}</p>
            </div>
            <PreviaCarta nivel={valor || null} />
        </div>
    )
}

export const AVISO_OFICIAL = "A Edição Oficial (Veludo Bordado) não se escolhe: sai sozinha nos eventos da Imperium e das contas autorizadas."
