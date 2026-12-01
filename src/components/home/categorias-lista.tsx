import Link from "next/link"
import { ArrowUpRight, ChevronRight } from "lucide-react"

import { categoriasLoja } from "@/lib/categorias-loja"
import { esportesPorGrupo, modalidades } from "@/lib/esportes"

const PILULA =
    "type-label inline-flex h-9 items-center rounded-full border border-border bg-background/60 px-3.5 text-foreground transition-colors hover:border-brand hover:text-brand"

/**
 * Página Categorias (e busca vazia): um lugar só. Bikes vem em destaque com as modalidades
 * dentro do próprio cartão (antes ficavam num bloco solto embaixo, parecendo outra lista);
 * as outras categorias vêm em cartões menores.
 */
export function CategoriasLista() {
    const [bikes, ...outras] = categoriasLoja
    const IconeBikes = bikes.icone

    return (
        <div className="flex flex-col gap-10">
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                {/* Bikes: o cartão principal, com as modalidades dentro */}
                <section
                    aria-labelledby="cat-bikes"
                    className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-2xl border border-border bg-surface p-5 sm:p-6"
                >
                    <IconeBikes
                        aria-hidden="true"
                        strokeWidth={1}
                        className="pointer-events-none absolute -right-6 -top-6 size-44 text-foreground/[0.04] sm:size-56"
                    />
                    <Link href={bikes.href} className="group relative flex items-start gap-4">
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                            <IconeBikes className="size-6" aria-hidden="true" />
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                            <span id="cat-bikes" className="font-brand flex items-center gap-1.5 text-2xl font-semibold tracking-wide text-foreground">
                                {bikes.nome}
                                <ArrowUpRight className="size-5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden="true" />
                            </span>
                            <span className="type-body-small text-muted-foreground">{bikes.descricao}. Ver todas.</span>
                        </span>
                    </Link>

                    <div className="relative flex flex-col gap-3">
                        <p className="type-caption font-semibold uppercase tracking-[0.18em] text-muted-foreground">Por modalidade</p>
                        <ul className="flex flex-wrap gap-2">
                            {modalidades.map(({ slug, label }) => (
                                <li key={slug}>
                                    <Link href={`/buscar?category=bikes&modality=${slug}`} className={PILULA}>
                                        {label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* As outras categorias */}
                <ul className="grid grid-cols-2 gap-3">
                    {outras.map(({ slug, nome, descricao, href, icone: Icone }) => (
                        <li key={slug}>
                            <Link
                                href={href}
                                className="group flex h-full flex-col gap-3 rounded-2xl border border-border bg-surface p-4 transition-colors hover:border-brand/50 hover:bg-surface-secondary"
                            >
                                <span className="grid size-10 place-items-center rounded-xl bg-foreground/5 text-foreground transition-colors group-hover:bg-brand/10 group-hover:text-brand">
                                    <Icone className="size-5" aria-hidden="true" />
                                </span>
                                <span className="flex flex-col gap-0.5">
                                    <span className="type-label flex items-start justify-between gap-1 text-foreground">
                                        {nome}
                                        <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                    </span>
                                    <span className="type-caption text-muted-foreground">{descricao}</span>
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>

            {esportesPorGrupo.map(({ grupo, esportes }) => (
                <section key={grupo} aria-label={grupo} className="flex flex-col gap-3">
                    <h2 className="type-h3 text-foreground">{grupo}</h2>
                    <ul className="flex flex-wrap gap-2">
                        {esportes.map(({ slug, nome }) => (
                            <li key={slug}>
                                <Link href={`/esportes/${slug}`} className={PILULA}>
                                    {nome}
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            ))}
        </div>
    )
}
