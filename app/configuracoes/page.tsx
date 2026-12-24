"use client"

import Link from "next/link"
import { useSyncExternalStore } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import {
    BadgeCheck,
    Bell,
    ChevronRight,
    Cookie,
    Download,
    FileText,
    KeyRound,
    LifeBuoy,
    Megaphone,
    MessageCircleQuestion,
    Monitor,
    Moon,
    Package,
    ReceiptText,
    ShieldCheck,
    Signature,
    Store,
    Sun,
    Truck,
    UserRound,
    Wallet,
    type LucideIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { toast } from "sonner"

import { AppShell } from "@/components/layout/app-shell"
import { abrirPreferenciasCookies } from "@/components/layout/aviso-cookies"
import { ExcluirConta } from "@/components/configuracoes/excluir-conta"
import { SegurancaConta } from "@/components/configuracoes/seguranca-conta"
import { InstalarApp } from "@/components/layout/instalar-app"
import { PageHeading } from "@/components/layout/page-heading"
import { AvisosNoCelular } from "@/components/notificacoes/avisos-no-celular"
import { Button } from "@/components/ui/button"
import { RadioCard } from "@/components/ui/radio-group"
import api from "@/lib/api"
import { ETIQUETA_AUTOMATICA } from "@/lib/etiqueta"
import { limparAparelho } from "@/lib/sair"

const TEMAS: { value: string; label: string; icon: LucideIcon }[] = [
    { value: "light", label: "Claro", icon: Sun },
    { value: "dark", label: "Escuro", icon: Moon },
    { value: "system", label: "Automático", icon: Monitor },
]

/** Linha da lista: link para outra tela ou ação (onClick). */
type Linha = { label: string; icon: LucideIcon; href?: string; onClick?: () => void }

const VENDAS: Linha[] = [
    { href: "/carteira", label: "Carteira e recebimentos", icon: Wallet },
    { href: "/vendedor", label: "Meus anúncios", icon: Store },
    ...(ETIQUETA_AUTOMATICA ? [{ href: "/configuracoes/endereco-envio", label: "Endereço de envio", icon: Truck }] : []),
    { href: "/pedidos", label: "Minhas compras e vendas", icon: Package },
]

const AJUDA: Linha[] = [
    { href: "/ajuda", label: "Central de ajuda", icon: LifeBuoy },
    { href: "/ajuda/contato", label: "Falar com o suporte", icon: MessageCircleQuestion },
    { href: "/protecao", label: "Proteção Imperium", icon: ShieldCheck },
    { href: "/termos", label: "Termos de uso", icon: FileText },
    { href: "/privacidade", label: "Política de privacidade", icon: FileText },
    { href: "/reembolso", label: "Política de reembolso", icon: ReceiptText },
    { label: "Preferências de cookies", icon: Cookie, onClick: abrirPreferenciasCookies },
]

const semAssinatura = () => () => {}

/** LGPD: baixa um arquivo com tudo o que a pessoa tem no site. */
async function baixarMeusDados() {
    const aviso = toast.loading("Preparando seus dados...")
    try {
        const { data } = await api.get("/api/users/me/exportar", { responseType: "blob", timeout: 60_000 })
        const url = URL.createObjectURL(data as Blob)
        const a = document.createElement("a")
        a.href = url
        a.download = "meus-dados-imperium.json"
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
        toast.success("Arquivo baixado", { id: aviso })
    } catch {
        toast.error("Não foi possível gerar o arquivo. Tente de novo.", { id: aviso })
    }
}

function Grupo({ id, titulo, children }: { id: string; titulo: string; children: React.ReactNode }) {
    return (
        <section aria-labelledby={id} className="mt-10 scroll-mt-24">
            <h2 id={id} className="type-h3 text-foreground">
                {titulo}
            </h2>
            {children}
        </section>
    )
}

function Lista({ linhas }: { linhas: Linha[] }) {
    const classe = "type-label flex h-14 w-full cursor-pointer items-center gap-3 px-4 text-left text-foreground hover:bg-surface-muted"
    return (
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {linhas.map(({ href, label, icon: Icon, onClick }) => {
                const miolo = (
                    <>
                        <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
                        <span className="flex-1">{label}</span>
                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </>
                )
                return (
                    <li key={label}>
                        {href ? (
                            <Link href={href} className={classe}>
                                {miolo}
                            </Link>
                        ) : (
                            <button type="button" onClick={onClick} className={classe}>
                                {miolo}
                            </button>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}

export default function ConfiguracoesPage() {
    const { theme, setTheme } = useTheme()
    const { isSignedIn, isLoaded } = useUser()
    const { signOut, openUserProfile } = useClerk()
    // O tema só é conhecido no navegador; no servidor nenhuma opção vem marcada
    const noNavegador = useSyncExternalStore(semAssinatura, () => true, () => false)

    const conta: Linha[] = [
        { href: "/perfil/editar", label: "Editar perfil", icon: UserRound },
        { label: "E-mail, senha e aparelhos", icon: KeyRound, onClick: () => openUserProfile() },
        { href: "/configuracoes/selos", label: "Selos de verificado", icon: BadgeCheck },
        { href: "/configuracoes/patrocinadores", label: "Patrocinadores", icon: Megaphone },
        { href: "/configuracoes/assinatura", label: "Assinatura das cartas", icon: Signature },
        { label: "Baixar meus dados", icon: Download, onClick: () => void baixarMeusDados() },
    ]

    return (
        <AppShell>
            <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-4 sm:px-6">
                <PageHeading title="Configurações" back={{ href: "/perfil", label: "Perfil" }} />

                {isLoaded && !isSignedIn && (
                    <div className="mt-8 flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4">
                        <p className="type-label text-foreground">Entre para ver sua conta</p>
                        <Button asChild>
                            <Link href="/sign-in?redirect_url=%2Fconfiguracoes">Entrar</Link>
                        </Button>
                    </div>
                )}

                {isSignedIn && (
                    <>
                        <Grupo id="conta-title" titulo="Conta">
                            <Lista linhas={conta} />
                        </Grupo>

                        <Grupo id="vendas-title" titulo="Vendas e recebimentos">
                            <Lista linhas={VENDAS} />
                        </Grupo>

                        <Grupo id="avisos-title" titulo="Notificações">
                            <Lista linhas={[{ href: "/notificacoes", label: "Ver notificações", icon: Bell }]} />
                            <div className="mt-3 [&>section]:mb-0">
                                <AvisosNoCelular />
                            </div>
                        </Grupo>

                        <SegurancaConta />
                    </>
                )}

                <Grupo id="tema-title" titulo="Aparência">
                    <div role="radiogroup" aria-labelledby="tema-title" className="mt-4 grid gap-3 sm:grid-cols-3">
                        {TEMAS.map(({ value, label, icon: Icon }) => (
                            <RadioCard key={value} name="tema" value={value} checked={noNavegador && theme === value} onChange={() => setTheme(value)}>
                                <span className="flex items-center gap-2.5">
                                    <Icon className="size-5" aria-hidden="true" />
                                    {label}
                                </span>
                            </RadioCard>
                        ))}
                    </div>
                </Grupo>

                <InstalarApp />

                <Grupo id="ajuda-title" titulo="Ajuda e legal">
                    <Lista linhas={AJUDA} />
                </Grupo>

                {isSignedIn && (
                    <>
                        <Button variant="outline" className="mt-10 h-12 w-full" onClick={() => limparAparelho().then(() => signOut({ redirectUrl: "/" }))}>
                            Sair da conta
                        </Button>
                        <ExcluirConta />
                    </>
                )}
            </main>
        </AppShell>
    )
}
