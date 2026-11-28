// ==========================================
// ⚡ REAÇÃO PADRÃO "AJUSTAR PODER CALCULADO"
//
// Quando um ataque ACERTA o próprio jogador/NPC, ele pode usar uma Reação para ajustar o Poder Calculado antes de levar o Dano
// (editando a Ficha, ligando Formas/Poderes, mexendo na Supressão...). O que fazer é decisão de quem reage.
//   1) Ao escolher a Reação, ficha.combate.ajustePoderReacao vira { estado: 'ajustando', ... }: o Dano que viria PARA ELE fica
//      em espera (quem ataca não consegue aplicá-lo até a confirmação).
//   2) Ao confirmar, o estado vira 'confirmado' (guarda o Poder confirmado), gasta 1 Reação e libera o Dano.
//   3) Cancelar apaga o estado sem gastar a Reação.
// Só 'ajustando' segura o Dano. Sem limite de tempo: o Mestre libera quem ataca (services/ajustePoderReacao.js).
// ==========================================

export const ID_OPCAO_AJUSTAR_PODER = 'ajustar_poder';
export const EFEITO_AJUSTAR_PODER = 'ajustar_poder';

// Opção padrão que o aviso de Reação mostra a todo mundo quando o ataque acerta o próprio defensor.
export const OPCAO_AJUSTAR_PODER = {
    id: ID_OPCAO_AJUSTAR_PODER,
    origem: 'universal',
    nome: 'Ajustar Poder Calculado',
    efeito: EFEITO_AJUSTAR_PODER,
    valor: 0,
    gatilho: 'acertou',
};

export const TEXTO_DESCRICAO_AJUSTAR_PODER = 'Ajuste o seu Poder Calculado (Ficha, Formas, Poderes, Supressão) e confirme o valor. O Dano só é aplicado depois da sua confirmação.';

function combate(ficha) {
    return ficha && ficha.combate && typeof ficha.combate === 'object' ? ficha.combate : null;
}

// O ajuste em andamento (estado 'ajustando'), ou null.
export function ajusteEmAndamento(ficha) {
    const c = combate(ficha);
    const a = c && c.ajustePoderReacao;
    return a && a.estado === 'ajustando' ? a : null;
}

// Muta a ficha (rascunho Immer ou cópia solta). Devolve false se já havia um ajuste em andamento.
export function iniciarAjustePoder(ficha, { atacante = '', golpeTs = null, poderAtacante = null, poderInicial = null, agora = Date.now() } = {}) {
    if (!ficha) return false;
    if (ajusteEmAndamento(ficha)) return false;
    if (!ficha.combate || typeof ficha.combate !== 'object') ficha.combate = {};
    ficha.combate.ajustePoderReacao = {
        estado: 'ajustando',
        atacante: String(atacante || ''),
        golpeTs: Number.isFinite(Number(golpeTs)) ? Number(golpeTs) : null,
        poderAtacante: Number.isFinite(Number(poderAtacante)) ? Number(poderAtacante) : null,
        poderInicial: Number.isFinite(Number(poderInicial)) ? Number(poderInicial) : null,
        iniciadoEm: agora,
    };
    return true;
}

// Confirma o valor: o Dano pode ser aplicado. Devolve false se não havia ajuste em andamento.
export function confirmarAjustePoder(ficha, poderConfirmado, { agora = Date.now() } = {}) {
    const a = ajusteEmAndamento(ficha);
    if (!a) return false;
    const v = Number(poderConfirmado);
    ficha.combate.ajustePoderReacao = {
        ...a,
        estado: 'confirmado',
        poderConfirmado: Number.isFinite(v) ? v : null,
        confirmadoEm: agora,
    };
    return true;
}

// Desiste do ajuste (a Reação não é gasta) ou o Mestre libera a espera.
export function cancelarAjustePoder(ficha) {
    const c = combate(ficha);
    if (!c || !c.ajustePoderReacao) return false;
    delete c.ajustePoderReacao;
    return true;
}

// Texto para quem ataca, ou '' se o Dano pode ser aplicado.
export function motivoEsperaAjuste(ficha, nome = '') {
    const a = ajusteEmAndamento(ficha);
    if (!a) return '';
    const quem = String(nome || 'O alvo');
    return `${quem} está ajustando o Poder Calculado (Reação) antes de levar este golpe. O Dano só pode ser aplicado depois que ${quem} confirmar o valor.`;
}
