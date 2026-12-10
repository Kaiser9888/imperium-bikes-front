/** Rotas filhas (/torneios/123) contam como a seção ativa; "/" só casa com a própria home. */
export function isRouteActive(pathname: string | null | undefined, href: string): boolean {
    if (!pathname) return false
    if (href === "/") return pathname === "/"
    // "Perfil" é o seu: o perfil de outra pessoa (/perfil/<id>) não acende a aba, só /perfil e /perfil/editar
    if (href === "/perfil") return pathname === "/perfil" || pathname.startsWith("/perfil/editar")
    return pathname === href || pathname.startsWith(`${href}/`)
}
