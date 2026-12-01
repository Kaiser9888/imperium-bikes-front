"use client"

import { Plus, Trash2 } from "lucide-react"

import { MAX_CATEGORIAS, NIVEIS, VALOR_MAXIMO, type CategoriaForm } from "@/lib/categorias-evento"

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
                                        placeholder="Ex.: Elite Feminino"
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

                            <div className="mt-3" role="radiogroup" aria-label={`Nível de ${c.nome || "categoria"}`}>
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
