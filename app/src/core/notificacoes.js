// ==========================================
// 🔔 NOTIFICAÇÕES DO CELULAR — lógica pura (o que e quando avisar). Quem mostra é services/notificacoes.js.
//
// Sem servidor: a notificação sai do próprio app (aberto ou em segundo plano). Com o app fechado de vez ela não chega
// (isso exigiria um "carteiro" de push na internet). No iPhone, só com o app instalado na tela inicial (iOS 16.4+).
// As preferências ficam nas Configurações do aparelho (core/configuracoes.js: notificarSexta, notificarRecados).
// ==========================================

export const LIMITE_CORPO_NOTIFICACAO = 140;

// Texto da resposta (markdown) → uma linha curta para a notificação.
export function resumirParaNotificacao(texto, limite = LIMITE_CORPO_NOTIFICACAO) {
    const limpo = String(texto ?? '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/[*_`#>~|]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (limpo.length <= limite) return limpo;
    return `${limpo.slice(0, limite - 1).trimEnd()}…`;
}

// Avisa agora? Só com a permissão dada, a preferência ligada e (se pedido) com o app fora da tela.
export function deveNotificar({ permissao = 'default', ligada = true, visivel = true, soEmSegundoPlano = true } = {}) {
    if (permissao !== 'granted' || !ligada) return false;
    return soEmSegundoPlano ? !visivel : true;
}

// Que aparelho é (para o guia de instalação): 'ios' | 'android' | 'outro'.
export function tipoDeAparelho(userAgent = '', { maxTouchPoints = 0, plataforma = '' } = {}) {
    const ua = String(userAgent);
    // iPad novo se apresenta como Mac: com toque, é iPad.
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && Number(maxTouchPoints) > 1) || /iPhone|iPad/i.test(plataforma)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'outro';
}

// O app já está instalado e aberto como app (tela inicial)?
export const abertoComoApp = ({ standalone = false, displayModeStandalone = false } = {}) => !!(standalone || displayModeStandalone);
