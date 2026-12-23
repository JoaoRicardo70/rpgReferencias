// ==========================================
// 📲 INSTALAR O APP (Android/Chrome/Edge): o navegador avisa uma vez, logo no começo ("beforeinstallprompt"), que dá para
// instalar. Guardamos esse aviso para o botão "📲 Instalar app" das Configurações usar depois. No iPhone não existe:
// lá a instalação é pelo Safari (Compartilhar → Adicionar à Tela de Início), com o passo a passo na tela.
// ==========================================

let aviso = null;
let instalado = false;
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((fn) => { try { fn(); } catch (e) { /* ok */ } });

// Chamado uma vez no App, o mais cedo possível. Devolve a função de parar.
export function iniciarCapturaInstalacao() {
    if (typeof window === 'undefined') return () => {};
    const aoPoder = (e) => { e.preventDefault(); aviso = e; avisar(); };
    const aoInstalar = () => { aviso = null; instalado = true; avisar(); };
    window.addEventListener('beforeinstallprompt', aoPoder);
    window.addEventListener('appinstalled', aoInstalar);
    return () => {
        window.removeEventListener('beforeinstallprompt', aoPoder);
        window.removeEventListener('appinstalled', aoInstalar);
    };
}

export const podeInstalar = () => !!aviso;
export const acabouDeInstalar = () => instalado;

// Mostra a janela de instalação do navegador. Devolve 'accepted' | 'dismissed' | 'indisponivel'.
export async function pedirInstalacao() {
    if (!aviso) return 'indisponivel';
    const e = aviso;
    aviso = null;
    avisar();
    try {
        await e.prompt();
        const r = await e.userChoice;
        return (r && r.outcome) || 'dismissed';
    } catch (err) {
        return 'indisponivel';
    }
}

export function assinarInstalacao(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
}
