"use client"

import { useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { useRouter } from "next/navigation"
import { MessageCircle } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { iniciarConversa } from "@/lib/stream"

/** Abre (ou cria) a conversa com o dono do perfil. Sem login, vai para o Entrar e volta. */
export function MensagemButton({ userId, className }: { userId: string; className?: string }) {
    const { isSignedIn, getToken } = useAuth()
    const router = useRouter()
    const [abrindo, setAbrindo] = useState(false)

    async function abrir() {
        if (!isSignedIn) {
            router.push(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`)
            return
        }
        setAbrindo(true)
        try {
            router.push(`/chat/${await iniciarConversa(userId, undefined, getToken)}`)
        } catch (cause) {
            toast.error(cause instanceof Error ? cause.message : "Não foi possível abrir a conversa.")
            setAbrindo(false)
        }
    }

    return (
        <Button type="button" variant="outline" onClick={abrir} loading={abrindo} className={className}>
            {!abrindo && <MessageCircle aria-hidden="true" />}
            Mensagem
        </Button>
    )
}
