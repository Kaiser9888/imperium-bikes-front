"use client"

import axios from "axios"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { useClerk, useUser } from "@clerk/nextjs"
import { AtSign, Camera, Image as ImageIcon, KeyRound, Lock, MapPin, UserRound } from "lucide-react"
import { toast } from "sonner"

import { AppShell } from "@/components/layout/app-shell"
import { PageHeading } from "@/components/layout/page-heading"
import { sponsorImageUrl } from "@/components/perfil/SponsorBanners"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useConfirmarSaida } from "@/hooks/useConfirmarSaida"
import api from "@/lib/api"
import { diminuirArquivo } from "@/lib/imagem"

const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]
const BIO_MAX = 300

type Form = { nome: string; sobrenome: string; bio: string; cidade: string; uf: string; pais: string }
type Carregado = { form: Form; salvo: Form; nomeOriginal: string; liberaEm: string | null; capaUrl: string | null }
type Estado = { status: "loading" } | { status: "error" } | ({ status: "ok" } & Carregado)

function motivoDaFalha(cause: unknown): string {
    if (axios.isAxiosError(cause)) {
        const data = cause.response?.data as { message?: unknown } | undefined
        if (typeof data?.message === "string") return data.message
        return cause.response ? `Erro ${cause.response.status}` : "Sem resposta do servidor. Tente novamente."
    }
    return cause instanceof Error ? cause.message : "Não foi possível concluir."
}

/** Contas antigas só têm o nome inteiro: a 1ª palavra vira o nome, o resto o sobrenome. */
function separar(nomeCompleto: string): [string, string] {
    const [nome = "", ...resto] = nomeCompleto.trim().split(/\s+/)
    return [nome, resto.join(" ")]
}

const juntar = (f: Pick<Form, "nome" | "sobrenome">) => [f.nome, f.sobrenome].map((p) => p.trim().replace(/\s+/g, " ")).filter(Boolean).join(" ")

const dataBR = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })

/** Bloco da página: título, uma linha de apoio e o conteúdo num cartão. */
function Bloco({ id, titulo, descricao, icone: Icone, children }: { id: string; titulo: string; descricao?: string; icone: typeof UserRound; children: React.ReactNode }) {
    return (
        <section aria-labelledby={id} className="grid gap-4 border-t border-border pt-8 first:border-t-0 first:pt-0 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
            <div>
                <h2 id={id} className="type-h3 flex items-center gap-2 text-foreground">
                    <Icone className="size-5 text-brand" aria-hidden="true" />
                    {titulo}
                </h2>
                {descricao && <p className="type-body-small mt-1.5 text-muted-foreground">{descricao}</p>}
            </div>
            <div className="flex flex-col gap-4">{children}</div>
        </section>
    )
}

export default function EditarPerfilPage() {
    const router = useRouter()
    const { user, isLoaded, isSignedIn } = useUser()
    const { openUserProfile } = useClerk()
    const [estado, setEstado] = useState<Estado>({ status: "loading" })
    const [salvando, setSalvando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const [enviandoFoto, setEnviandoFoto] = useState(false)
    const [enviandoCapa, setEnviandoCapa] = useState(false)
    const fotoInput = useRef<HTMLInputElement>(null)
    const capaInput = useRef<HTMLInputElement>(null)
    const userId = user?.id

    const carregar = useCallback(async () => {
        setEstado({ status: "loading" })
        try {
            // /me, não o perfil público: só ele traz nome/sobrenome separados e a trava de 60 dias
            const { data } = await api.get("/api/users/me")
            const completo: string = data.fullName ?? ""
            const [n, s] = separar(completo)
            const form: Form = {
                nome: data.firstName ?? n,
                sobrenome: data.firstName ? (data.lastName ?? "") : s,
                bio: data.bio ?? "",
                cidade: data.city ?? "",
                uf: data.state ?? "",
                pais: data.country || "Brasil",
            }
            setEstado({
                status: "ok",
                // Mesma limpeza do juntar(): espaço duplo no nome antigo não conta como troca
                nomeOriginal: completo.trim().replace(/\s+/g, " "),
                liberaEm: data.nomeLiberaEm ?? null,
                capaUrl: data.capaUrl ?? null,
                form,
                salvo: form,
            })
        } catch {
            setEstado({ status: "error" })
        }
    }, [])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial ao entrar na conta
        if (userId) void carregar()
    }, [userId, carregar])

    const ok = estado.status === "ok" ? estado : null
    const mudou = ok !== null && JSON.stringify(ok.form) !== JSON.stringify(ok.salvo)
    useConfirmarSaida(mudou && !salvando, "Você mudou o perfil e não salvou. Sair e perder as mudanças?")

    if (isLoaded && !isSignedIn) {
        return (
            <AppShell busca={false}>
                <main className="mx-auto max-w-3xl px-4 py-10">
                    <EmptyState
                        icon={UserRound}
                        title="Entre para editar seu perfil"
                        action={
                            <Button asChild size="lg">
                                <Link href="/sign-in?redirect_url=%2Fperfil%2Feditar">Entrar</Link>
                            </Button>
                        }
                    />
                </main>
            </AppShell>
        )
    }

    const mudar = (campo: keyof Form, valor: string) => setEstado((e) => (e.status === "ok" ? { ...e, form: { ...e.form, [campo]: valor } } : e))
    const nomeMudou = ok ? juntar(ok.form) !== ok.nomeOriginal : false
    const nomeTravado = Boolean(ok?.liberaEm)

    async function salvar(event: React.FormEvent) {
        event.preventDefault()
        if (!ok) return
        setSalvando(true)
        setErro(null)
        try {
            await api.put("/api/users/me", {
                // Nome só vai se mudou: salvar só a bio não pode ligar a trava de 60 dias
                ...(nomeMudou ? { firstName: ok.form.nome.trim(), lastName: ok.form.sobrenome.trim() } : {}),
                bio: ok.form.bio.trim(),
                city: ok.form.cidade.trim(),
                state: ok.form.uf,
                country: ok.form.pais.trim(),
            })
            toast.success("Perfil salvo")
            router.push("/perfil")
        } catch (cause) {
            setErro(motivoDaFalha(cause))
            setSalvando(false)
        }
    }

    async function trocarFoto(event: React.ChangeEvent<HTMLInputElement>) {
        const escolhido = event.target.files?.[0]
        event.target.value = ""
        if (!escolhido || !user) return
        setEnviandoFoto(true)
        try {
            await user.setProfileImage({ file: await diminuirArquivo(escolhido, 800) })
            // A foto do perfil público vem do banco, que só copia a do Clerk no /sync
            await api.post("/api/users/sync").catch(() => {})
            toast.success("Foto trocada")
        } catch {
            toast.error("Não foi possível trocar a foto. Use uma imagem JPG ou PNG de até 10 MB.")
        } finally {
            setEnviandoFoto(false)
        }
    }

    async function trocarCapa(event: React.ChangeEvent<HTMLInputElement>) {
        const escolhido = event.target.files?.[0]
        event.target.value = ""
        if (!escolhido) return
        setEnviandoCapa(true)
        try {
            const file = await diminuirArquivo(escolhido, 2000)
            if (file.size > 5 * 1024 * 1024) {
                toast.error("A capa deve ter no máximo 5 MB.")
                return
            }
            const form = new FormData()
            form.append("file", file)
            // Content-Type indefinido: o navegador define o multipart com o boundary correto
            const { data } = await api.post("/api/files/upload/image", form, { headers: { "Content-Type": undefined } })
            const capaUrl = data?.data?.publicUrl
            if (typeof capaUrl !== "string") throw new Error("upload sem URL")
            await api.put("/api/users/me/capa", { capaUrl })
            setEstado((e) => (e.status === "ok" ? { ...e, capaUrl } : e))
            toast.success("Capa trocada")
        } catch (cause) {
            toast.error(`Não foi possível trocar a capa. ${motivoDaFalha(cause)}`)
        } finally {
            setEnviandoCapa(false)
        }
    }

    return (
        <AppShell busca={false}>
            <main className="mx-auto w-full max-w-4xl px-4 pb-32 pt-3 sm:px-6 lg:pt-6">
                <PageHeading title="Editar perfil" description="O que as pessoas veem quando abrem o seu perfil." back={{ href: "/perfil", label: "Perfil" }} />

                {(!isLoaded || estado.status === "loading") && (
                    <div className="mt-8 flex flex-col gap-4" aria-hidden="true">
                        <Skeleton className="h-40 rounded-2xl" />
                        <Skeleton className="h-12 rounded-xl" />
                        <Skeleton className="h-12 rounded-xl" />
                    </div>
                )}

                {estado.status === "error" && <ErrorState className="mt-8" title="Não foi possível carregar seu perfil" onRetry={carregar} />}

                {ok && user && (
                    <form onSubmit={salvar} className="mt-8 flex flex-col gap-8">
                        {/* 1. Foto e capa: prévia de como fica no perfil */}
                        <Bloco id="b-foto" titulo="Foto e capa" descricao="A capa aparece atrás da foto, no topo do perfil." icone={Camera}>
                            <div className="relative overflow-hidden rounded-2xl border border-border bg-surface">
                                <div className="relative h-32 sm:h-40">
                                    {/* eslint-disable-next-line @next/next/no-img-element -- capa do nosso upload */}
                                    <img
                                        src={ok.capaUrl ? sponsorImageUrl(ok.capaUrl) : "/images/mountain-poster.png"}
                                        alt=""
                                        className={ok.capaUrl ? "size-full object-cover" : "size-full object-cover opacity-50"}
                                    />
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        loading={enviandoCapa}
                                        onClick={() => capaInput.current?.click()}
                                        className="absolute right-3 top-3 border-white/40 bg-black/40 text-white backdrop-blur hover:bg-black/60 hover:text-white"
                                    >
                                        {!enviandoCapa && <ImageIcon aria-hidden="true" />}
                                        {ok.capaUrl ? "Trocar capa" : "Colocar capa"}
                                    </Button>
                                </div>
                                <div className="flex items-center gap-4 px-4 pb-4">
                                    <div className="relative -mt-10 shrink-0">
                                        {/* eslint-disable-next-line @next/next/no-img-element -- foto do Clerk */}
                                        <img src={user.imageUrl} alt="" className="size-20 rounded-full object-cover ring-4 ring-surface" />
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="outline"
                                            loading={enviandoFoto}
                                            onClick={() => fotoInput.current?.click()}
                                            aria-label="Trocar foto de perfil"
                                            className="absolute -bottom-1 -right-1 size-8 rounded-full"
                                        >
                                            {!enviandoFoto && <Camera aria-hidden="true" />}
                                        </Button>
                                    </div>
                                    <p className="type-caption pt-2 text-muted-foreground">Foto: JPG ou PNG até 10 MB. Capa: até 5 MB, de preferência deitada.</p>
                                </div>
                            </div>
                            <input ref={fotoInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={trocarFoto} className="sr-only" tabIndex={-1} aria-hidden="true" />
                            <input ref={capaInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={trocarCapa} className="sr-only" tabIndex={-1} aria-hidden="true" />
                        </Bloco>

                        {/* 2. Nome: igual ao documento, com limite de troca */}
                        <Bloco id="b-nome" titulo="Nome" descricao="Igual ao do seu documento: é o nome que a Stripe confere para pagar suas vendas." icone={UserRound}>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="nome">Nome</Label>
                                    <Input
                                        id="nome"
                                        autoComplete="given-name"
                                        required
                                        maxLength={100}
                                        disabled={nomeTravado}
                                        value={ok.form.nome}
                                        onChange={(e) => mudar("nome", e.target.value)}
                                    />
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="sobrenome">Sobrenome</Label>
                                    <Input
                                        id="sobrenome"
                                        autoComplete="family-name"
                                        maxLength={150}
                                        disabled={nomeTravado}
                                        value={ok.form.sobrenome}
                                        onChange={(e) => mudar("sobrenome", e.target.value)}
                                    />
                                </div>
                            </div>
                            {nomeTravado ? (
                                <p className="type-body-small flex items-start gap-2 rounded-xl bg-surface-muted px-3.5 py-3 text-muted-foreground">
                                    <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                                    <span>
                                        Você trocou o nome há pouco. Poderá trocar de novo a partir de <strong className="text-foreground">{dataBR(ok.liberaEm!)}</strong>. Errou
                                        alguma letra? Fale com o <Link href="/ajuda/contato" className="text-foreground underline">suporte</Link>.
                                    </span>
                                </p>
                            ) : (
                                nomeMudou && (
                                    <p role="status" className="type-body-small rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-3 text-foreground">
                                        Depois de salvar, o nome só pode ser trocado de novo em <strong>60 dias</strong>. Confira se está igual ao documento.
                                    </p>
                                )
                            )}
                        </Bloco>

                        {/* 3. Sobre você */}
                        <Bloco id="b-sobre" titulo="Sobre você" descricao="Bio e cidade aparecem no perfil e nos seus anúncios." icone={MapPin}>
                            <div className="flex flex-col gap-2">
                                <div className="flex items-baseline justify-between">
                                    <Label htmlFor="bio">Bio</Label>
                                    <span className="type-caption tabular-nums text-muted-foreground">
                                        {ok.form.bio.length}/{BIO_MAX}
                                    </span>
                                </div>
                                <Textarea
                                    id="bio"
                                    rows={4}
                                    maxLength={BIO_MAX}
                                    placeholder="Ex.: Pedalo downhill há 5 anos em Petrópolis. Vendo peças que não uso mais."
                                    value={ok.form.bio}
                                    onChange={(e) => mudar("bio", e.target.value)}
                                    aria-describedby="bio-regra"
                                />
                                <p id="bio-regra" className="type-caption text-muted-foreground">
                                    Sem telefone, Pix, WhatsApp ou e-mail: negócios acontecem pelo site. Instagram e links podem.
                                </p>
                            </div>
                            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="cidade">Cidade</Label>
                                    <Input id="cidade" autoComplete="address-level2" maxLength={100} value={ok.form.cidade} onChange={(e) => mudar("cidade", e.target.value)} />
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="uf">Estado</Label>
                                    <select
                                        id="uf"
                                        value={ok.form.uf}
                                        onChange={(e) => mudar("uf", e.target.value)}
                                        className="h-11 w-full rounded-lg border border-border bg-surface px-3 text-base text-foreground outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
                                    >
                                        <option value="">UF</option>
                                        {UFS.map((uf) => (
                                            <option key={uf} value={uf}>
                                                {uf}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="pais">País</Label>
                                <Input id="pais" autoComplete="country-name" maxLength={100} value={ok.form.pais} onChange={(e) => mudar("pais", e.target.value)} />
                            </div>
                        </Bloco>

                        {/* 4. Conta: o que fica com o Clerk (login) */}
                        <Bloco id="b-conta" titulo="Conta" descricao="Dados de entrada. Não aparecem no perfil." icone={KeyRound}>
                            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                                <div className="flex items-center gap-3 px-4 py-3.5">
                                    <AtSign className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <p className="type-caption text-muted-foreground">Nome de usuário</p>
                                        <p className="type-label truncate text-foreground">{user.username ? `@${user.username}` : "Sem nome de usuário"}</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openUserProfile()}
                                    className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-muted"
                                >
                                    <KeyRound className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                    <div className="min-w-0">
                                        <p className="type-caption text-muted-foreground">E-mail, senha e aparelhos conectados</p>
                                        <p className="type-label truncate text-foreground">{user.primaryEmailAddress?.emailAddress ?? "Gerenciar"}</p>
                                    </div>
                                </button>
                            </div>
                        </Bloco>

                        {/* Salvar fixo embaixo */}
                        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background/95 backdrop-blur lg:bottom-0">
                            <div className="mx-auto flex max-w-4xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
                                {erro && (
                                    <p role="alert" className="type-body-small text-destructive sm:mr-auto">
                                        {erro}
                                    </p>
                                )}
                                <div className="flex gap-2">
                                    <Button type="button" variant="outline" className="flex-1 sm:flex-none" asChild>
                                        <Link href="/perfil">Cancelar</Link>
                                    </Button>
                                    <Button type="submit" className="flex-1 sm:flex-none" loading={salvando} disabled={!ok.form.nome.trim()}>
                                        Salvar
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </form>
                )}
            </main>
        </AppShell>
    )
}
