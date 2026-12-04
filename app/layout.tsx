import { ClerkProvider } from '@clerk/nextjs'
import { ptBR } from '@clerk/localizations'
import type { Metadata, Viewport } from 'next'
import { Cinzel, Geist } from 'next/font/google'
import { ThemeProvider } from 'next-themes'
import { AppShellProvider } from '@/components/layout/app-shell'
import { AvisoCookies } from '@/components/layout/aviso-cookies'
import { Toaster } from '@/components/ui/sonner'
import { RastreioNavegacao } from '@/components/ui/back-button'
import { UserSyncProvider } from '@/lib/UserSyncContext'
import { ConviteAvisosNoCelular } from '@/components/notificacoes/avisos-no-celular'
import { OuvirVoltar } from '@/lib/navegacao-voltar'
import './globals.css'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

// Fonte do nome da marca (classe .brand-name no globals.css)
// Cinzel: letra de inscrição romana (a Bebas Neue vermelha lembrava a Netflix)
const cinzel = Cinzel({
  variable: '--font-cinzel',
  weight: '700',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  // Base dos links absolutos da prévia (og:image, canonical) no endereço com www
  metadataBase: new URL('https://www.imperiumbikes0.com.br'),
  title: 'Imperium Bikes',
  description: 'Bikes, peças, eventos e vídeos de ciclismo em um só lugar.',
  applicationName: 'Imperium Bikes',
  // Prévia padrão no WhatsApp/Instagram para páginas sem prévia própria
  openGraph: {
    siteName: 'Imperium Bikes',
    locale: 'pt_BR',
    type: 'website',
    title: 'Imperium Bikes',
    description: 'Bikes, peças, eventos e vídeos de ciclismo em um só lugar.',
    images: [{ url: '/logo.jpg', width: 1024, height: 1024 }],
  },
  icons: {
    icon: [{ url: '/favicon.ico' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  // iPhone: "Adicionar à Tela de Início" abre em tela cheia, com o nome curto
  appleWebApp: {
    capable: true,
    title: 'Imperium',
    // "default": o conteúdo começa abaixo do relógio/entalhe (translúcido jogaria os
    // cabeçalhos para baixo da barra de status)
    statusBarStyle: 'default',
  },
  formatDetection: { telephone: false },
}

// Cor da barra do sistema no app instalado, acompanhando o tema
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fcfcfd' },
    { media: '(prefers-color-scheme: dark)', color: '#0e131b' },
  ],
  viewportFit: 'cover',
  // Sem zoom de pinça na página (jeito de app); fotos ampliam na galeria em tela cheia
  maximumScale: 1,
  userScalable: false,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider
      localization={ptBR}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      // Na janela de conta do Clerk ficam só e-mail, senha e aparelhos: nome e foto são do nosso perfil
      // (com limite de troca), e excluir conta é pela nossa tela, que apaga também os dados do site.
      appearance={{ elements: { profileSection__profile: { display: "none" }, profileSection__danger: { display: "none" } } }}
    >
      {/* A variável da fonte fica no <html> para os tokens do :root conseguirem lê-la */}
      <html lang="pt-BR" className={`${geistSans.variable} ${cinzel.variable}`} suppressHydrationWarning>
        <body className="antialiased">
          {/* Tema claro/escuro: a escolha fica em Configurações e é guardada no navegador */}
          <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
            <UserSyncProvider>
              <AppShellProvider>{children}</AppShellProvider>
              <ConviteAvisosNoCelular />
            </UserSyncProvider>
            <Toaster />
            <RastreioNavegacao />
            <OuvirVoltar />
          </ThemeProvider>
          {/* Estatísticas só carregam com consentimento */}
          <AvisoCookies />
        </body>
      </html>
    </ClerkProvider>
  )
}
