"use client"

import { useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import { BellRing, X } from "lucide-react"
import { useUser } from "@clerk/nextjs"

import { useCookiesSemResposta } from "@/components/layout/aviso-cookies"
import { Button } from "@/components/ui/button"
import api from "@/lib/api"
import { mensagemDaApi } from "@/services/tournamentService"

type Estado = "carregando" | "sem-suporte" | "iphone-instalar" | "servidor-desligado" | "bloqueado" | "desligado" | "ligado"

function chaveEmBytes(base64url: string): Uint8Array<ArrayBuffer> {
    const base64 = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
    const bruto = atob(base64)
    const bytes = new Uint8Array(new ArrayBuffer(bruto.length))
    for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i)
    return bytes
}

function ehIphone() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}

function instalado() {
    return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

const ADIADO_ATE = "imperium:convite-avisos-ate"
const DIAS_ADIADO = 7

function adiado() {
    try {
        return Number(localStorage.getItem(ADIADO_ATE) ?? 0) > Date.now()
    } catch {
        return false
    }
}

/**
 * Convite que aparece em qualquer página, uns segundos depois de entrar, para quem ainda não ligou os
 * avisos. "Agora não" esconde por 7 dias. Nas páginas que já têm o cartão fixo ele não aparece.
 */
export function ConviteAvisosNoCelular() {
    const pathname = usePathname()
    const [pronto, setPronto] = useState(false)
    // Um aviso flutuante por vez: empilhados, cobriam o fim da página (ex.: o ⋮ do último anúncio)
    const esperandoCookies = useCookiesSemResposta()
    useEffect(() => {
        const t = setTimeout(() => setPronto(!adiado()), 4000)
        return () => clearTimeout(t)
    }, [])
    if (!pronto || esperandoCookies || pathname === "/notificacoes" || pathname === "/pedidos" || pathname.startsWith("/admin")) return null
    return <AvisosNoCelular convite onFechar={() => setPronto(false)} />
}

/**
 * Liga os avisos do Imperium neste aparelho (pagamento, venda, entrega, mensagens, torneios, vídeos...).
 * No iPhone só funciona com o site adicionado à Tela de Início e aberto por lá (regra da Apple, iOS 16.4+).
 */
export function AvisosNoCelular({ convite = false, onFechar }: { convite?: boolean; onFechar?: () => void }) {
    const { isSignedIn } = useUser()
    const [estado, setEstado] = useState<Estado>("carregando")
    const [chave, setChave] = useState("")
    const [ocupado, setOcupado] = useState(false)
    const [mensagem, setMensagem] = useState<string | null>(null)

    useEffect(() => {
        if (!isSignedIn) return
        let ativo = true
        void (async () => {
            const suporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
            if (!suporta) {
                if (ativo) setEstado(ehIphone() && !instalado() ? "iphone-instalar" : "sem-suporte")
                return
            }
            try {
                const { data } = await api.get<{ chave: string }>("/api/celular/chave")
                if (!ativo) return
                if (!data.chave) return setEstado("servidor-desligado")
                setChave(data.chave)
                if (Notification.permission === "denied") return setEstado("bloqueado")
                const registro = await navigator.serviceWorker.getRegistration("/")
                const inscricao = await registro?.pushManager.getSubscription()
                if (!ativo) return
                if (inscricao && Notification.permission === "granted") {
                    // Reenvia: se o servidor perdeu o aparelho (ou a conta mudou), volta a valer
                    await api.post("/api/celular/inscrever", inscricao.toJSON()).catch(() => {})
                    setEstado("ligado")
                } else {
                    setEstado("desligado")
                }
            } catch {
                if (ativo) setEstado("servidor-desligado")
            }
        })()
        return () => {
            ativo = false
        }
    }, [isSignedIn])

    async function ligar() {
        setOcupado(true)
        setMensagem(null)
        try {
            const permissao = await Notification.requestPermission()
            if (permissao !== "granted") {
                setEstado(permissao === "denied" ? "bloqueado" : "desligado")
                return
            }
            const registro = await navigator.serviceWorker.register("/sw.js", { scope: "/" })
            await navigator.serviceWorker.ready
            const inscricao =
                (await registro.pushManager.getSubscription()) ??
                (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chave) }))
            await api.post("/api/celular/inscrever", inscricao.toJSON())
            const { data } = await api.post<{ aparelhos: number }>("/api/celular/testar")
            setEstado("ligado")
            setMensagem(data.aparelhos > 0 ? "Pronto. Mandamos um aviso de teste para este aparelho." : "Ligado, mas o aviso de teste não chegou. Tente de novo em instantes.")
            if (convite) setTimeout(() => onFechar?.(), 5000)
        } catch (cause) {
            setMensagem(mensagemDaApi(cause, "Não foi possível ligar os avisos neste aparelho."))
        } finally {
            setOcupado(false)
        }
    }

    async function desligar() {
        setOcupado(true)
        setMensagem(null)
        try {
            const registro = await navigator.serviceWorker.getRegistration("/")
            const inscricao = await registro?.pushManager.getSubscription()
            if (inscricao) {
                await api.post("/api/celular/cancelar", { endpoint: inscricao.endpoint }).catch(() => {})
                await inscricao.unsubscribe()
            }
            setEstado("desligado")
        } finally {
            setOcupado(false)
        }
    }

    if (!isSignedIn || estado === "carregando" || estado === "servidor-desligado" || estado === "sem-suporte") return null
    // O convite só aparece para quem ainda pode ligar; depois de ligar mostra o "Pronto" e some
    if (convite && estado !== "desligado" && estado !== "iphone-instalar" && !(estado === "ligado" && mensagem)) return null

    function agoraNao() {
        try {
            localStorage.setItem(ADIADO_ATE, String(Date.now() + DIAS_ADIADO * 86_400_000))
        } catch {}
        onFechar?.()
    }

    const texto: Record<Exclude<Estado, "carregando" | "servidor-desligado" | "sem-suporte">, string> = {
        "iphone-instalar": "No iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início. Abra o Imperium pelo ícone e ligue os avisos em Notificações.",
        bloqueado: "Os avisos estão bloqueados para este site. Libere nas configurações do navegador (Notificações) e volte aqui.",
        desligado: "Mensagens, vendas, pagamentos, entregas, torneios e vídeos novos chegam no seu celular, mesmo com o site fechado.",
        ligado: "Os avisos do Imperium chegam neste aparelho.",
    }

    return (
        <section
            className={
                convite
                    ? "fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-lg sm:left-auto sm:right-4 sm:w-96 lg:bottom-4"
                    : "mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center"
            }
            aria-label="Avisos no celular"
        >
            {convite && (
                <button type="button" onClick={agoraNao} className="absolute right-2 top-2 rounded-md p-1.5 text-muted-foreground hover:bg-surface-muted" aria-label="Fechar">
                    <X className="size-4" aria-hidden />
                </button>
            )}
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <BellRing className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
                <p className="type-label pr-6 text-foreground">{convite ? "Receba os avisos no celular" : "Avisos no celular"}</p>
                <p className="type-body-small mt-0.5 text-muted-foreground">{texto[estado]}</p>
                {mensagem && <p className="type-caption mt-1.5 text-foreground" role="status">{mensagem}</p>}
            </div>
            {estado === "desligado" && (
                <div className="flex gap-2">
                    <Button onClick={ligar} loading={ocupado} size="sm">Ligar avisos</Button>
                    {convite && <Button onClick={agoraNao} size="sm" variant="ghost">Agora não</Button>}
                </div>
            )}
            {estado === "ligado" && !convite && (
                <Button onClick={desligar} loading={ocupado} size="sm" variant="outline">Desligar</Button>
            )}
        </section>
    )
}
