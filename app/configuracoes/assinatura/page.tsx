"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { Camera, Eraser, PenLine } from "lucide-react"
import { toast } from "sonner"

import { AppShell } from "@/components/layout/app-shell"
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
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { ErrorState } from "@/components/ui/error-state"
import { Loader } from "@/components/ui/loader"
import { EntrarPara } from "@/components/configuracoes/entrar-para"
import api from "@/lib/api"
import { cartasApi, urlDaImagem } from "@/lib/cartas"
import { mensagemDaApi } from "@/services/tournamentService"

const TINTA = [28, 63, 174] // azul de caneta
type Modo = "papel" | "dedo"

/** Recorta a área com tinta (fundo transparente) e devolve um PNG. */
function recortarTinta(origem: HTMLCanvasElement): Promise<Blob> {
    const g = origem.getContext("2d")!
    const { width: w, height: h } = origem
    const d = g.getImageData(0, 0, w, h).data
    let x0 = w, y0 = h, x1 = 0, y1 = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 20) {
        if (x < x0) x0 = x
        if (y < y0) y0 = y
        if (x > x1) x1 = x
        if (y > y1) y1 = y
    }
    if (x1 <= x0 || y1 <= y0) return Promise.reject(new Error("Não achei a assinatura. Tente de novo."))
    const m = 12
    const out = document.createElement("canvas")
    out.width = x1 - x0 + m * 2
    out.height = y1 - y0 + m * 2
    out.getContext("2d")!.drawImage(origem, x0 - m, y0 - m, out.width, out.height, 0, 0, out.width, out.height)
    return new Promise((ok, erro) => out.toBlob((b) => (b ? ok(b) : erro(new Error("Não foi possível gerar a imagem"))), "image/png"))
}

/** Foto da assinatura no papel: o papel some, a tinta fica (cor de caneta) com fundo transparente. */
function tirarPapel(img: HTMLImageElement, destino: HTMLCanvasElement, sensibilidade: number) {
    const escala = Math.min(1, 1400 / Math.max(img.width, img.height))
    destino.width = Math.round(img.width * escala)
    destino.height = Math.round(img.height * escala)
    const g = destino.getContext("2d")!
    g.drawImage(img, 0, 0, destino.width, destino.height)
    const dados = g.getImageData(0, 0, destino.width, destino.height)
    const p = dados.data
    // Claridade média do papel: a tinta é o que fica bem mais escuro que ela
    let soma = 0
    for (let i = 0; i < p.length; i += 4) soma += 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]
    const papel = soma / (p.length / 4)
    const corte = papel * (1 - sensibilidade)
    for (let i = 0; i < p.length; i += 4) {
        const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2]
        const forca = Math.max(0, Math.min(1, (corte - l) / (corte * 0.45)))
        p[i] = TINTA[0]
        p[i + 1] = TINTA[1]
        p[i + 2] = TINTA[2]
        p[i + 3] = Math.round(forca * 255)
    }
    g.putImageData(dados, 0, 0)
}

export default function AssinaturaPage() {
    const { isLoaded, isSignedIn } = useUser()
    const [atual, setAtual] = useState<string | null | undefined>(undefined)
    const [modo, setModo] = useState<Modo>("papel")
    const [foto, setFoto] = useState<HTMLImageElement | null>(null)
    const [sensibilidade, setSensibilidade] = useState(0.28)
    const [desenhou, setDesenhou] = useState(false)
    const [salvando, setSalvando] = useState(false)
    const [falhou, setFalhou] = useState(false)
    const [confirmando, setConfirmando] = useState(false)
    const telaPapel = useRef<HTMLCanvasElement>(null)
    const telaDedo = useRef<HTMLCanvasElement>(null)
    const ultimo = useRef<{ x: number; y: number } | null>(null)
    const arquivo = useRef<HTMLInputElement>(null)

    const carregar = useCallback(async () => {
        setFalhou(false)
        try {
            // assinaturaUrl só vem no /me (o perfil público nunca traz): antes a tela nunca via a cadastrada
            const { data } = await api.get("/api/users/me")
            setAtual(data.assinaturaUrl ?? null)
        } catch {
            // Mostrar o formulário aqui fazia a pessoa assinar e ouvir "já cadastrada" ao salvar
            setFalhou(true)
        }
    }, [])
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial ao entrar na conta
        if (isSignedIn) void carregar()
    }, [isSignedIn, carregar])

    useEffect(() => {
        if (foto && telaPapel.current) tirarPapel(foto, telaPapel.current, sensibilidade)
    }, [foto, sensibilidade])

    function escolherFoto(f: File | undefined) {
        if (!f) return
        const img = new Image()
        img.onload = () => {
            URL.revokeObjectURL(img.src) // a foto já está na memória; o link solto prendia o arquivo
            setFoto(img)
        }
        img.src = URL.createObjectURL(f)
    }

    // ---- desenho com o dedo ----
    function ponto(e: React.PointerEvent<HTMLCanvasElement>) {
        const c = e.currentTarget, b = c.getBoundingClientRect()
        return { x: ((e.clientX - b.left) / b.width) * c.width, y: ((e.clientY - b.top) / b.height) * c.height }
    }
    function comecar(e: React.PointerEvent<HTMLCanvasElement>) {
        e.currentTarget.setPointerCapture(e.pointerId)
        ultimo.current = ponto(e)
    }
    function riscar(e: React.PointerEvent<HTMLCanvasElement>) {
        if (!ultimo.current) return
        const g = e.currentTarget.getContext("2d")!
        const p = ponto(e)
        g.strokeStyle = `rgb(${TINTA.join(",")})`
        g.lineWidth = 5
        g.lineCap = "round"
        g.lineJoin = "round"
        g.beginPath()
        g.moveTo(ultimo.current.x, ultimo.current.y)
        g.lineTo(p.x, p.y)
        g.stroke()
        ultimo.current = p
        setDesenhou(true)
    }
    function limpar() {
        const c = telaDedo.current
        if (c) c.getContext("2d")!.clearRect(0, 0, c.width, c.height)
        setDesenhou(false)
    }

    async function salvar() {
        setConfirmando(false)
        const tela = modo === "papel" ? telaPapel.current : telaDedo.current
        if (!tela) return
        setSalvando(true)
        try {
            const png = await recortarTinta(tela)
            const url = await cartasApi.subirImagem(png, "assinatura.png")
            await cartasApi.definirAssinatura(url)
            setAtual(url)
            toast.success("Assinatura cadastrada. Ela vai em todas as suas cartas.")
        } catch (cause) {
            toast.error(cause instanceof Error && !("response" in cause) ? cause.message : mensagemDaApi(cause, "Não foi possível salvar."))
        } finally {
            setSalvando(false)
        }
    }

    const pronto = modo === "papel" ? Boolean(foto) : desenhou

    return (
        <AppShell>
            <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-4 sm:px-6">
                <PageHeading
                    title="Sua assinatura"
                    description="Vai em todas as cartas do pódio que você ganhar. É ela que dá valor à carta."
                    back={{ href: "/configuracoes", label: "Configurações" }}
                />

                {(!isLoaded || (isSignedIn && atual === undefined && !falhou)) && <Loader className="py-16" />}
                {isLoaded && !isSignedIn && <EntrarPara texto="Entre para cadastrar sua assinatura." volta="/configuracoes/assinatura" />}

                {falhou && <ErrorState onRetry={carregar} />}

                {atual && (
                    <div className="mt-8 rounded-2xl border border-border bg-[#f4f3f0] p-6 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element -- assinatura do atleta */}
                        <img src={urlDaImagem(atual)!} alt="Sua assinatura" className="mx-auto max-h-32 w-auto" />
                        <p className="type-body-small mt-4 text-neutral-600">
                            Assinatura cadastrada. Para trocar, fale com o{" "}
                            <Link href="/ajuda/contato" className="underline">
                                suporte
                            </Link>
                            .
                        </p>
                    </div>
                )}

                {atual === null && isSignedIn && (
                    <div className="mt-8 flex flex-col gap-6">
                        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Como assinar">
                            {([["papel", "No papel", Camera], ["dedo", "Com o dedo", PenLine]] as const).map(([id, rotulo, Icone]) => (
                                <button
                                    key={id}
                                    type="button"
                                    role="tab"
                                    aria-selected={modo === id}
                                    onClick={() => setModo(id)}
                                    className={`type-label flex h-12 items-center justify-center gap-2 rounded-xl border transition-colors ${modo === id ? "border-foreground bg-foreground text-background" : "border-border bg-surface text-foreground"}`}
                                >
                                    <Icone className="size-4" aria-hidden="true" />
                                    {rotulo}
                                </button>
                            ))}
                        </div>

                        {modo === "papel" ? (
                            <div className="flex flex-col gap-4">
                                <ol className="type-body-small list-decimal space-y-1 pl-5 text-muted-foreground">
                                    <li>Assine numa folha branca com caneta escura (preta ou azul).</li>
                                    <li>Tire uma foto de perto, com boa luz e sem sombra.</li>
                                    <li>Ajuste até sobrar só a tinta.</li>
                                </ol>
                                <Button variant="outline" onClick={() => arquivo.current?.click()} className="self-start">
                                    <Camera aria-hidden="true" />
                                    {foto ? "Escolher outra foto" : "Tirar ou escolher a foto"}
                                </Button>
                                <input ref={arquivo} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => escolherFoto(e.target.files?.[0])} />
                                <div className="grid min-h-40 place-items-center overflow-hidden rounded-2xl border border-border bg-[#f4f3f0] p-4">
                                    {foto ? <canvas ref={telaPapel} className="max-h-60 w-full object-contain" /> : <span className="type-body-small text-neutral-500">A prévia aparece aqui</span>}
                                </div>
                                {foto && (
                                    <label className="flex flex-col gap-1.5">
                                        <span className="type-caption text-muted-foreground">Sobrou sujeira do papel? Diminua. Falhou a tinta? Aumente.</span>
                                        <input type="range" min={0.1} max={0.5} step={0.01} value={sensibilidade} onChange={(e) => setSensibilidade(Number(e.target.value))} />
                                    </label>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col gap-3">
                                <p className="type-body-small text-muted-foreground">Assine com o dedo no quadro abaixo, devagar e grande.</p>
                                <canvas
                                    ref={telaDedo}
                                    width={900}
                                    height={360}
                                    onPointerDown={comecar}
                                    onPointerMove={riscar}
                                    onPointerUp={() => (ultimo.current = null)}
                                    onPointerCancel={() => (ultimo.current = null)}
                                    className="aspect-[5/2] w-full touch-none rounded-2xl border border-border bg-[#f4f3f0]"
                                    aria-label="Quadro para assinar"
                                />
                                <Button variant="ghost" onClick={limpar} className="self-start">
                                    <Eraser aria-hidden="true" />
                                    Apagar e assinar de novo
                                </Button>
                            </div>
                        )}

                        <Button size="lg" onClick={() => setConfirmando(true)} loading={salvando} disabled={!pronto}>
                            Cadastrar assinatura
                        </Button>

                        <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Cadastrar esta assinatura?</AlertDialogTitle>
                                    <AlertDialogDescription>Depois, trocar só pelo suporte.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Voltar</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => void salvar()}>Cadastrar</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                )}
            </main>
        </AppShell>
    )
}
