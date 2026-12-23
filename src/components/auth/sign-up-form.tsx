"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useSignUp } from "@clerk/nextjs"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { campoDoErro, mensagemDeErro } from "@/lib/auth"
import { BotaoGoogle, CAMPO_AUTH, CampoSenha, ReenviarCodigo } from "@/components/auth/campos"

/** completar: o que o Clerk exige e ainda falta (nome de usuário e, vindo do Google, às vezes o sobrenome) */
type Etapa = "dados" | "completar" | "codigo"

/** campo: id do campo errado; null = o erro não é de um campo só e aparece junto do botão. */
type Erro = { texto: string; campo: string | null }

/** O Clerk exige nome e sobrenome; sem os dois a conta travava depois do código. */
function separarNome(completo: string) {
    const [firstName, ...resto] = completo.trim().split(/\s+/)
    return { firstName, lastName: resto.join(" ") }
}

export function SignUpForm({ redirectTo }: { redirectTo: string }) {
    const { signUp, fetchStatus } = useSignUp()
    const router = useRouter()
    const [etapa, setEtapa] = useState<Etapa>("dados")
    const [nome, setNome] = useState("")
    const [email, setEmail] = useState("")
    const [password, setPassword] = useState("")
    const [username, setUsername] = useState("")
    const [codigo, setCodigo] = useState("")
    // Aceite dos Termos e da Política, obrigatório antes de criar a conta
    const [aceite, setAceite] = useState(false)
    const [erro, setErro] = useState<Erro | null>(null)
    const [enviando, setEnviando] = useState(false)

    // Volta do Google com conta nova que ainda precisa de algum dado (continueSignUpUrl do /sso-callback)
    const comecou = signUp.status === "missing_requirements"
    const faltaUsuario = comecou && signUp.missingFields.includes("username")
    const faltaNome = comecou && (signUp.missingFields.includes("first_name") || signUp.missingFields.includes("last_name"))
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- segue o estado do cadastro no Clerk
        if (faltaUsuario || faltaNome) setEtapa("completar")
    }, [faltaUsuario, faltaNome])

    // O botão fica sempre ativo: um botão apagado parece quebrado para quem chega
    function faltando(): Erro | null {
        const falta = (campo: string, texto: string): Erro => ({ campo, texto })
        if (etapa === "dados") {
            if (!separarNome(nome).lastName) return falta("nome", "Informe seu nome e sobrenome.")
            if (!email.trim()) return falta("email", "Informe seu e-mail.")
            if (!/^\S+@\S+\.\S+$/.test(email.trim())) return falta("email", "Este e-mail parece incompleto. Exemplo: nome@gmail.com")
            if (password.length < 8) return falta("password", "A senha precisa ter pelo menos 8 caracteres.")
            if (!aceite) return falta("aceite", "Para criar a conta, marque que aceita os Termos de Uso e a Política de Privacidade.")
            return null
        }
        if (etapa === "completar") {
            if (faltaNome && !separarNome(nome).lastName) return falta("nome", "Informe seu nome e sobrenome.")
            return faltaUsuario && username.trim().length < 4 ? falta("username", "Escolha um nome de usuário com pelo menos 4 caracteres.") : null
        }
        return codigo.trim() ? null : falta("codigo", "Digite o código que enviamos para o seu e-mail.")
    }

    function mostrarErro(novo: Erro | null) {
        // Leva até o campo errado (no celular podia estar fora da tela); se ele não é desta etapa, o erro vai junto do botão
        const campo = novo?.campo ? document.getElementById(novo.campo) : null
        setErro(novo && { texto: novo.texto, campo: campo ? novo.campo : null })
        campo?.focus()
    }

    /** Campo em vermelho e ligado à mensagem, também para leitor de tela. */
    const marca = (campo: string) => (erro?.campo === campo ? { "aria-invalid": true, "aria-describedby": `${campo}-erro` } : {})
    const erroDo = (campo: string) =>
        erro?.campo === campo && (
            <p id={`${campo}-erro`} role="alert" className="type-body-small text-destructive">
                {erro.texto}
            </p>
        )

    // Depois de cada passo o Clerk diz o que ainda falta; seguimos até a conta ficar completa
    async function avancar(): Promise<string | null> {
        if (signUp.status === "complete") {
            const { error } = await signUp.finalize()
            if (error) return mensagemDeErro(error)
            router.replace(redirectTo)
            return null
        }
        if (signUp.missingFields.some((campo) => campo === "username" || campo === "first_name" || campo === "last_name")) {
            setEtapa("completar")
            return null
        }
        if (signUp.unverifiedFields.includes("email_address")) {
            const { error } = await signUp.verifications.sendEmailCode()
            if (error) return mensagemDeErro(error)
            setEtapa("codigo")
            return null
        }
        // Mostra o campo que o Clerk ainda pede, para a causa real aparecer na tela
        const faltam = [...signUp.missingFields, ...signUp.unverifiedFields].join(", ")
        console.error("[cadastro] Clerk ainda pede:", { status: signUp.status, missing: signUp.missingFields, unverified: signUp.unverifiedFields })
        return `O cadastro pede uma informação que esta tela ainda não oferece${faltam ? ` (${faltam})` : ""}.`
    }

    async function enviar(event: React.FormEvent) {
        event.preventDefault()
        const falta = faltando()
        if (falta) return mostrarErro(falta)
        setErro(null)
        setEnviando(true)

        let resultado
        if (etapa === "dados") {
            resultado = await signUp.password({
                emailAddress: email.trim(),
                password,
                ...separarNome(nome),
                // a caixa de aceite já é obrigatória acima; o Clerk exige o aceite quando o consentimento legal está ligado
                legalAccepted: true,
            })
        } else if (etapa === "completar") {
            resultado = await signUp.update({ ...(faltaUsuario && { username: username.trim() }), ...(faltaNome && separarNome(nome)) })
        } else {
            resultado = await signUp.verifications.verifyEmailCode({ code: codigo.trim() })
        }

        if (resultado.error) {
            mostrarErro({ texto: mensagemDeErro(resultado.error), campo: campoDoErro(resultado.error) })
        } else {
            const texto = await avancar()
            setErro(texto ? { texto, campo: null } : null)
        }
        setEnviando(false)
    }

    function trocarEmail() {
        setErro(null)
        setCodigo("")
        setEtapa("dados")
    }

    const carregando = enviando || fetchStatus === "fetching"

    return (
        <form onSubmit={enviar} className="flex flex-col gap-5" noValidate>
            {etapa === "dados" && (
                <>
                    <BotaoGoogle
                        iniciar={() =>
                            signUp.sso({
                                strategy: "oauth_google",
                                redirectUrl: redirectTo,
                                redirectCallbackUrl: `/sso-callback?redirect_url=${encodeURIComponent(redirectTo)}`,
                                legalAccepted: true,
                            })
                        }
                        aviso={
                            <>
                                Ao continuar com o Google, você aceita os{" "}
                                <Link href="/termos" target="_blank" className="font-semibold text-primary underline underline-offset-2">
                                    Termos de Uso
                                </Link>{" "}
                                e a{" "}
                                <Link href="/privacidade" target="_blank" className="font-semibold text-primary underline underline-offset-2">
                                    Política de Privacidade
                                </Link>{" "}
                                e confirma ter 18 anos ou mais (ou 16, com autorização do seu responsável).
                            </>
                        }
                    />
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="nome">Nome e sobrenome</Label>
                        <Input id="nome" {...marca("nome")} className={CAMPO_AUTH} autoComplete="name" required value={nome} onChange={(event) => setNome(event.target.value)} />
                    {erroDo("nome")}
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="email">E-mail</Label>
                        <Input id="email" {...marca("email")} className={CAMPO_AUTH} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
                        {erroDo("email")}
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="password">Senha</Label>
                        <CampoSenha id="password" {...marca("password")} autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
                        {erroDo("password")}
                        <p className="type-caption text-muted-foreground">Use pelo menos 8 caracteres.</p>
                    </div>
                    <label className="type-body-small flex items-start gap-2.5 text-muted-foreground">
                        <input
                            id="aceite"
                            type="checkbox"
                            {...marca("aceite")}
                            required
                            checked={aceite}
                            onChange={(event) => setAceite(event.target.checked)}
                            className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                        />
                        <span>
                            Li e aceito os{" "}
                            <Link href="/termos" target="_blank" className="font-semibold text-primary underline underline-offset-2">
                                Termos de Uso
                            </Link>{" "}
                            e a{" "}
                            <Link href="/privacidade" target="_blank" className="font-semibold text-primary underline underline-offset-2">
                                Política de Privacidade
                            </Link>
                            , e tenho 18 anos ou mais (ou 16, com autorização do meu responsável).
                        </span>
                    </label>
                    {erroDo("aceite")}
                </>
            )}

            {etapa === "completar" && faltaNome && (
                <div className="flex flex-col gap-2">
                    <Label htmlFor="nome">Nome e sobrenome</Label>
                    <Input id="nome" {...marca("nome")} className={CAMPO_AUTH} autoComplete="name" required value={nome} onChange={(event) => setNome(event.target.value)} />
                    {erroDo("nome")}
                </div>
            )}

            {etapa === "completar" && faltaUsuario && (
                <div className="flex flex-col gap-2">
                    <Label htmlFor="username">Escolha um nome de usuário</Label>
                    <Input id="username" {...marca("username")} className={CAMPO_AUTH} autoComplete="username" required autoFocus value={username} onChange={(event) => setUsername(event.target.value)} />
                    {erroDo("username")}
                    <p className="type-caption text-muted-foreground">É como as pessoas vão encontrar você. Pelo menos 4 letras ou números, sem espaço.</p>
                </div>
            )}

            {etapa === "codigo" && (
                <div className="flex flex-col gap-2">
                    <Label htmlFor="codigo">Código de verificação</Label>
                    <Input id="codigo" {...marca("codigo")} className={CAMPO_AUTH} inputMode="numeric" autoComplete="one-time-code" required autoFocus value={codigo} onChange={(event) => setCodigo(event.target.value)} />
                    {erroDo("codigo")}
                    <p className="type-caption text-muted-foreground">Enviamos um código para {email.trim() || signUp.emailAddress}.</p>
                    <ReenviarCodigo enviar={() => signUp.verifications.sendEmailCode()} />
                    <button type="button" onClick={trocarEmail} className="type-caption self-start font-semibold text-primary hover:underline">
                        E-mail errado? Corrigir
                    </button>
                </div>
            )}

            {erro && !erro.campo && (
                <p role="alert" className="type-body-small rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                    {erro.texto}
                </p>
            )}

            {/* O Clerk monta aqui a verificação anti-robô, quando ela estiver ligada */}
            <div id="clerk-captcha" />

            <Button
                type="submit"
                size="lg"
                loading={carregando}
            >
                {etapa === "dados" ? "Criar conta" : etapa === "completar" ? "Continuar" : "Confirmar e-mail"}
            </Button>
        </form>
    )
}
