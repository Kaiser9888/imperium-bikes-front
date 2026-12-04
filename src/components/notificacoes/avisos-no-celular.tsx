"use client"

import { useEffect, useState } from "react"
import { BellRing } from "lucide-react"
import { useUser } from "@clerk/nextjs"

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

/**
 * Liga os avisos do Imperium neste aparelho (prazo de pagamento, venda, entrega...). No iPhone só funciona
 * com o site adicionado à Tela de Início e aberto por lá (regra da Apple, iOS 16.4+).
 */
export function AvisosNoCelular() {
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

    const texto: Record<Exclude<Estado, "carregando" | "servidor-desligado" | "sem-suporte">, string> = {
        "iphone-instalar": "No iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início. Abra o Imperium pelo ícone e volte aqui para ligar os avisos.",
        bloqueado: "Os avisos estão bloqueados para este site. Libere nas configurações do navegador (Notificações) e volte aqui.",
        desligado: "Receba no celular os avisos de pagamento, entrega e prazo de disputa, mesmo com o site fechado.",
        ligado: "Os avisos do Imperium chegam neste aparelho.",
    }

    return (
        <section className="mb-4 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <BellRing className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
                <p className="type-label text-foreground">Avisos no celular</p>
                <p className="type-body-small mt-0.5 text-muted-foreground">{texto[estado]}</p>
                {mensagem && <p className="type-caption mt-1.5 text-foreground" role="status">{mensagem}</p>}
            </div>
            {estado === "desligado" && (
                <Button onClick={ligar} loading={ocupado} size="sm">Ligar avisos</Button>
            )}
            {estado === "ligado" && (
                <Button onClick={desligar} loading={ocupado} size="sm" variant="outline">Desligar</Button>
            )}
        </section>
    )
}
