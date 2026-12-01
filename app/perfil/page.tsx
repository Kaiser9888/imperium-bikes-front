"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { useUser } from "@clerk/nextjs"
import { Pencil, Store, UserRound } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { PerfilView, PerfilViewSkeleton, type PerfilResumo } from "@/components/perfil/PerfilView"
import type { Sponsor } from "@/components/perfil/SponsorBanners"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import api from "@/lib/api"
import { sellerProductService, type ProdutoItem } from "@/services/publish/seller-products.service"

type Perfil = { fullName: string; bio: string; city: string; state: string; country: string }
/** Dados do backend que o perfil só exibe (não são editados aqui). */
type Extras = {
    id: string
    nivel?: string
    membroDesde?: string
    reputacao?: number
    totalAvaliacoes?: number
    contaProtegida?: boolean
    congelada?: boolean
    capaUrl?: string | null
    sponsors: Sponsor[]
    vendedorVerificado?: boolean
    criadorVerificado?: boolean
    lojaVerificada?: boolean
    imperador?: boolean
    oficial?: boolean
    lojaNome?: string | null
}
type Carregado = { status: "ok"; perfil: Perfil; extras: Extras; produtos: ProdutoItem[] }
type Estado = { status: "loading" } | { status: "error" } | Carregado

/** Junta os dados editáveis, os do backend e os do Clerk (foto e @usuário). */
function resumo(
    { perfil, extras }: Carregado,
    user: { imageUrl: string; fullName: string | null; username: string | null },
): PerfilResumo {
    return {
        ...extras,
        nome: perfil.fullName || user.fullName || user.username || "Seu perfil",
        username: user.username,
        avatarUrl: user.imageUrl,
        bio: perfil.bio,
        cidade: perfil.city,
        estado: perfil.state,
    }
}

export default function PerfilPage() {
    const { user, isSignedIn, isLoaded } = useUser()
    const userId = user?.id
    const [estado, setEstado] = useState<Estado>({ status: "loading" })
    const carregar = useCallback(async () => {
        setEstado({ status: "loading" })
        try {
            const sync = await api.post("/api/users/sync")
            const { data } = await api.get(`/api/users/${sync.data.id}`)
            // Anúncios em try separado: se falharem, o perfil continua aparecendo
            const produtos = await sellerProductService.listMine().catch(() => [])
            setEstado({
                status: "ok",
                produtos,
                extras: {
                    id: String(sync.data.id),
                    nivel: data.userLevel,
                    membroDesde: data.createdAt,
                    reputacao: data.reputationScore,
                    totalAvaliacoes: data.totalReviews,
                    contaProtegida: Boolean(data.doisFatores),
                    congelada: Boolean(data.congelada),
                    capaUrl: data.capaUrl ?? null,
                    sponsors: data.sponsors ?? [],
                    vendedorVerificado: Boolean(data.vendedorVerificado),
                    criadorVerificado: Boolean(data.criadorVerificado),
                    lojaVerificada: Boolean(data.lojaVerificada),
                    imperador: Boolean(data.imperador),
                    oficial: Boolean(data.oficial),
                    lojaNome: data.lojaNome ?? null,
                },
                perfil: {
                    fullName: data.fullName ?? "",
                    bio: data.bio ?? "",
                    city: data.city ?? "",
                    state: data.state ?? "",
                    country: data.country ?? "Brasil",
                },
            })
        } catch {
            setEstado({ status: "error" })
        }
    }, [])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial ao entrar na conta
        if (userId) void carregar()
    }, [userId, carregar])

    if (isLoaded && !isSignedIn) {
        return (
            <AppShell busca={false}>
                <main className="mx-auto max-w-3xl px-4 py-10">
                    <EmptyState
                        icon={UserRound}
                        title="Entre para ver seu perfil"
                        description="Seu perfil reúne seus dados, anúncios, eventos e vídeos."
                        action={
                            <Button asChild size="lg">
                                <Link href="/sign-in?redirect_url=%2Fperfil">Entrar</Link>
                            </Button>
                        }
                    />
                </main>
            </AppShell>
        )
    }

    return (
        <AppShell busca={false}>
            <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 lg:pt-10">
                {(!isLoaded || estado.status === "loading") && <PerfilViewSkeleton />}

                {isLoaded && estado.status === "error" && (
                    <ErrorState title="Não foi possível carregar seu perfil" onRetry={carregar} />
                )}

                {isLoaded && user && estado.status === "ok" && (
                    <PerfilView
                        dono
                        perfil={resumo(estado, user)}
                        produtos={estado.produtos}
                        acoes={
                            <>
                                <Button asChild variant="outline">
                                    <Link href="/perfil/editar">
                                        <Pencil aria-hidden="true" />
                                        Editar perfil
                                    </Link>
                                </Button>
                                <Button asChild variant="outline">
                                    <Link href="/vendedor">
                                        <Store aria-hidden="true" />
                                        Meus anúncios
                                    </Link>
                                </Button>
                            </>
                        }
                    />
                )}
            </main>

        </AppShell>
    )
}
