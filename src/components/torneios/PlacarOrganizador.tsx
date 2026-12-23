"use client"

import { useState } from "react"
import { Hash, Search, Trash2, UserPlus, X } from "lucide-react"

import { formatarPontos, formatarTempo, lerPontos, lerTempo, type ModoPontuacao } from "@/lib/placar"
import { cn } from "@/lib/utils"
import { mensagemDaApi, tournamentService } from "@/services/tournamentService"

/** Inscrito confirmado, como vem da lista do organizador. */
export type Competidor = {
    id: string
    userName: string
    userAvatarUrl: string | null
    bibNumber: number | null
    rankPosition: number | null
    finalTimeMs: number | null
    points: number | null
    categoria: string
    /** Inscrito na hora, fora do site (só o nome). */
    presencial: boolean
}

/** Lista do servidor (/participants) → quem entra no placar: só os confirmados. */
export function competidoresDe(lista: Record<string, unknown>[]): Competidor[] {
    return lista
        .filter((p) => p.paymentStatus === "PAID")
        .map((p) => ({
            id: String(p.id),
            userName: String(p.userName ?? "Participante"),
            userAvatarUrl: typeof p.userAvatarUrl === "string" && p.userAvatarUrl ? p.userAvatarUrl : null,
            bibNumber: typeof p.bibNumber === "number" ? p.bibNumber : null,
            rankPosition: typeof p.rankPosition === "number" ? p.rankPosition : null,
            finalTimeMs: typeof p.finalTimeMs === "number" ? p.finalTimeMs : null,
            points: p.points === null || p.points === undefined ? null : Number(p.points),
            categoria: String(p.category ?? "Geral"),
            presencial: p.presencial === true,
        }))
}

/**
 * Inscrição na hora, fora do site: nome, categoria e (se já tiver) o número de peito.
 * A pessoa entra no placar e no pódio como qualquer inscrito.
 */
function NovoPresencial({ torneioId, categorias, aoAdicionar }: { torneioId: string; categorias: string[]; aoAdicionar: () => Promise<void> }) {
    const [aberto, setAberto] = useState(false)
    const [nome, setNome] = useState("")
    const [categoria, setCategoria] = useState("")
    const [numero, setNumero] = useState("")
    const [ocupado, setOcupado] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const [aviso, setAviso] = useState<string | null>(null)

    async function salvar(e: React.FormEvent) {
        e.preventDefault()
        if (nome.trim().length < 2) return setErro("Digite o nome da pessoa.")
        if (categorias.length > 0 && !categoria) return setErro("Escolha a categoria.")
        setOcupado(true)
        setErro(null)
        try {
            await tournamentService.adicionarPresencial(torneioId, { nome: nome.trim(), categoria: categoria || "Geral", numero: numero ? Number(numero) : null })
            await aoAdicionar()
            setAviso(`${nome.trim()} entrou na lista.`)
            // Categoria fica: quem chega junto costuma ser da mesma
            setNome("")
            setNumero("")
        } catch (cause) {
            setErro(mensagemDaApi(cause, "Não foi possível adicionar."))
        } finally {
            setOcupado(false)
        }
    }

    if (!aberto) {
        return (
            <div className="mt-4">
                <button type="button" onClick={() => setAberto(true)} className="line-btn line-btn--sm">
                    <UserPlus aria-hidden="true" />
                    Adicionar inscrito na hora
                </button>
                {aviso && (
                    <p role="status" className="type-caption mt-2 text-muted-foreground">
                        {aviso}
                    </p>
                )}
            </div>
        )
    }

    return (
        <form onSubmit={salvar} className="mt-4 rounded-lg border border-border p-3">
            <p className="type-label">Inscrito na hora</p>
            <p className="type-caption mt-0.5 text-muted-foreground">Para quem se inscreveu no local, fora do site. Aparece no ranking e no pódio só com o nome.</p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="flex min-w-48 flex-1 flex-col gap-1">
                    <span className="type-caption text-muted-foreground">Nome</span>
                    <input
                        value={nome}
                        onChange={(e) => setNome(e.target.value.slice(0, 100))}
                        autoFocus
                        autoComplete="off"
                        placeholder="Nome e sobrenome"
                        className="h-10 rounded-lg bg-surface px-3 text-base"
                    />
                </label>
                {categorias.length > 0 && (
                    <label className="flex flex-col gap-1">
                        <span className="type-caption text-muted-foreground">Categoria</span>
                        <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="h-10 rounded-lg bg-surface px-2 text-base md:text-sm">
                            <option value="">Escolha…</option>
                            {categorias.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label className="flex flex-col gap-1">
                    <span className="type-caption text-muted-foreground">Nº (opcional)</span>
                    <input
                        inputMode="numeric"
                        value={numero}
                        onChange={(e) => setNumero(e.target.value.replace(/\D/g, "").slice(0, 5))}
                        className="h-10 w-24 rounded-lg bg-surface px-2 text-base tabular-nums"
                    />
                </label>
            </div>
            <div className="mt-3 flex items-center gap-4">
                <button type="submit" disabled={ocupado} className="line-btn line-btn--sm">
                    {ocupado ? "Adicionando…" : "Adicionar"}
                </button>
                <button type="button" onClick={() => setAberto(false)} className="type-caption font-semibold text-muted-foreground underline underline-offset-2">
                    Fechar
                </button>
            </div>
            {erro && (
                <p role="alert" className="type-caption mt-2 text-destructive">
                    {erro}
                </p>
            )}
            {aviso && !erro && (
                <p role="status" className="type-caption mt-2 text-success">
                    {aviso}
                </p>
            )}
        </form>
    )
}

/** Colocação digitada (evento por colocação manual). Dar colocação já confirma a presença. */
function CampoColocacao({ competidor, aoMudar }: { competidor: Competidor; aoMudar: () => Promise<void> }) {
    const [valor, setValor] = useState(competidor.rankPosition ? String(competidor.rankPosition) : "")
    const [ocupado, setOcupado] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const numero = Number(valor)
    const mudou = Number.isInteger(numero) && numero > 0 && numero !== competidor.rankPosition

    async function salvar(e: React.FormEvent) {
        e.preventDefault()
        if (!mudou) return
        setOcupado(true)
        setErro(null)
        try {
            await tournamentService.lancarColocacao(competidor.id, numero)
            await aoMudar()
        } catch (cause) {
            setErro(mensagemDaApi(cause, "Não foi possível salvar."))
        } finally {
            setOcupado(false)
        }
    }

    return (
        <form onSubmit={salvar} className="flex flex-wrap items-center gap-1.5">
            <label htmlFor={`pos-${competidor.id}`} className="sr-only">
                Colocação de {competidor.userName}
            </label>
            <input
                id={`pos-${competidor.id}`}
                inputMode="numeric"
                value={valor}
                onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="Pos."
                className="h-11 w-16 rounded-lg bg-surface px-2 text-center text-base tabular-nums"
            />
            <button type="submit" disabled={!mudou || ocupado} className="line-btn line-btn--sm min-h-11">
                {ocupado ? "…" : competidor.rankPosition && !mudou ? "Salvo" : "Salvar"}
            </button>
            {erro && (
                <span role="alert" className="type-caption basis-full text-destructive">
                    {erro}
                </span>
            )}
        </form>
    )
}

/** Tira quem foi adicionado na hora por engano (nome errado, duplicado). */
function RemoverPresencial({ competidor, aoMudar }: { competidor: Competidor; aoMudar: () => Promise<void> }) {
    const [ocupado, setOcupado] = useState(false)
    async function remover() {
        if (!window.confirm(`Tirar ${competidor.userName} do evento?`)) return
        setOcupado(true)
        try {
            await tournamentService.removerPresencial(competidor.id)
            await aoMudar()
        } catch (cause) {
            window.alert(mensagemDaApi(cause, "Não foi possível tirar."))
            setOcupado(false)
        }
    }
    return (
        <button
            type="button"
            onClick={remover}
            disabled={ocupado}
            aria-label={`Tirar ${competidor.userName} do evento`}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-destructive"
        >
            <Trash2 className="size-4" aria-hidden="true" />
        </button>
    )
}

const marcaAtual = (c: Competidor, modo: ModoPontuacao) =>
    modo === "tempo" ? (c.finalTimeMs !== null ? formatarTempo(c.finalTimeMs) : "") : c.points !== null ? formatarPontos(c.points) : ""

/** Campo da marca de um atleta: Enter salva, e a classificação de todos é refeita no servidor. */
function CampoMarca({ competidor, modo, aoMudar }: { competidor: Competidor; modo: ModoPontuacao; aoMudar: () => Promise<void> }) {
    const salva = marcaAtual(competidor, modo)
    const [valor, setValor] = useState(salva)
    const [ocupado, setOcupado] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const lido = modo === "tempo" ? lerTempo(valor) : lerPontos(valor)
    const mudou = valor.trim() !== salva

    async function executar(acao: () => Promise<void>) {
        setOcupado(true)
        setErro(null)
        try {
            await acao()
            await aoMudar()
        } catch (cause) {
            setErro(mensagemDaApi(cause, "Não foi possível salvar."))
        } finally {
            setOcupado(false)
        }
    }

    function salvar(event: React.FormEvent) {
        event.preventDefault()
        if (!mudou || lido === null) return
        void executar(async () => {
            await tournamentService.lancarMarca(competidor.id, modo === "tempo" ? { tempoMs: lido } : { pontos: lido })
            // Mostra como ficou guardado (ex.: "2:15.4" vira "02:15.4")
            setValor(modo === "tempo" ? formatarTempo(lido) : formatarPontos(lido))
        })
    }

    function apagar() {
        void executar(async () => {
            await tournamentService.apagarMarca(competidor.id)
            setValor("")
        })
    }

    return (
        <form onSubmit={salvar} className="flex w-full flex-col items-end gap-1 sm:w-auto">
            <div className="flex w-full items-center gap-1.5">
                <label htmlFor={`marca-${competidor.id}`} className="sr-only">
                    {modo === "tempo" ? "Tempo" : "Pontos"} de {competidor.userName}
                </label>
                <input
                    id={`marca-${competidor.id}`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    placeholder={modo === "tempo" ? "0:00.0" : "0,0"}
                    aria-invalid={mudou && valor.trim() !== "" && lido === null}
                    className="h-11 min-w-0 flex-1 rounded-lg bg-surface px-2 text-center text-base tabular-nums aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-destructive sm:w-28 sm:flex-none"
                />
                <button type="submit" disabled={!mudou || lido === null || ocupado} className="line-btn line-btn--sm min-h-11">
                    {ocupado ? "…" : salva && !mudou ? "Salvo" : "Salvar"}
                </button>
                {salva && (
                    <button
                        type="button"
                        onClick={apagar}
                        disabled={ocupado}
                        aria-label={`Apagar a marca de ${competidor.userName}`}
                        className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-destructive"
                    >
                        <X className="size-4" aria-hidden="true" />
                    </button>
                )}
            </div>
            {mudou && valor.trim() !== "" && lido === null && (
                <span className="type-caption text-destructive">{modo === "tempo" ? "Use min:seg, ex.: 2:15.4" : "Use um número, ex.: 8,75"}</span>
            )}
            {erro && (
                <span role="alert" className="type-caption text-destructive">
                    {erro}
                </span>
            )}
        </form>
    )
}

/** Número de peito: toque para trocar. Vazio tira o número. Número de outra pessoa é recusado pelo servidor. */
function CampoNumero({ competidor, editavel, aoMudar }: { competidor: Competidor; editavel: boolean; aoMudar: () => Promise<void> }) {
    const [editando, setEditando] = useState(false)
    const [valor, setValor] = useState("")
    const [ocupado, setOcupado] = useState(false)
    const [erro, setErro] = useState<string | null>(null)

    const selo = (
        <span className="grid h-8 min-w-10 place-items-center rounded border border-foreground px-1.5 text-sm font-bold tabular-nums">
            {competidor.bibNumber ?? "?"}
        </span>
    )
    if (!editavel) return <span className="shrink-0">{selo}</span>
    if (!editando) {
        return (
            <button
                type="button"
                onClick={() => {
                    setValor(competidor.bibNumber ? String(competidor.bibNumber) : "")
                    setErro(null)
                    setEditando(true)
                }}
                aria-label={`Trocar o número de ${competidor.userName}`}
                className="shrink-0 rounded hover:opacity-80"
            >
                {selo}
            </button>
        )
    }

    async function salvar(e: React.FormEvent) {
        e.preventDefault()
        const numero = valor.trim() ? Number(valor) : null
        if (numero !== null && (!Number.isInteger(numero) || numero < 1)) {
            setErro("Use um número inteiro, a partir de 1.")
            return
        }
        if (numero === competidor.bibNumber) {
            setEditando(false)
            return
        }
        setOcupado(true)
        setErro(null)
        try {
            await tournamentService.trocarNumero(competidor.id, numero)
            await aoMudar()
            setEditando(false)
        } catch (cause) {
            setErro(mensagemDaApi(cause, "Não foi possível trocar o número."))
        } finally {
            setOcupado(false)
        }
    }

    return (
        <form onSubmit={salvar} className="order-last flex basis-full flex-wrap items-center gap-2 pl-11">
            <label htmlFor={`numero-${competidor.id}`} className="type-caption text-muted-foreground">
                Nº de peito de {competidor.userName}
            </label>
            <input
                id={`numero-${competidor.id}`}
                inputMode="numeric"
                autoFocus
                value={valor}
                onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 5))}
                placeholder="Vazio tira"
                className="h-9 w-24 rounded-lg bg-surface px-2 text-base tabular-nums"
            />
            <button type="submit" disabled={ocupado} className="line-btn line-btn--sm">
                {ocupado ? "Salvando…" : "Salvar"}
            </button>
            <button type="button" onClick={() => setEditando(false)} disabled={ocupado} className="type-caption font-semibold text-muted-foreground underline underline-offset-2">
                Cancelar
            </button>
            {erro && (
                <span role="alert" className="type-caption basis-full text-destructive">
                    {erro}
                </span>
            )}
        </form>
    )
}

/**
 * Placar do organizador: acha o atleta pelo número de peito ou pelo nome e lança o tempo ou a nota.
 * A página pública do evento acompanha sozinha.
 */
export function PlacarOrganizador({
    torneioId,
    modo,
    aberto,
    numeracaoAberta,
    competidores,
    categorias,
    recarregar,
    podeNumerarTodos = true,
    comColocacao = false,
}: {
    /** Colocação manual dentro do placar (a tela do ajudante; o organizador digita na lista de participantes). */
    comColocacao?: boolean
    /** Numerar todos de uma vez é do organizador; o ajudante só troca um por um. */
    podeNumerarTodos?: boolean
    torneioId: string
    /** Colocação manual não tem placar: a lista serve só para os números de peito. */
    modo: ModoPontuacao
    /** Evento já começou: dá para lançar marcas. Antes disso, só numerar. */
    aberto: boolean
    /** Até o fim do evento os números de peito podem ser dados e trocados. */
    numeracaoAberta: boolean
    competidores: Competidor[]
    /** Categorias do evento: cada uma tem a sua classificação. */
    categorias: string[]
    recarregar: () => Promise<void>
}) {
    const [busca, setBusca] = useState("")
    const [categoria, setCategoria] = useState<string | null>(null)
    const [numerando, setNumerando] = useState(false)
    const [aviso, setAviso] = useState<string | null>(null)
    const semNumero = competidores.filter((c) => c.bibNumber === null).length

    const termo = busca.trim().toLowerCase()
    const filtrados = competidores
        .filter((c) => !categoria || c.categoria === categoria)
        .filter((c) => !termo || String(c.bibNumber ?? "") === termo || c.userName.toLowerCase().includes(termo))
        .sort((a, b) => (a.rankPosition ?? Infinity) - (b.rankPosition ?? Infinity) || (a.bibNumber ?? Infinity) - (b.bibNumber ?? Infinity))

    // Começar de outro número: reserva os primeiros para quem se inscreveu na hora, fora do site
    const [aPartirDe, setAPartirDe] = useState("")
    const placar = modo !== "posicao"

    async function numerar() {
        setNumerando(true)
        setAviso(null)
        try {
            const n = await tournamentService.numerarInscritos(torneioId, aPartirDe ? Number(aPartirDe) : undefined)
            await recarregar()
            setAviso(n === 1 ? "1 pessoa recebeu número." : `${n} pessoas receberam número.`)
        } catch (cause) {
            setAviso(mensagemDaApi(cause, "Não foi possível numerar."))
        } finally {
            setNumerando(false)
        }
    }

    return (
        <section aria-labelledby="placar-titulo" className="mt-12">
            <h2 id="placar-titulo" className="type-h2">{placar ? "Placar ao vivo" : "Números de peito"}</h2>
            <p className="type-body-small mt-1 text-muted-foreground">
                {!placar
                    ? "Dê os números para entregar na largada. Toque no número de alguém para trocar."
                    : aberto
                    ? modo === "tempo"
                        ? "Digite o tempo de cada um (2:15.4 ou 1:02:15) e toque em Salvar. A classificação da página do evento muda na hora."
                        : "Digite a nota de cada um (ex.: 8,75) e toque em Salvar. Maior nota fica na frente."
                    : "O placar abre no dia, quando o organizador toca em Começar evento, em Gerenciar. Antes disso, dê os números de peito. Toque no número de alguém para trocar."}
            </p>

            {numeracaoAberta && <NovoPresencial torneioId={torneioId} categorias={categorias} aoAdicionar={recarregar} />}

            {podeNumerarTodos && numeracaoAberta && semNumero > 0 && (
                <div className="mt-4 rounded-lg border border-border p-3">
                    <div className="flex flex-wrap items-end gap-2">
                        <label className="flex flex-col gap-1">
                            <span className="type-caption text-muted-foreground">Começar do nº (opcional)</span>
                            <input
                                inputMode="numeric"
                                value={aPartirDe}
                                onChange={(e) => setAPartirDe(e.target.value.replace(/\D/g, "").slice(0, 5))}
                                placeholder="Ex.: 101"
                                className="h-9 w-28 rounded-lg bg-surface px-2 text-base tabular-nums"
                            />
                        </label>
                        <button type="button" onClick={numerar} disabled={numerando} className="line-btn line-btn--sm">
                            <Hash aria-hidden="true" />
                            {numerando ? "Numerando…" : `Dar números (${semNumero} sem número)`}
                        </button>
                    </div>
                    <p className="type-caption mt-2 text-muted-foreground">
                        Vai ter inscrição na hora, fora do site? Comece do 101, por exemplo, e use do 1 ao 100 para essas pessoas. Número já usado
                        é pulado: nunca repete.
                    </p>
                </div>
            )}
            {aviso && (
                <p role="status" className="type-caption mt-2 text-muted-foreground">
                    {aviso}
                </p>
            )}

            {competidores.length === 0 ? (
                <p className="type-body-small mt-4 text-muted-foreground">Ninguém confirmou a inscrição ainda.</p>
            ) : (
                <>
                    <label className="relative mt-5 block">
                        <span className="sr-only">Buscar atleta</span>
                        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <input
                            type="search"
                            inputMode="search"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Nº de peito ou nome"
                            className="h-12 w-full rounded-lg bg-surface pl-9 pr-3 text-base"
                        />
                    </label>

                    {categorias.length > 0 && (
                        <div role="group" aria-label="Categoria" className="mt-3 flex flex-wrap gap-2">
                            {[null, ...categorias].map((c) => (
                                <button
                                    key={c ?? "todas"}
                                    type="button"
                                    aria-pressed={categoria === c}
                                    onClick={() => setCategoria(c)}
                                    className={cn(
                                        "type-caption rounded-full border px-3 py-1 font-semibold",
                                        categoria === c ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground",
                                    )}
                                >
                                    {c ?? "Todas"}
                                </button>
                            ))}
                        </div>
                    )}

                    <ol className="mt-3 border-t border-foreground">
                        {filtrados.map((c) => (
                            <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2.5 border-b border-border py-3">
                                <span className={cn("type-label w-8 shrink-0 text-right font-bold tabular-nums", c.rankPosition ? "text-foreground" : "text-muted-foreground")}>
                                    {c.rankPosition ? `${c.rankPosition}º` : "–"}
                                </span>
                                <CampoNumero key={`${c.id}-${c.bibNumber}`} competidor={c} editavel={numeracaoAberta} aoMudar={recarregar} />
                                {c.userAvatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- foto do perfil, domínio do Clerk
                                    <img src={c.userAvatarUrl} alt="" className="size-9 shrink-0 rounded-full bg-surface-muted object-cover" />
                                ) : (
                                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-muted font-semibold text-muted-foreground">
                                        {c.userName.slice(0, 1).toUpperCase()}
                                    </span>
                                )}
                                <span className="min-w-0 flex-1">
                                    <span className="type-body-small block truncate font-medium text-foreground">{c.userName}</span>
                                    {(categorias.length > 0 || c.presencial) && (
                                        <span className="type-caption block truncate text-muted-foreground">
                                            {[categorias.length > 0 ? c.categoria : null, c.presencial ? "inscrito na hora" : null].filter(Boolean).join(" · ")}
                                        </span>
                                    )}
                                </span>
                                {c.presencial && numeracaoAberta && <RemoverPresencial competidor={c} aoMudar={recarregar} />}
                                {aberto && !placar && comColocacao && (
                                    <div className="basis-full pl-11 sm:ml-auto sm:basis-auto sm:pl-0">
                                        <CampoColocacao key={`${c.id}-${c.rankPosition}`} competidor={c} aoMudar={recarregar} />
                                    </div>
                                )}
                                {aberto && placar && (
                                    // No celular o campo vai sempre para a linha de baixo: o nome não fica cortado
                                    <div className="basis-full pl-11 sm:ml-auto sm:basis-auto sm:pl-0">
                                        {/* key com a marca: quando outra mudança refaz a lista, o campo volta ao valor salvo */}
                                        <CampoMarca key={`${c.id}-${c.finalTimeMs}-${c.points}`} competidor={c} modo={modo} aoMudar={recarregar} />
                                    </div>
                                )}
                            </li>
                        ))}
                        {filtrados.length === 0 && <li className="type-body-small py-4 text-muted-foreground">Ninguém com esse número ou nome.</li>}
                    </ol>
                </>
            )}
        </section>
    )
}
