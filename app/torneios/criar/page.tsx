// app/torneios/criar/page.tsx
"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { ArrowRight, Check, ImagePlus, Loader2, Plus, X } from "lucide-react"

import { BottomNav } from "@/components/layout/bottom-nav"
import { TopoFocado } from "@/components/layout/topo-focado"
import { Button } from "@/components/ui/button"
import { formatarPreco, partesDaData } from "@/lib/format"
import { compactarImagem } from "@/lib/imagem"
import { MODOS, type ModoPontuacao } from "@/lib/placar"
import { mensagemDaApi, tournamentService } from "@/services/tournamentService"
import { liquidoInscricaoCentavos, TAXA_PLATAFORMA_EVENTO_PERCENTUAL } from "@/lib/taxas"
import { useRecebimentos } from "@/hooks/useRecebimentos"
import { AtivarRecebimentos } from "@/components/carteira/AtivarRecebimentos"
import { NOMES_UF } from "@/components/torneios/mapa-brasil-dados"
import { AVISO_OFICIAL, EditorCategorias, EscolherNivel } from "@/components/torneios/EditorCategorias"
import { maiorValor, paraApi, problemaNasCategorias, type CategoriaForm, type NivelCategoria } from "@/lib/categorias-evento"

/** O que já foi preenchido: o "voltar" do celular ou atualizar a página não apaga tudo. */
const RASCUNHO = "imperium_evento_rascunho"

const PASSOS = ["O evento", "Local e vagas", "Inscrição"] as const

const rotulo = "type-label text-foreground"
const ajuda = "type-caption mt-1.5 text-muted-foreground"
// Campos leves (sem a sombra grossa do resto do site): borda fina, foco na cor da marca
const campo =
    "mt-2 h-12 w-full rounded-xl border border-border bg-surface px-4 text-base text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/60 hover:border-foreground/40 focus:border-accent focus:ring-4 focus:ring-accent/15 md:text-sm"
const area = "h-auto resize-none py-3"
const campoSemMargem = campo.replace("mt-2 ", "")

export default function CriarTorneioPage() {
    const { isLoaded, isSignedIn } = useUser()
    const [recebimentos, conferirRecebimentos] = useRecebimentos()

    const [form, setForm] = useState({
        nome: "",
        descricao: "",
        local: "",
        cidade: "",
        estado: "",
        dataInicio: "",
        dataFim: "",
        prazoInscricao: "",
        maxParticipantes: "",
        // 1: só o evento vazio é cancelado sozinho. O 2 escondido cancelava evento com um inscrito sem ninguém saber
        minParticipantes: "1",
        valorInscricao: "",
        premiacao: "",
        regras: "",
        capa: "",
    })
    // Sem padrão de propósito: quem escolhe tempo ou pontos ganha o placar ao vivo
    const [modo, setModo] = useState<ModoPontuacao | null>(null)
    // Categorias com nível, valor e premiação (ex.: Elite Masculino): vazio = todo mundo em "Geral"
    const [categorias, setCategorias] = useState<CategoriaForm[]>([])
    // Sem categorias: o nível de todo mundo (define a carta do pódio)
    const [nivelUnico, setNivelUnico] = useState<NivelCategoria | "">("")
    // Inscrição solidária: o que o inscrito leva no dia
    const [solidaria, setSolidaria] = useState(false)
    const [doacao, setDoacao] = useState("1 kg de alimento não perecível")


    const [passo, setPasso] = useState(1)
    // Hoje no fuso do aparelho (AAAA-MM-DD), para não aceitar evento no passado
    const [hoje] = useState(() => {
        const d = new Date()
        return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
    })
    const [criadoId, setCriadoId] = useState<string | null>(null)
    const [enviando, setEnviando] = useState(false)
    const [erroEnvio, setErroEnvio] = useState<string | null>(null)
    // Se a publicação falhar depois de criar, tentar de novo só publica (sem rascunho repetido)
    // (dados: se a pessoa corrigiu algo depois da falha, cria outro em vez de publicar a versão antiga)
    const [rascunho, setRascunho] = useState<{ id: string; dados: string } | null>(null)
    const [preparandoCapa, setPreparandoCapa] = useState(false)
    const [erroCapa, setErroCapa] = useState<string | null>(null)

    const [lido, setLido] = useState(false)
    useEffect(() => {
        try {
            const g = JSON.parse(sessionStorage.getItem(RASCUNHO) ?? "null")
            if (g) {
                /* eslint-disable react-hooks/set-state-in-effect -- só no navegador existe o rascunho */
                setForm((f) => ({ ...f, ...g.form }))
                setModo(g.modo)
                setCategorias(g.categorias)
                setNivelUnico(g.nivelUnico)
                setSolidaria(g.solidaria)
                setDoacao(g.doacao)
            }
        } catch {
            // rascunho ilegível ou sem armazenamento: começa em branco
        }
        setLido(true)
        /* eslint-enable react-hooks/set-state-in-effect */
    }, [])
    useEffect(() => {
        if (!lido) return
        try {
            if (criadoId) sessionStorage.removeItem(RASCUNHO)
            else sessionStorage.setItem(RASCUNHO, JSON.stringify({ form, modo, categorias, nivelUnico, solidaria, doacao }))
        } catch {
            // sem espaço: segue só na tela
        }
    }, [lido, criadoId, form, modo, categorias, nivelUnico, solidaria, doacao])

    const escolherCapa = async (arquivo: File | undefined) => {
        if (!arquivo) return
        setPreparandoCapa(true)
        setErroCapa(null)
        try {
            update("capa", await compactarImagem(arquivo, 1200, 350 * 1024))
        } catch (cause) {
            setErroCapa(cause instanceof Error ? cause.message : "Não foi possível usar essa imagem.")
        } finally {
            setPreparandoCapa(false)
        }
    }

    const update = (campo: keyof typeof form, valor: string) => {
        setForm((prev) => ({ ...prev, [campo]: valor }))
    }

    /** Sem categorias, vira uma categoria "Geral" com o nível escolhido, o valor e o prêmio do evento. */
    const categoriasParaEnviar = () =>
        categorias.length
            ? paraApi(categorias)
            : [{ nome: "Geral", nivel: (nivelUnico || null) as NivelCategoria | null, valor: Number(form.valorInscricao) || 0, premiacao: form.premiacao.trim() || null }]

    const handleSubmit = async () => {
        if (!isSignedIn) {
            window.location.assign(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`)
            return
        }
        setEnviando(true)
        setErroEnvio(null)
        try {
            const payload = {
                name: form.nome.trim(), description: form.descricao.trim(),
                location: form.local.trim(), city: form.cidade.trim(), state: form.estado.trim().toUpperCase(),
                startDate: form.dataInicio, endDate: form.dataFim || form.dataInicio, registrationDeadline: form.prazoInscricao,
                maxParticipants: Number(form.maxParticipantes), minParticipants: Number(form.minParticipantes),
                registrationFee: categorias.length ? maiorValor(categorias) : Number(form.valorInscricao) || 0, prizes: form.premiacao.trim(), rules: form.regras.trim(), coverImageUrl: form.capa,
                scoringMode: modo ?? "posicao",
                solidariaDescricao: solidaria ? doacao.trim() : "",
                categoriasInscricao: categoriasParaEnviar().map((c) => c.nome),
                categorias: categoriasParaEnviar(),
            }
            const dados = JSON.stringify(payload)
            const id = rascunho?.dados === dados ? rascunho.id : await tournamentService.criarRascunho(payload)
            setRascunho({ id, dados })
            const publicado = await tournamentService.publicar(id)
            setCriadoId(publicado.id)
        } catch (cause) {
            setErroEnvio(mensagemDaApi(cause, "Não foi possível criar o evento. Confira os dados e tente novamente."))
        } finally {
            setEnviando(false)
        }
    }

    /** O que falta para sair de cada passo; null quando está tudo certo. */
    const pendencia = (p: number): string | null => {
        if (p === 1) {
            if (form.nome.trim().length < 5) return "Dê um nome com pelo menos 5 letras."
            if (!form.dataInicio) return "Escolha a data de início."
            if (form.dataInicio < hoje) return "A data de início já passou."
            if (form.dataFim && form.dataFim < form.dataInicio) return "O fim não pode ser antes do início."
            if (!modo) return "Escolha como o resultado é decidido."
        }
        if (p === 2) {
            if (!form.local.trim()) return "Informe onde vai acontecer."
            if (!form.cidade.trim() || !form.estado) return "Informe a cidade e o estado: é assim que o evento aparece no mapa."
            if (!form.maxParticipantes) return "Defina quantas vagas o evento tem."
            if (!Number.isInteger(Number(form.maxParticipantes)) || Number(form.maxParticipantes) < 2) return "Coloque pelo menos 2 vagas."
            if (form.prazoInscricao && form.prazoInscricao > form.dataInicio) return "As inscrições precisam fechar até o dia do início."
        }
        if (p === 3) {
            if (categorias.length) return problemaNasCategorias(categorias)
            if (!nivelUnico) return "Escolha o nível do evento: Elite, Amador ou Iniciante."
            const v = Number(form.valorInscricao) || 0
            if (v !== 0 && v < 10) return "A inscrição paga é de no mínimo R$ 10,00. Deixe vazio para ser grátis."
            if (v > 500) return "A inscrição pode ser de até R$ 500,00."
        }
        return null
    }
    // Pode pular para um passo se todos os anteriores estiverem completos
    const alcancavel = (p: number) => Array.from({ length: p - 1 }, (_, i) => i + 1).every((q) => !pendencia(q))
    const falta = pendencia(passo)

    const cabecalho = <TopoFocado titulo="Novo evento" voltarPara="/torneios" largura="max-w-3xl" />

    if (criadoId) {
        return (
            <div className="min-h-screen bg-background text-foreground">
                {cabecalho}
                <main className="mx-auto max-w-3xl px-4 pb-32 pt-16">
                    <span className="grid size-12 place-items-center rounded-full bg-success text-success-foreground">
                        <Check className="size-6" aria-hidden="true" />
                    </span>
                    <h1 className="type-display mt-6">Está no ar.</h1>
                    <p className="type-body mt-3 max-w-md text-muted-foreground">
                        <strong className="font-semibold text-foreground">{form.nome.trim()}</strong> já aparece em Eventos e as inscrições estão abertas. Compartilhe o link com a sua turma.
                    </p>
                    <div className="mt-8 flex flex-wrap items-center gap-8">
                        <Link href={`/torneios/${criadoId}`} className="line-btn line-btn--accent">
                            Ver evento
                            <ArrowRight aria-hidden="true" />
                        </Link>
                        <Link href="/torneios" className="line-btn line-btn--muted">
                            Todos os eventos
                        </Link>
                    </div>
                </main>
                <BottomNav />
            </div>
        )
    }

    // Pede o login antes: antes a pessoa preenchia tudo e perdia o formulário ao ir para o login no fim
    if (isLoaded && !isSignedIn) {
        return (
            <div className="min-h-screen bg-background text-foreground">
                {cabecalho}
                <main className="mx-auto max-w-3xl px-4 pb-32 pt-16">
                    <h1 className="type-h1">Entre para criar um evento</h1>
                    <p className="type-body mt-3 max-w-md text-muted-foreground">Todo evento tem um organizador. Entre na sua conta e volte direto para cá.</p>
                    <Link href={`/sign-in?redirect_url=${encodeURIComponent("/torneios/criar")}`} className="line-btn line-btn--accent mt-8">
                        Entrar
                        <ArrowRight aria-hidden="true" />
                    </Link>
                </main>
                <BottomNav />
            </div>
        )
    }

    const data = partesDaData(form.dataInicio)
    const valor = categorias.length ? maiorValor(categorias) : Number(form.valorInscricao) || 0
    const semRecebimentos = valor > 0 && (recebimentos === "pendente" || recebimentos === "analise")

    return (
        <div className="min-h-screen bg-background text-foreground">
            {cabecalho}

            <main className="mx-auto max-w-3xl px-4 pb-32 pt-6 sm:pt-10">
                {/* Passos: três partes iguais que cabem no celular; dá para voltar a qualquer um já liberado */}
                <nav aria-label="Passos">
                    <ol className="grid grid-cols-3 gap-2">
                        {PASSOS.map((nome, i) => {
                            const p = i + 1
                            const feito = p < passo && !pendencia(p)
                            return (
                                <li key={nome} className="min-w-0">
                                    <button
                                        type="button"
                                        onClick={() => setPasso(p)}
                                        disabled={!alcancavel(p)}
                                        aria-current={passo === p ? "step" : undefined}
                                        className="group block w-full text-left disabled:cursor-not-allowed"
                                    >
                                        <span className={`block h-1 rounded-full ${p <= passo ? "bg-accent" : "bg-surface-muted"}`} aria-hidden="true" />
                                        <span
                                            className={`type-caption mt-2 flex items-center gap-1 font-semibold ${
                                                passo === p ? "text-foreground" : "text-muted-foreground group-enabled:group-hover:text-foreground"
                                            }`}
                                        >
                                            <span className="tabular-nums">{p}.</span>
                                            <span className="truncate">{nome}</span>
                                            {feito && <Check className="size-3.5 shrink-0 text-success" aria-label="concluído" />}
                                        </span>
                                    </button>
                                </li>
                            )
                        })}
                    </ol>
                </nav>

                {passo === 1 && (
                    <section className="mt-10 space-y-7">
                        <div>
                            <h1 className="type-h1">Sobre o evento</h1>
                            <p className="type-body-small mt-1.5 text-muted-foreground">O básico para alguém decidir se quer participar.</p>
                        </div>

                        <div>
                            <label htmlFor="nome" className={rotulo}>Nome</label>
                            <input id="nome" type="text" value={form.nome} onChange={(e) => update("nome", e.target.value)} placeholder="Downhill Cup 2026" data-plain className={campo} />
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="inicio" className={rotulo}>Começa em</label>
                                <input id="inicio" type="date" value={form.dataInicio} min={hoje} onChange={(e) => update("dataInicio", e.target.value)} data-plain className={campo} />
                            </div>
                            <div>
                                <label htmlFor="fim" className={rotulo}>Termina em <span className="font-normal text-muted-foreground">(opcional)</span></label>
                                <input id="fim" type="date" value={form.dataFim} min={form.dataInicio || undefined} onChange={(e) => update("dataFim", e.target.value)} data-plain className={campo} />
                            </div>
                        </div>

                        <fieldset>
                            <legend className={rotulo}>Como o resultado é decidido</legend>
                            <div className="mt-2 grid gap-3 sm:grid-cols-3">
                                {MODOS.map((m) => (
                                    <label
                                        key={m.id}
                                        className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-accent/20 ${
                                            modo === m.id ? "border-accent bg-accent/10" : "border-border bg-surface hover:border-foreground/40"
                                        }`}
                                    >
                                        <input type="radio" name="modo" value={m.id} checked={modo === m.id} onChange={() => setModo(m.id)} className="sr-only" />
                                        <span className="type-label flex items-center justify-between gap-2 text-foreground">
                                            {m.titulo}
                                            <span
                                                aria-hidden="true"
                                                className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
                                                    modo === m.id ? "border-accent bg-accent text-accent-foreground" : "border-border"
                                                }`}
                                            >
                                                {modo === m.id && <Check className="size-3" strokeWidth={3} />}
                                            </span>
                                        </span>
                                        <span className="type-caption text-muted-foreground">{m.texto}</span>
                                    </label>
                                ))}
                            </div>
                            <p className={ajuda}>
                                Por tempo ou por pontos, você lança as marcas no celular durante a prova e a classificação aparece ao vivo na página do evento.
                            </p>
                        </fieldset>

                        <div>
                            <label htmlFor="capa" className={rotulo}>Capa</label>
                            {form.capa ? (
                                <div className="relative mt-2 overflow-hidden rounded-xl border border-border">
                                    {/* eslint-disable-next-line @next/next/no-img-element -- imagem local, ainda não enviada */}
                                    <img src={form.capa} alt="Prévia da capa do evento" className="aspect-[1200/630] w-full object-cover" />
                                    <button
                                        type="button"
                                        onClick={() => update("capa", "")}
                                        aria-label="Remover capa"
                                        className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white transition-colors hover:bg-destructive"
                                    >
                                        <X className="size-4" />
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <label
                                        htmlFor="capa"
                                        className="mt-2 flex aspect-[1200/630] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-surface text-muted-foreground transition-colors focus-within:border-accent hover:border-accent/60 hover:bg-accent/5 hover:text-foreground"
                                    >
                                        <span className="grid size-12 place-items-center rounded-full bg-surface-muted text-foreground">
                                            {preparandoCapa ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-5" aria-hidden="true" />}
                                        </span>
                                        <span className="type-label">{preparandoCapa ? "Preparando imagem…" : "Escolher foto do dispositivo"}</span>
                                        <input
                                            id="capa"
                                            type="file"
                                            accept="image/*"
                                            className="sr-only"
                                            disabled={preparandoCapa}
                                            onChange={(e) => {
                                                escolherCapa(e.target.files?.[0])
                                                e.target.value = ""
                                            }}
                                        />
                                    </label>
                                    <p className={ajuda}>Fica melhor em 1200×630. Use só fotos suas ou que você tem permissão para usar.</p>
                                    {erroCapa && <p role="alert" className="type-caption mt-1.5 text-destructive">{erroCapa}</p>}
                                </>
                            )}
                        </div>

                        <div>
                            <label htmlFor="descricao" className={rotulo}>Descrição</label>
                            <textarea id="descricao" value={form.descricao} onChange={(e) => update("descricao", e.target.value)} rows={4} placeholder="Percurso, categorias, horário de largada…" data-plain className={`${campo} ${area}`} />
                        </div>

                        <div>
                            <label htmlFor="regras" className={rotulo}>Regras</label>
                            <textarea id="regras" value={form.regras} onChange={(e) => update("regras", e.target.value)} rows={3} placeholder="Equipamento obrigatório, idade mínima, critérios de desempate…" data-plain className={`${campo} ${area}`} />
                        </div>
                    </section>
                )}

                {passo === 2 && (
                    <section className="mt-10 space-y-7">
                        <div>
                            <h1 className="type-h1">Onde e quantos</h1>
                            <p className="type-body-small mt-1.5 text-muted-foreground">Quando as vagas acabam, as inscrições fecham sozinhas.</p>
                        </div>

                        <div>
                            <label htmlFor="local" className={rotulo}>Local</label>
                            <input id="local" type="text" value={form.local} onChange={(e) => update("local", e.target.value)} placeholder="Parque Municipal" data-plain className={campo} />
                        </div>

                        <div className="grid grid-cols-[1fr_6rem] gap-5">
                            <div>
                                <label htmlFor="cidade" className={rotulo}>Cidade</label>
                                <input id="cidade" type="text" value={form.cidade} onChange={(e) => update("cidade", e.target.value)} placeholder="Campos do Jordão" data-plain className={campo} />
                            </div>
                            <div>
                                <label htmlFor="uf" className={rotulo}>UF</label>
                                <select id="uf" value={form.estado} onChange={(e) => update("estado", e.target.value)} data-plain className={campo}>
                                    <option value="" disabled>UF</option>
                                    {Object.keys(NOMES_UF).map((sigla) => <option key={sigla} value={sigla}>{sigla}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="vagas" className={rotulo}>Vagas</label>
                                <input id="vagas" type="number" inputMode="numeric" value={form.maxParticipantes} onChange={(e) => update("maxParticipantes", e.target.value)} min={2} placeholder="50" data-plain className={campo} />
                            </div>
                            <div>
                                <label htmlFor="prazo" className={rotulo}>Inscrições até <span className="font-normal text-muted-foreground">(opcional)</span></label>
                                <input id="prazo" type="date" value={form.prazoInscricao} max={form.dataInicio || undefined} onChange={(e) => update("prazoInscricao", e.target.value)} data-plain className={campo} />
                            </div>
                        </div>
                    </section>
                )}

                {passo === 3 && (
                    <section className="mt-10 space-y-7">
                        <div>
                            <h1 className="type-h1">Inscrição e prêmio</h1>
                            <p className="type-body-small mt-1.5 text-muted-foreground">Confira o resumo e publique.</p>
                        </div>

                        {categorias.length === 0 && (
                            <div>
                                <h2 className={rotulo}>Nível do evento</h2>
                                <p className={ajuda}>Define a carta que os três primeiros ganham. Se o evento tiver mais de um nível, separe em categorias logo abaixo.</p>
                                <div className="mt-3">
                                    <EscolherNivel valor={nivelUnico} onChange={setNivelUnico} />
                                </div>
                            </div>
                        )}

                        <div>
                            <h2 className={rotulo}>Categorias <span className="font-normal text-muted-foreground">(opcional)</span></h2>
                            <p className={ajuda}>
                                Cada categoria tem o seu nível, o seu valor, a sua premiação, o seu pódio e a sua carta. Só ganha carta a categoria com 8 ou mais
                                inscritos pelo Imperium (em inscrição grátis, contam as contas criadas pelo menos 30 dias antes do evento).
                            </p>
                            <div className="mt-3">
                                <EditorCategorias lista={categorias} onChange={setCategorias} />
                            </div>
                            <p className="type-caption mt-3 text-muted-foreground">{AVISO_OFICIAL}</p>
                        </div>

{categorias.length === 0 ? (
                        <div className="grid gap-5 sm:grid-cols-2">
                            <div>
                                <label htmlFor="valor" className={rotulo}>Valor da inscrição (R$)</label>
                                <div className="relative mt-2">
                                    <span className="type-label pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true">R$</span>
                                    <input id="valor" type="number" inputMode="decimal" value={form.valorInscricao} onChange={(e) => update("valorInscricao", e.target.value)} min={0} max={500} step="0.01" placeholder="0,00" data-plain className={`${campoSemMargem} pl-11 tabular-nums`} />
                                </div>
                                {valor > 0 ? (
                                    <p className="type-caption mt-2 rounded-xl bg-surface-muted px-3.5 py-3 text-muted-foreground">
                                        Você recebe <strong className="text-foreground">{formatarPreco(liquidoInscricaoCentavos(Math.round(valor * 100)) / 100)}</strong> por
                                        inscrição, na sua Carteira, 7 dias depois do fim do evento. A Imperium fica com {TAXA_PLATAFORMA_EVENTO_PERCENTUAL}%, já
                                        incluindo o cartão. Mínimo R$ 10,00.
                                    </p>
                                ) : (
                                    <p className={ajuda}>Vazio ou zero deixa o evento grátis.</p>
                                )}
                            </div>
                            <div>
                                <label htmlFor="premio" className={rotulo}>Premiação <span className="font-normal text-muted-foreground">(opcional)</span></label>
                                <input id="premio" type="text" value={form.premiacao} onChange={(e) => update("premiacao", e.target.value)} placeholder="R$ 2.000 + troféu" data-plain className={campo} />
                            </div>
                        </div>

) : (
                            <div>
                                <label htmlFor="premio" className={rotulo}>Premiação geral <span className="font-normal text-muted-foreground">(opcional)</span></label>
                                <input id="premio" type="text" value={form.premiacao} onChange={(e) => update("premiacao", e.target.value)} placeholder="Ex.: medalha para todos que completarem" data-plain className={campo} />
                                {valor > 0 && (
                                    <p className="type-caption mt-2 rounded-xl bg-surface-muted px-3.5 py-3 text-muted-foreground">
                                        De cada inscrição paga, a Imperium fica com {TAXA_PLATAFORMA_EVENTO_PERCENTUAL}% (já com o cartão). O resto vai para a sua Carteira 7
                                        dias depois do fim do evento.
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Cartão que liga e desliga, com o campo do que levar dentro dele */}
                        <div className={`rounded-xl border p-4 transition-colors ${solidaria ? "border-accent bg-accent/5" : "border-border bg-surface"}`}>
                            <label className="flex cursor-pointer items-start gap-3 has-[:focus-visible]:[&>span:first-of-type]:ring-4 has-[:focus-visible]:[&>span:first-of-type]:ring-accent/20">
                                <input type="checkbox" checked={solidaria} onChange={(e) => setSolidaria(e.target.checked)} className="sr-only" />
                                <span
                                    aria-hidden="true"
                                    className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${
                                        solidaria ? "border-accent bg-accent text-accent-foreground" : "border-foreground/40"
                                    }`}
                                >
                                    {solidaria && <Check className="size-3.5" strokeWidth={3} />}
                                </span>
                                <span>
                                    <span className={rotulo}>Inscrição solidária</span>
                                    <span className={`${ajuda} block`}>Cada inscrito leva uma doação no dia; você confere na chegada, na tela Gerenciar.</span>
                                </span>
                            </label>
                            {solidaria && (
                                <div className="mt-4 pl-8">
                                    <label htmlFor="doacao" className={rotulo}>O que levar</label>
                                    <input id="doacao" type="text" value={doacao} maxLength={200} onChange={(e) => setDoacao(e.target.value)} data-plain className={campo} />
                                </div>
                            )}
                        </div>

                        {/* Inscrição paga precisa de conta de recebimentos; o Stripe abre em outra aba para não perder o formulário */}
                        {semRecebimentos && (
                            <AtivarRecebimentos
                                novaAba
                                emAnalise={recebimentos === "analise"}
                                onPronto={conferirRecebimentos}
                                titulo="Ative seus recebimentos para cobrar inscrição"
                                texto="O cadastro abre em outra aba; este formulário continua aqui. Depois de terminar, volte e toque em “Já ativei”."
                            >
                                <button type="button" onClick={conferirRecebimentos} className="type-body-small mt-4 text-primary underline underline-offset-2">
                                    Já ativei, conferir
                                </button>
                            </AtivarRecebimentos>
                        )}

                        {/* Resumo no mesmo painel escuro da Central do vendedor, com o mesmo botão */}
                        <div className="rounded-2xl bg-[oklch(0.21_0.03_255)] p-5 text-white sm:p-7 dark:bg-surface-secondary dark:ring-1 dark:ring-border">
                            <div className="flex gap-4">
                                {data && (
                                    <div className="shrink-0 border border-white/30 px-2.5 py-2 text-center">
                                        <p className="text-3xl font-bold leading-none tabular-nums">{data.dia}</p>
                                        <p className="mt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-white/70">{data.mes} {data.ano}</p>
                                    </div>
                                )}
                                <div className="min-w-0">
                                    <p className="type-h2 line-clamp-2">{form.nome.trim() || "Sem nome"}</p>
                                    <p className="type-body-small mt-1 text-white/70">
                                        {[form.local.trim(), form.cidade.trim(), form.estado.trim().toUpperCase()].filter(Boolean).join(", ")}
                                    </p>
                                </div>
                            </div>
                            <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-4">
                                <div>
                                    <dt className="type-caption text-white/60">Vagas</dt>
                                    <dd className="mt-0.5 font-semibold tabular-nums">{form.maxParticipantes || "—"}</dd>
                                </div>
                                <div>
                                    <dt className="type-caption text-white/60">Inscrição</dt>
                                    <dd className="mt-0.5 font-semibold tabular-nums">{valor > 0 ? formatarPreco(valor) : "Grátis"}</dd>
                                </div>
                                <div className="min-w-0">
                                    <dt className="type-caption text-white/60">Prêmio</dt>
                                    <dd className="mt-0.5 truncate font-semibold">{form.premiacao.trim() || "—"}</dd>
                                </div>
                            </dl>
                            {falta && <p className="type-body-small mt-6 text-white/80">{falta}</p>}
                            <Button
                                type="button"
                                variant="default"
                                size="lg"
                                onClick={handleSubmit}
                                disabled={enviando || semRecebimentos || !!falta}
                                aria-busy={enviando}
                                className="mt-7 w-full"
                            >
                                {enviando ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
                                {enviando ? "Publicando…" : "Publicar evento"}
                            </Button>
                        </div>
                        {erroEnvio && <p role="alert" className="type-body-small border-l-2 border-destructive pl-3 text-destructive">{erroEnvio}</p>}
                    </section>
                )}

            </main>

            {/* Navegação entre passos fixa no rodapé: sempre à vista, no lugar do menu do site */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
                <div className="mx-auto w-full max-w-3xl px-4 py-3">
                    {passo < PASSOS.length && falta && <p className="type-caption mb-2 text-center text-muted-foreground sm:text-right">{falta}</p>}
                    <div className="flex items-center gap-3">
                        {passo > 1 && (
                            <Button type="button" variant="outline" size="lg" onClick={() => setPasso(passo - 1)} className="shrink-0 rounded-xl">
                                Passo anterior
                            </Button>
                        )}
                        {passo < PASSOS.length && (
                            <Button type="button" size="lg" onClick={() => setPasso(passo + 1)} disabled={!!falta} className="ml-auto flex-1 rounded-xl sm:flex-none">
                                Continuar
                                <ArrowRight aria-hidden="true" />
                            </Button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}
