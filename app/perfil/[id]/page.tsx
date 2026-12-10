"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { UserRound } from "lucide-react"

import Link from "next/link"
import { AppShell } from "@/components/layout/app-shell"
import { PerfilView, PerfilViewSkeleton, type PerfilResumo } from "@/components/perfil/PerfilView"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import api from "@/lib/api"
import { useUserSync } from "@/lib/UserSyncContext"
import { sellerProductService, type ProdutoItem } from "@/services/publish/seller-products.service"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Estado =
    | { status: "loading" }
    | { status: "nao-encontrado" }
    | { status: "error" }
    | { status: "ok"; perfil: PerfilResumo; produtos: ProdutoItem[] }

export default function PerfilPublicoPage() {
    const params = useParams<{ id: string }>()
    const id = params?.id
    const [estado, setEstado] = useState<Estado>({ status: "loading" })
    const router = useRouter()
    const { backendUserId } = useUserSync()

    const carregar = useCallback(async (userId: string) => {
        setEstado({ status: "loading" })
        try {
            const [{ data }, produtos] = await Promise.all([
                api.get(`/api/users/${userId}`),
                // Anúncios falham sozinhos: o perfil continua aparecendo
                sellerProductService.listBySeller(userId).catch(() => []),
            ])
            setEstado({
                status: "ok",
                // O backend já devolve só anúncios ativos; o filtro protege contra mudanças
                produtos: produtos.filter((p) => (p.status ?? "ATIVO") === "ATIVO"),
                perfil: {
                    id: String(data.userId ?? userId),
                    nome: data.fullName || "Usuário",
                    avatarUrl: data.avatarUrl,
                    bio: data.bio,
                    cidade: data.city,
                    estado: data.state,
                    nivel: data.userLevel,
                    membroDesde: data.createdAt,
                    reputacao: data.reputationScore,
                    totalAvaliacoes: data.totalReviews,
                    vendas: data.totalSales ?? null,
                    contaProtegida: Boolean(data.doisFatores),
                    capaUrl: data.capaUrl ?? null,
                    sponsors: data.sponsors ?? [],
                    vendedorVerificado: Boolean(data.vendedorVerificado),
                    criadorVerificado: Boolean(data.criadorVerificado),
                    lojaVerificada: Boolean(data.lojaVerificada),
                    imperador: Boolean(data.imperador),
                    oficial: Boolean(data.oficial),
                    lojaNome: data.lojaNome ?? null,
                },
            })
        } catch (cause) {
            const status = (cause as { response?: { status?: number } })?.response?.status
            setEstado({ status: status === 404 || status === 400 ? "nao-encontrado" : "error" })
        }
    }, [])

    // Id que nem é UUID ("/perfil/abc"): não adianta perguntar ao servidor
    const idInvalido = Boolean(id) && !UUID.test(id!)

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga ao abrir o perfil
        if (id && !idInvalido) void carregar(id)
    }, [id, idInvalido, carregar])

    // O próprio perfil aberto pelo link público mostrava "Denunciar" e "Seguir" para si mesmo
    useEffect(() => {
        if (id && backendUserId === id) router.replace("/perfil")
    }, [id, backendUserId, router])

    return (
        <AppShell busca={false}>
            <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 sm:px-6 lg:pt-10">
                {estado.status === "loading" && !idInvalido && <PerfilViewSkeleton />}

                {(estado.status === "nao-encontrado" || idInvalido) && (
                    <EmptyState
                        icon={UserRound}
                        title="Usuário não encontrado"
                        description="O perfil pode ter sido removido."
                        action={
                            <Button asChild variant="outline">
                                <Link href="/">Voltar ao início</Link>
                            </Button>
                        }
                    />
                )}

                {estado.status === "error" && id && (
                    <ErrorState title="Não foi possível carregar este perfil" onRetry={() => carregar(id)} />
                )}

                {estado.status === "ok" && <PerfilView perfil={estado.perfil} produtos={estado.produtos} />}
            </main>
        </AppShell>
    )
}
