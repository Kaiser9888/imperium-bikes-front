"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { Award, Eye, Images } from "lucide-react"

import { PageHeading } from "@/components/layout/page-heading"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { ErrorState } from "@/components/ui/error-state"
import { EditarEvento } from "@/components/torneios/EditarEvento"
import { AjudantesPlacar } from "@/components/torneios/AjudantesPlacar"
import { CuponsEvento } from "@/components/torneios/CuponsEvento"
import { competidoresDe, PlacarOrganizador } from "@/components/torneios/PlacarOrganizador"
import { RotaOrganizador } from "@/components/torneios/RotaOrganizador"
import { Loader } from "@/components/ui/loader"
import api from "@/lib/api"
import { formatarPreco } from "@/lib/format"
import { mensagemDaApi, tournamentService, type Tournament } from "@/services/tournamentService"

type Participant = {
  id: string
  userName: string
  userAvatarUrl: string | null
  paymentStatus: string
  bibNumber: number | null
  rankPosition: number | null
  finalTimeMs: number | null
  points: number | null
  category: string
  doacaoEntregue: boolean
  presencial: boolean
  /** Cupom usado na inscrição. */
  cupom: string | null
  paidAmount: number | null
}
type Estado = { status: "loading" } | { status: "error"; semAcesso: boolean } | { status: "ok"; torneio: Tournament; participantes: Participant[] }

const PAGAMENTO: Record<string, { texto: string; cor: string }> = {
  PAID: { texto: "Confirmado", cor: "bg-success" },
  REFUNDED: { texto: "Reembolsado", cor: "bg-muted-foreground" },
}
const AGUARDANDO = { texto: "Aguardando pagamento", cor: "bg-warning" }

/** Campo de colocação de um participante (o organizador digita 1, 2, 3...). */
function Colocacao({ participante }: { participante: Participant }) {
  const [valor, setValor] = useState(participante.rankPosition ? String(participante.rankPosition) : "")
  const [salvo, setSalvo] = useState(participante.rankPosition)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const numero = Number(valor)
  const mudou = Number.isInteger(numero) && numero > 0 && numero !== salvo

  async function salvar(event: React.FormEvent) {
    event.preventDefault()
    if (!mudou) return
    setSalvando(true)
    setErro(null)
    try {
      await tournamentService.lancarColocacao(participante.id, numero)
      setSalvo(numero)
    } catch (cause) {
      setErro(mensagemDaApi(cause, "Não foi possível salvar."))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={salvar} className="flex shrink-0 items-center gap-1.5">
      <label htmlFor={`pos-${participante.id}`} className="sr-only">
        Colocação de {participante.userName}
      </label>
      <input
        id={`pos-${participante.id}`}
        type="number"
        inputMode="numeric"
        min={1}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        placeholder="Pos."
        className="h-9 w-16 rounded-lg bg-surface px-2 text-center text-base tabular-nums md:text-sm"
      />
      <button type="submit" disabled={!mudou || salvando} className="line-btn line-btn--sm">
        {salvando ? "…" : salvo && !mudou ? "Salvo" : "Salvar"}
      </button>
      {erro && (
        <span role="alert" className="type-caption text-destructive">
          {erro}
        </span>
      )}
    </form>
  )
}

export default function GerenciarTorneioPage() {
  const { id } = useParams<{ id: string }>()
  const [estado, setEstado] = useState<Estado>({ status: "loading" })
  const [erroEncerrar, setErroEncerrar] = useState<string | null>(null)

  async function mudarStatus(chamada: () => Promise<Tournament>) {
    if (estado.status !== "ok") return
    setErroEncerrar(null)
    try {
      setEstado({ ...estado, torneio: await chamada() })
    } catch (cause) {
      setErroEncerrar(mensagemDaApi(cause, "Não foi possível concluir. Tente novamente."))
    }
  }
  const comecar = () => mudarStatus(() => tournamentService.comecar(id))
  const encerrar = () => mudarStatus(() => tournamentService.encerrar(id))
  const cancelar = () => mudarStatus(() => tournamentService.cancelar(id, "Cancelado pelo organizador"))

  useEffect(() => {
    let active = true
    Promise.all([tournamentService.buscarPorId(id), api.get(`/api/tournaments/${id}/participants`, { params: { size: 500 } })])
      .then(([torneio, { data }]) => active && setEstado({ status: "ok", torneio, participantes: data.content }))
      .catch((cause) => {
        if (!active) return
        const codigo = (cause as { response?: { status?: number } })?.response?.status
        setEstado({ status: "error", semAcesso: codigo === 401 || codigo === 403 })
      })
    return () => {
      active = false
    }
  }, [id])

  // Percurso novo muda o resumo que vem no evento
  const recarregarTorneio = useCallback(async () => {
    const torneio = await tournamentService.buscarPorId(id)
    setEstado((atual) => (atual.status === "ok" ? { ...atual, torneio } : atual))
  }, [id])

  // Inscrição solidária: marca quem entregou a doação
  const [doacaoErro, setDoacaoErro] = useState<string | null>(null)
  async function marcarDoacao(p: Participant, entregue: boolean) {
    setDoacaoErro(null)
    setEstado((atual) =>
      atual.status === "ok" ? { ...atual, participantes: atual.participantes.map((x) => (x.id === p.id ? { ...x, doacaoEntregue: entregue } : x)) } : atual,
    )
    try {
      await tournamentService.marcarDoacao(p.id, entregue)
    } catch (cause) {
      setDoacaoErro(mensagemDaApi(cause, "Não foi possível marcar a doação."))
      await recarregarParticipantes()
    }
  }

  // Depois de cada marca a colocação de todos muda: busca a lista de novo
  const recarregarParticipantes = useCallback(async () => {
    const { data } = await api.get(`/api/tournaments/${id}/participants`, { params: { size: 500 } })
    setEstado((atual) => (atual.status === "ok" ? { ...atual, participantes: data.content } : atual))
  }, [id])

  if (estado.status === "loading") return <Loader className="py-24" />
  if (estado.status === "error")
    return estado.semAcesso ? (
      <ErrorState title="Só o organizador gerencia este evento" description="Entre com a conta que criou o evento." />
    ) : (
      <ErrorState title="Não foi possível carregar este evento" />
    )

  const { torneio, participantes } = estado
  const pagos = participantes.filter((p) => p.paymentStatus === "PAID").length
  // Reembolsado devolveu a vaga: não conta como inscrito
  const ativos = participantes.filter((p) => p.paymentStatus !== "REFUNDED").length
  const pago = torneio.valorInscricao > 0
  const chegouODia = torneio.status === "aberto" && torneio.dataInicio <= new Date().toLocaleDateString("sv-SE")
  const encerradoOuCancelado = torneio.cancelado || torneio.status === "encerrado"
  const numeros = [
    { label: "Inscritos", valor: String(ativos) },
    { label: "Confirmados", valor: String(pagos) },
    {
      label: "Vagas livres",
      valor: torneio.maxParticipantes > 0 ? String(Math.max(0, torneio.maxParticipantes - ativos)) : "Sem limite",
    },
  ]

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4 sm:px-6">
      <PageHeading
        title={torneio.nome}
        description={`Inscrição ${torneio.valorInscricao > 0 ? formatarPreco(torneio.valorInscricao) : "grátis"} · ${torneio.cancelado ? "cancelado" : torneio.status === "encerrado" ? "encerrado" : torneio.status === "andamento" ? "acontecendo" : "inscrições abertas"}`}
        back={{ href: `/torneios/${id}`, label: "Evento" }}
      />

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
        <Link href={`/torneios/${id}`} className="line-btn line-btn--sm line-btn--muted">
          <Eye aria-hidden="true" />
          Ver a página do evento
        </Link>
        <Link href={`/torneios/${id}#fotos`} className="line-btn line-btn--sm line-btn--muted">
          <Images aria-hidden="true" />
          Fotos
        </Link>
      </div>

      <dl className="mt-6 grid grid-cols-3 border-y border-foreground">
        {numeros.map((n, i) => (
          <div key={n.label} className={`min-w-0 py-4 ${i > 0 ? "border-l border-border pl-3 sm:pl-4" : ""}`}>
            <dt className="type-caption truncate uppercase tracking-[0.08em] text-muted-foreground sm:tracking-[0.12em]">{n.label}</dt>
            <dd className={`mt-1 font-bold tabular-nums ${n.valor.length > 4 ? "text-xl leading-9" : "text-3xl"}`}>{n.valor}</dd>
          </div>
        ))}
      </dl>

      {chegouODia && (
        <section aria-labelledby="comecar-titulo" className="mt-6 rounded-lg border border-primary/40 bg-primary/5 p-4">
          <h2 id="comecar-titulo" className="type-h3">Chegou o dia do evento</h2>
          <p className="type-body-small mt-1 text-muted-foreground">
            Toque em Começar na hora da largada: {torneio.modo === "posicao" ? "você já pode lançar as colocações" : "o placar abre"} e as inscrições pelo
            site fecham. Quem chegar depois entra em “Adicionar inscrito na hora”.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" className="mt-3">Começar evento</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Começar {torneio.nome}?</AlertDialogTitle>
                <AlertDialogDescription>
                  As inscrições pelo site fecham e ninguém mais cancela a inscrição por aqui. Não dá para voltar atrás.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Ainda não</AlertDialogCancel>
                <AlertDialogAction onClick={comecar}>Começar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3">
        {!encerradoOuCancelado && <EditarEvento torneioId={id} aoSalvar={recarregarTorneio} />}
        {torneio.status === "andamento" && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button type="button" className="line-btn line-btn--sm">
                Encerrar evento
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Encerrar {torneio.nome}?</AlertDialogTitle>
                <AlertDialogDescription>
                  O evento passa a constar como encerrado e não pode ser reaberto.
                  {pago && " O valor das inscrições vai para a sua Carteira 7 dias depois do fim do evento."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={encerrar}>Encerrar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {torneio.cancelado && (
        <p role="status" className="type-body-small mt-6 text-muted-foreground">
          Evento cancelado. Os inscritos foram avisados.{pago && " As inscrições pagas são reembolsadas automaticamente."}
        </p>
      )}
      {erroEncerrar && (
        <p role="alert" className="type-body-small mt-4 border-l-2 border-destructive pl-3 text-destructive">
          {erroEncerrar}
        </p>
      )}

      {/* Na colocação manual não há placar, mas os números de peito continuam aqui */}
      {!torneio.cancelado && (
        <PlacarOrganizador
          torneioId={id}
          modo={torneio.modo}
          aberto={torneio.status !== "aberto"}
          numeracaoAberta={torneio.status !== "encerrado"}
          competidores={competidoresDe(participantes)}
          categorias={torneio.categorias}
          recarregar={recarregarParticipantes}
        />
      )}

      {!encerradoOuCancelado && <AjudantesPlacar torneioId={id} />}

      {!encerradoOuCancelado && torneio.valorInscricao > 0 && <CuponsEvento torneioId={id} valorInscricao={torneio.valorInscricao} />}

      {/* Depois do evento só faz sentido mexer no percurso se ele já existe */}
      {!torneio.cancelado && (torneio.status !== "encerrado" || torneio.rota) && (
        <RotaOrganizador torneioId={id} resumo={torneio.rota} aoMudar={recarregarTorneio} />
      )}

      <h2 className="type-h2 mt-12">Participantes</h2>
      {torneio.solidaria && (
        <p className="type-body-small mt-1 text-muted-foreground">
          Inscrição solidária ({torneio.solidaria}): marque quem entregou a doação na chegada.{" "}
          <strong className="text-foreground">{participantes.filter((p) => p.doacaoEntregue).length} entregues.</strong>
        </p>
      )}
      {doacaoErro && (
        <p role="alert" className="type-body-small mt-2 text-destructive">
          {doacaoErro}
        </p>
      )}
      {torneio.modo === "posicao" && torneio.status !== "aberto" && !torneio.cancelado && pagos > 0 && (
        <p className="type-body-small mt-1 text-muted-foreground">
          Lance a colocação de cada um: os três primeiros aparecem no pódio da página do evento.
        </p>
      )}
      {participantes.length === 0 ? (
        <p className="type-body-small mt-3 text-muted-foreground">Ninguém se inscreveu ainda. Compartilhe o link do evento para começar.</p>
      ) : (
        <ol className="mt-4 border-t border-foreground">
          {participantes.map((p, i) => {
            const pg = PAGAMENTO[p.paymentStatus] ?? AGUARDANDO
            return (
              <li key={p.id} className="type-body-small flex items-center gap-4 border-b border-border py-3">
                <span className="w-7 shrink-0 tabular-nums text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{p.userName}</span>
                  {(torneio.categorias.length > 0 || p.presencial || p.cupom) && (
                    <span className="type-caption block truncate text-muted-foreground">
                      {[
                        torneio.categorias.length > 0 ? p.category : null,
                        p.presencial ? "inscrito na hora" : null,
                        p.cupom ? `cupom ${p.cupom}${p.paidAmount ? ` · pagou ${formatarPreco(Number(p.paidAmount))}` : ""}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </span>
                {torneio.status === "encerrado" && !torneio.cancelado && p.paymentStatus === "PAID" && (
                  <a
                    href={`/torneios/${id}/certificado?p=${p.id}`}
                    target="_blank"
                    rel="noopener"
                    aria-label={`Certificado de ${p.userName}`}
                    className="type-caption inline-flex shrink-0 items-center gap-1 font-semibold text-muted-foreground underline underline-offset-2"
                  >
                    <Award className="size-3.5" aria-hidden="true" />
                    Certificado
                  </a>
                )}
                {torneio.solidaria && p.paymentStatus === "PAID" && (
                  <label className="type-caption flex shrink-0 cursor-pointer items-center gap-1.5 text-muted-foreground">
                    <input type="checkbox" checked={p.doacaoEntregue} onChange={(e) => marcarDoacao(p, e.target.checked)} className="size-4 accent-[var(--success)]" />
                    Doação
                  </label>
                )}
                <span className="flex shrink-0 items-center gap-2 text-muted-foreground">
                  <span className={`size-1.5 rounded-full ${pg.cor}`} aria-hidden="true" />
                  {pg.texto}
                </span>
                {torneio.modo === "posicao" && torneio.status !== "aberto" && !torneio.cancelado && p.paymentStatus === "PAID" && (
                  <Colocacao participante={p} />
                )}
              </li>
            )
          })}
        </ol>
      )}

      {/* Ação sem volta fica no fim, longe dos botões do dia a dia */}
      {!encerradoOuCancelado && (
        <section aria-labelledby="cancelar-titulo" className="mt-16 rounded-lg border border-destructive/40 p-4 sm:p-5">
          <h2 id="cancelar-titulo" className="type-h3">Cancelar o evento</h2>
          <p className="type-body-small mt-1 text-muted-foreground">
            O evento sai do ar e não pode ser reaberto.{" "}
            {pagos > 0 && `Quem se inscreveu é avisado${pago ? " e as inscrições pagas são devolvidas automaticamente" : ""}.`}
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button type="button" className="line-btn line-btn--sm line-btn--danger mt-4">
                Cancelar evento
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Cancelar {torneio.nome}?</AlertDialogTitle>
                <AlertDialogDescription>
                  O evento sai do ar e não pode ser reaberto.
                  {pagos > 0 && (pago ? " Os inscritos são avisados, as inscrições pagas são reembolsadas e você não recebe o valor." : " Os inscritos são avisados.")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction onClick={cancelar}>Cancelar evento</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      )}
    </main>
  )
}
