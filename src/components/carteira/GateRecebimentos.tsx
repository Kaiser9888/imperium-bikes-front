"use client"

import { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth } from "@clerk/nextjs"

import { TopoFocado } from "@/components/layout/topo-focado"
import { Button } from "@/components/ui/button"
import { Loader } from "@/components/ui/loader"
import { useRecebimentos } from "@/hooks/useRecebimentos"
import { AtivarRecebimentos } from "./AtivarRecebimentos"

/**
 * Anunciar só com a conta de recebimentos pronta: o dinheiro da venda precisa ter para onde ir.
 * Exceção: serviço com valor "a partir de", que é combinado direto e não passa pelo site
 * (o servidor confere de novo ao publicar, então escolher preço fixo depois ainda é barrado).
 */
export function GateRecebimentos({ children }: { children: React.ReactNode }) {
    const [estado, conferir] = useRecebimentos()
    const pathname = usePathname()
    const [soVitrine, setSoVitrine] = useState(false)
    const { isLoaded, isSignedIn } = useAuth()

    // Sem conta: antes dava para preencher as 6 etapas e o botão "Publicar" ficava cinza, sem explicação
    if (isLoaded && !isSignedIn) {
        return (
            <>
            <TopoFocado titulo="Novo anúncio" voltarPara="/vendedor" largura="max-w-xl" />
            <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-6">
                <h2 className="type-h1">Entre para anunciar</h2>
                <p className="type-body mt-3 text-muted-foreground">
                    Anunciar é grátis. Entre ou crie sua conta e volte direto para esta etapa.
                </p>
                <Button asChild className="mt-6">
                    <Link href={`/sign-in?redirect_url=${encodeURIComponent(pathname)}`}>Entrar ou criar conta</Link>
                </Button>
            </main>
            </>
        )
    }

    if (estado === "pronto" || estado === "desconhecido" || soVitrine) return children
    if (estado === "carregando") return <Loader className="py-24" />

    const servico = pathname.includes("/servicos")
    return (
        <>
        <TopoFocado titulo="Novo anúncio" voltarPara="/vendedor" largura="max-w-xl" />
        <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-6">
            <h2 className="type-h1">Primeiro, a verificação de vendedor</h2>
            <p className="type-body mt-3 text-muted-foreground">
                Para a segurança de quem compra e de quem vende, todo vendedor passa por uma conferência de identidade
                antes do primeiro anúncio. É grátis e feita uma vez só.
            </p>
            <div className="mt-6">
                <AtivarRecebimentos
                    titulo="Confirme seus dados e onde quer receber"
                    emAnalise={estado === "analise"}
                    onPronto={conferir}
                    texto="Quem confere é o Stripe, nosso parceiro de pagamentos. A Imperium não vê sua conta bancária. Aprovado, você publica, e o dinheiro das vendas vai para a sua conta."
                >
                    {servico && (
                        <button
                            type="button"
                            onClick={() => setSoVitrine(true)}
                            className="type-body-small mt-4 text-primary underline underline-offset-2"
                        >
                            Vou anunciar um serviço com valor a combinar
                        </button>
                    )}
                </AtivarRecebimentos>
            </div>
        </main>
        </>
    )
}
