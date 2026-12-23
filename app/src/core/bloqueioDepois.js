// ==========================================
// ⛔ BLOQUEIO PÓS-USO — lógica pura. Uma Habilidade ou Forma pode cobrar o preço DEPOIS: ao desligar, o dono fica alguns turnos
// sem poder gastar certas energias e/ou sem usar Técnicas ("depois do Modo Sábio, não usa Chakra por 4 turnos").
//
//   poder.bloqueioDepois = { turnos: 1..99, energias?: ['mana'|'aura'|'chakra'|'corpo'], tecnicas?: true }
//   ficha.combate.bloqueios = [{ poderId, nome, turnos, restam, energias, tecnicas? }]   (estado; um por Habilidade)
//
// Dura N turnos INTEIROS do dono, fora o resto do turno em que desligou: `restam` começa em N + 1 e cai 1 no começo de cada turno
// (junto das recargas, core/recargaPoder.js); some no descanso. O que já estava ligado continua ligado e pagando por turno.
// Este módulo não importa nada (core/anulacao.js e core/recargaPoder.js importam daqui).
// ==========================================
export const ENERGIAS_BLOQUEAVEIS = ['mana', 'aura', 'chakra', 'corpo'];
export const ROTULO_ENERGIA_BLOQUEADA = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
export const LIMITE_TURNOS_BLOQUEIO = 99;
const LIMITE_BLOQUEIOS = 20;

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));
const inteiro = (v, max) => { const n = Math.floor(Number(String(v ?? '').replace(',', '.'))); return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0; };

// Configuração limpa ou null (sem turnos, ou sem nada para bloquear).
export function normalizarBloqueioDepois(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const turnos = inteiro(bruto.turnos, LIMITE_TURNOS_BLOQUEIO);
    const pedidas = lista(bruto.energias).map(e => String(e ?? '').toLowerCase().trim());
    const energias = ENERGIAS_BLOQUEAVEIS.filter(e => pedidas.includes(e));
    if (!turnos || (energias.length === 0 && bruto.tecnicas !== true)) return null;
    return { turnos, ...(energias.length ? { energias } : {}), ...(bruto.tecnicas === true ? { tecnicas: true } : {}) };
}

// Bloqueios valendo agora: [{ poderId, nome, turnos, restam, energias, tecnicas }].
export function bloqueiosDaFicha(ficha) {
    const bruto = ficha && ficha.combate && ficha.combate.bloqueios;
    if (!bruto) return [];
    return lista(bruto).map((b) => {
        const cfg = normalizarBloqueioDepois(b);
        const restam = inteiro(b && b.restam, LIMITE_TURNOS_BLOQUEIO + 1);
        return cfg && restam ? { poderId: String(b.poderId ?? ''), nome: String(b.nome || 'uma Habilidade').slice(0, 80), restam, ...cfg, energias: cfg.energias || [] } : null;
    }).filter(Boolean);
}

export const turnosQueFaltam = (b) => Math.min(b.restam, b.turnos);
const textoTurnos = (n) => `${n} turno${n === 1 ? '' : 's'}`;
const textoFalta = (b) => `${turnosQueFaltam(b) === 1 ? 'falta' : 'faltam'} ${textoTurnos(turnosQueFaltam(b))}`;
const oQueBloqueia = (b) => [...(b.energias || []).map(e => ROTULO_ENERGIA_BLOQUEADA[e]), b.tecnicas ? 'Técnicas' : ''].filter(Boolean).join(', ');
// O que dura mais, entre os que servem.
const maior = (itens) => itens.reduce((m, b) => (!m || turnosQueFaltam(b) > turnosQueFaltam(m) ? b : m), null);

// Por que não dá para gastar esta energia agora ('' = pode).
export function motivoEnergiaBloqueada(ficha, energia) {
    const b = maior(bloqueiosDaFicha(ficha).filter(x => x.energias.includes(energia)));
    return b ? `${ROTULO_ENERGIA_BLOQUEADA[energia]} ${energia === 'mana' || energia === 'aura' ? 'bloqueada' : 'bloqueado'} por ${b.nome}: ${textoFalta(b)}.` : '';
}

// O mesmo para uma lista de custos [{ energia, valor }]: o primeiro motivo encontrado.
export function motivoCustosBloqueados(ficha, custos) {
    if (!bloqueiosDaFicha(ficha).length) return '';
    for (const c of (custos || [])) {
        const motivo = c && c.valor > 0 ? motivoEnergiaBloqueada(ficha, c.energia) : '';
        if (motivo) return motivo;
    }
    return '';
}

// Por que não dá para usar/preparar Técnicas agora ('' = pode).
export function motivoTecnicasBloqueadas(ficha) {
    const b = maior(bloqueiosDaFicha(ficha).filter(x => x.tecnicas));
    return b ? `Técnicas bloqueadas por ${b.nome}: ${textoFalta(b)}.` : '';
}

// A Habilidade acabou de DESLIGAR: começa (ou recomeça) o bloqueio dela. Muta o rascunho; true se bloqueou algo.
export function iniciarBloqueioDepois(ficha, poder) {
    const cfg = ficha && poder ? normalizarBloqueioDepois(poder.bloqueioDepois) : null;
    if (!cfg) return false;
    if (!ficha.combate) ficha.combate = {};
    const outros = bloqueiosDaFicha(ficha).filter(b => b.poderId !== String(poder.id));
    ficha.combate.bloqueios = [...outros, { poderId: String(poder.id), nome: String(poder.nome || 'Habilidade').slice(0, 80), restam: cfg.turnos + 1, ...cfg }].slice(-LIMITE_BLOQUEIOS);
    return true;
}

// Começo do turno do dono: cada bloqueio perde 1. A lista fica (vazia) para o início de turno gravar a limpeza no servidor.
export function passarTurnoDosBloqueios(ficha) {
    if (!ficha || !ficha.combate || !ficha.combate.bloqueios) return 0;
    const antes = bloqueiosDaFicha(ficha);
    ficha.combate.bloqueios = antes.map(b => ({ ...b, restam: b.restam - 1 })).filter(b => b.restam > 0);
    return antes.length;
}

export function zerarBloqueios(ficha) {
    if (ficha && ficha.combate && ficha.combate.bloqueios) delete ficha.combate.bloqueios;
}

// Cópia da ficha sem bloqueios, para simulações (core/sugerirHp.js). Sem bloqueio devolve a própria ficha.
export const semBloqueios = (ficha) => (ficha && ficha.combate && ficha.combate.bloqueios ? { ...ficha, combate: { ...ficha.combate, bloqueios: null } } : ficha);

export const removerBloqueio = (ficha, poderId) => {
    if (!ficha || !ficha.combate || !ficha.combate.bloqueios) return;
    const resto = bloqueiosDaFicha(ficha).filter(b => b.poderId !== String(poderId));
    if (resto.length) ficha.combate.bloqueios = resto; else delete ficha.combate.bloqueios;
};

// Cartão: "depois: sem Chakra por 4 turnos". Vazio sem bloqueio.
export function descreverBloqueioDepois(poder) {
    const cfg = normalizarBloqueioDepois(poder && poder.bloqueioDepois);
    return cfg ? `depois: sem ${oQueBloqueia(cfg)} por ${textoTurnos(cfg.turnos)}` : '';
}

// Feed ao desligar: "Fulano fica sem Chakra por 4 turnos (Modo Sábio)".
export function textoBloqueioIniciado(poder, nome) {
    const cfg = normalizarBloqueioDepois(poder && poder.bloqueioDepois);
    return cfg ? `⛔ ${nome || 'O personagem'} fica sem ${oQueBloqueia(cfg)} por ${textoTurnos(cfg.turnos)} (${poder.nome})` : '';
}

// Aviso de um bloqueio em andamento.
export const descreverBloqueioAtivo = (b) => `⛔ Sem ${oQueBloqueia(b)}: ${textoTurnos(turnosQueFaltam(b))} (${b.nome})`;
