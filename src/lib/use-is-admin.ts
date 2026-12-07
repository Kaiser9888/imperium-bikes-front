"use client"

import { useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"

import api from "@/lib/api"
import { useUserSync } from "@/lib/UserSyncContext"

/** O que o /api/users/me diz de quem está logado e as telas usam: se é admin e o id no backend. */
type Eu = { admin: boolean; id: string | null }

// Uma consulta por sessão de login, compartilhada entre os componentes
let consulta: { userId: string; promessa: Promise<Eu> } | null = null

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * O backend no Render dorme e leva até ~1 min para acordar: a primeira consulta pode
 * falhar. Tenta de novo algumas vezes e, se ainda falhar, NÃO guarda o "não é admin"
 * (antes guardava e o painel sumia até recarregar a página).
 */
async function buscarEu(): Promise<Eu> {
    for (let tentativa = 0; ; tentativa++) {
        try {
            const r = await api.get<{ admin?: boolean | null; userId?: string | null }>("/api/users/me")
            return { admin: r.data.admin === true, id: r.data.userId ?? null }
        } catch (cause) {
            const status = (cause as { response?: { status?: number } })?.response?.status
            // 401/403 é resposta de verdade (sem login ou sem permissão); o resto é falha de rede ou servidor acordando
            if (status === 401 || status === 403 || tentativa >= 3) throw cause
            await espera(4000 * (tentativa + 1))
        }
    }
}

function consultarEu(userId: string): Promise<Eu> {
    if (consulta?.userId !== userId) {
        const promessa = buscarEu().catch(() => {
            // Esquece a falha: a próxima tela que perguntar tenta de novo
            if (consulta?.promessa === promessa) consulta = null
            return { admin: false, id: null }
        })
        consulta = { userId, promessa }
    }
    return consulta.promessa
}

function useEu(): { eu: Eu | null; carregando: boolean } {
    const { user, isSignedIn } = useUser()
    const { isSynced } = useUserSync()
    const [resultado, setResultado] = useState<{ userId: string; eu: Eu } | null>(null)

    const userId = isSignedIn ? user?.id : undefined
    useEffect(() => {
        if (!userId || !isSynced) return
        let ativo = true
        consultarEu(userId).then((eu) => ativo && setResultado({ userId, eu }))
        return () => {
            ativo = false
        }
    }, [userId, isSynced])

    if (!userId) return { eu: null, carregando: isSignedIn === undefined }
    if (resultado?.userId !== userId) return { eu: null, carregando: true }
    return { eu: resultado.eu, carregando: false }
}

/**
 * true quando o usuário logado tem ROLE_ADMIN no backend (campo `admin` do /api/users/me).
 * Serve só para mostrar ou esconder a interface; quem barra de verdade é o backend.
 */
export function useIsAdmin(): { isAdmin: boolean; carregando: boolean } {
    const { eu, carregando } = useEu()
    return { isAdmin: eu?.admin === true, carregando }
}

/** Id (no backend) de quem está logado, para reconhecer o próprio anúncio. null sem login ou enquanto carrega. */
export function useMeuId(): string | null {
    return useEu().eu?.id ?? null
}
