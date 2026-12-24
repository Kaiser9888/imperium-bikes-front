"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useAuth, useClerk, useUser } from "@clerk/nextjs"
import {
    CircleDollarSign,
    Clapperboard,
    Heart,
    LifeBuoy,
    Lightbulb,
    LayoutGrid,
    LogOut,
    Megaphone,
    MessageCircle,
    PlusCircle,
    Settings,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Store,
    Trophy,
    Bell,
    Package,
    Receipt,
    User,
    Wallet,
    type LucideIcon,
    GalleryVerticalEnd,
} from "lucide-react"

import { OrcaMark } from "@/components/layout/logo"
import { rotuloContador, useContadores } from "@/hooks/useContadores"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { ANUNCIOS_ABERTOS } from "@/lib/anuncios"
import { isRouteActive } from "@/lib/navigation"
import { limparAparelho } from "@/lib/sair"
import { useFavoritos } from "@/lib/use-favoritos"
import { useIsAdmin } from "@/lib/use-is-admin"
import { cn } from "@/lib/utils"

type MenuDrawerProps = { open: boolean; onOpenChange: (open: boolean) => void }
/** `conta`: só faz sentido logado; some do menu de quem ainda não entrou. */
type MenuItem = { icon: LucideIcon; label: string; href: string; conta?: boolean }
type MenuSection = { title: string; items: MenuItem[] }

// Somente rotas que existem no app. Perfil fica no topo (cartão do usuário), não repete aqui.
const menuSections: MenuSection[] = [
    {
        title: "Minha conta",
        items: [
            { icon: MessageCircle, label: "Mensagens", href: "/chat", conta: true },
            { icon: Bell, label: "Notificações", href: "/notificacoes", conta: true },
            { icon: Package, label: "Minhas compras", href: "/pedidos", conta: true },
        ],
    },
    {
        title: "Comprar",
        items: [
            { icon: ShoppingBag, label: "Produtos", href: "/produtos" },
            { icon: LayoutGrid, label: "Categorias", href: "/modalidades" },
            { icon: Heart, label: "Favoritos", href: "/favoritos" },
            { icon: ShoppingCart, label: "Carrinho", href: "/carrinho" },
        ],
    },
    {
        // Tudo de anunciar (publicar, rascunhos, gerenciar) fica dentro da Central
        title: "Vender",
        items: [
            { icon: Store, label: "Meus anúncios", href: "/vendedor" },
            { icon: Receipt, label: "Minhas vendas", href: "/vendedor/vendas", conta: true },
            { icon: Wallet, label: "Carteira", href: "/carteira", conta: true },
            ...(ANUNCIOS_ABERTOS ? [{ icon: Megaphone, label: "Anunciar nos vídeos", href: "/anunciar", conta: true }] : []),
        ],
    },
    {
        title: "Eventos e vídeos",
        items: [
            { icon: Trophy, label: "Eventos", href: "/torneios" },
            { icon: PlusCircle, label: "Criar evento", href: "/torneios/criar" },
            { icon: GalleryVerticalEnd, label: "Cartas do pódio", href: "/cartas" },
            { icon: Clapperboard, label: "Vídeos", href: "/videos" },
            ...(ANUNCIOS_ABERTOS ? [{ icon: CircleDollarSign, label: "Monetização", href: "/videos/monetizacao", conta: true }] : []),
        ],
    },
    {
        title: "Ajuda",
        items: [
            { icon: LifeBuoy, label: "Central de Ajuda", href: "/ajuda" },
            { icon: Lightbulb, label: "Sugerir uma ideia", href: "/ajuda/contato?assunto=IDEIA" },
            { icon: Settings, label: "Configurações", href: "/configuracoes" },
        ],
    },
]

// Só aparece para quem tem ROLE_ADMIN no backend
const secaoAdmin: MenuSection = {
    title: "Administração",
    items: [{ icon: ShieldCheck, label: "Painel admin", href: "/admin" }],
}

export function MenuDrawer({ open, onOpenChange }: MenuDrawerProps) {
    const { isSignedIn } = useAuth()
    const { signOut } = useClerk()
    const { isAdmin } = useIsAdmin()
    const pathname = usePathname()
    const close = () => onOpenChange(false)
    const contadores = useContadores()
    const naoLidas: Record<string, number> = { "/chat": contadores.mensagens, "/notificacoes": contadores.notificacoes }
    const totalFavoritos = useFavoritos().length

    const secoes = (isAdmin ? [...menuSections, secaoAdmin] : menuSections)
        .map((section) => ({ ...section, items: section.items.filter((item) => isSignedIn || !item.conta) }))
        .filter((section) => section.items.length > 0)
    const todosOsLinks = secoes.flatMap((section) => section.items.map((item) => item.href))

    // Entre /torneios e /torneios/criar, só o link mais específico fica marcado
    // e o fluxo de publicação (/publicar/...) conta como Meus anúncios
    const rota = isRouteActive(pathname, "/publicar") ? "/vendedor" : pathname
    const ativo = todosOsLinks
        .filter((href) => isRouteActive(rota, href))
        .sort((a, b) => b.length - a.length)[0]

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="right" className="flex w-[min(90vw,22.5rem)] flex-col gap-0 border-l-0 bg-surface p-0 sm:max-w-none">
                <div className="flex items-center gap-2.5 px-6 pb-5 pt-6">
                    <OrcaMark className="h-8" />
                    {/* text-primary: o text-foreground do SheetTitle apagava o vermelho da marca */}
                    <SheetTitle className="brand-name text-lg text-primary">Imperium Bikes</SheetTitle>
                    <SheetDescription className="sr-only">Menu principal</SheetDescription>
                </div>

                <ProfileBar onNavigate={close} />

                <nav aria-label="Menu principal" className="flex-1 overflow-y-auto px-3 py-4">
                    {secoes.map((section) => (
                        <section key={section.title} className="mb-5 last:mb-0">
                            <h3 className="type-caption px-3 pb-1 font-semibold text-muted-foreground">{section.title}</h3>
                            <ul>
                                {section.items.map(({ icon: Icon, label, href }) => {
                                    const selected = href === ativo
                                    const n = naoLidas[href] ?? 0
                                    return (
                                        <li key={href}>
                                            <Link
                                                href={href}
                                                onClick={close}
                                                aria-current={selected ? "page" : undefined}
                                                className={cn(
                                                    "type-label flex h-11 items-center gap-3 rounded-lg px-3 transition-colors",
                                                    selected
                                                        ? "bg-primary/10 text-primary"
                                                        : "text-foreground hover:bg-surface-muted",
                                                )}
                                            >
                                                <Icon
                                                    className={cn("size-5", !selected && "text-muted-foreground")}
                                                    strokeWidth={1.9}
                                                    aria-hidden="true"
                                                />
                                                {label}
                                                {n > 0 && (
                                                    <span className="type-caption ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 font-bold text-accent-foreground">
                                                        {rotuloContador(n)}
                                                        <span className="sr-only"> não lidas</span>
                                                    </span>
                                                )}
                                                {href === "/favoritos" && totalFavoritos > 0 && (
                                                    <span className="type-caption ml-auto tabular-nums text-muted-foreground">
                                                        {totalFavoritos}
                                                        <span className="sr-only"> salvos</span>
                                                    </span>
                                                )}
                                            </Link>
                                        </li>
                                    )
                                })}
                            </ul>
                        </section>
                    ))}
                </nav>

                {isSignedIn && (
                    <div className="border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                        <Button
                            variant="ghost"
                            className="w-full justify-start gap-3 px-3 text-muted-foreground"
                            onClick={() => {
                                close()
                                void limparAparelho().then(() => signOut({ redirectUrl: "/" }))
                            }}
                        >
                            <LogOut className="size-5" aria-hidden="true" />
                            Sair da conta
                        </Button>
                    </div>
                )}
            </SheetContent>
        </Sheet>
    )
}

function ProfileBar({ onNavigate }: { onNavigate: () => void }) {
    const { user } = useUser()
    const { isSignedIn } = useAuth()
    // Depois de entrar, a pessoa volta para a página em que estava
    const volta = `?redirect_url=${encodeURIComponent(usePathname())}`

    if (!isSignedIn) {
        return (
            <div className="border-y border-border bg-surface-secondary px-6 py-5">
                <p className="type-label text-foreground">Entre na sua conta</p>
                <p className="type-body-small mt-0.5 text-muted-foreground">
                    Para se inscrever em eventos, comprar e vender.
                </p>
                <div className="mt-4 flex gap-2">
                    <Button asChild className="flex-1" onClick={onNavigate}><Link href={`/sign-in${volta}`}>
                            Entrar
                        </Link></Button>
                    <Button asChild variant="outline" className="flex-1" onClick={onNavigate}><Link href={`/sign-up${volta}`}>
                            Cadastrar
                        </Link></Button>
                </div>
            </div>
        )
    }

    const nome = user?.fullName ?? user?.username
    return (
        <Link
            href="/perfil"
            onClick={onNavigate}
            className="flex items-center gap-3 border-y border-border bg-surface-secondary px-6 py-4 transition-colors hover:bg-surface-muted"
        >
            <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary text-primary-foreground">
                {user?.imageUrl ? (
                    <img src={user.imageUrl} alt="" className="size-full object-cover" />
                ) : (
                    <User className="size-5" aria-hidden="true" />
                )}
            </span>
            <span className="flex min-w-0 flex-col">
                {nome && <span className="type-label truncate text-foreground">{nome}</span>}
                <span className="type-body-small truncate text-muted-foreground">Ver perfil</span>
            </span>
        </Link>
    )
}

export default MenuDrawer
