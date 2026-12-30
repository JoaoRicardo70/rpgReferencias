// ==========================================
// 🔋 FORÇA DOS EFEITOS PELA ENERGIA — lógica pura. A vantagem entre energias (core/vantagemEnergia.js: Aura > Mana > Chakra > Aura) também
// muda o que o golpe DEIXA no alvo: estados negativos, dreno, debuff, cura reduzida e penalidades.
//   vence → o efeito entra 50% mais forte e, se tem prazo, dura 1 turno a mais;
//   perde → entra com metade da força; o que não tem número para diminuir (ex.: Imobilizado) dura metade (mínimo 1 turno).
// Contra o quê se compara: a energia que o efeito PREJUDICA, se ele prejudica uma (Circuito Elétrico → Mana; dreno de Chakra → Chakra), mesmo
// que o alvo não a use agora; senão, a energia que o alvo usa agora. O Corpo é sempre neutro.
// Os números são do Mestre: cenario.vantagensElementais.energiaEfeito (%) e .energiaTurnos (core/vantagemElemental.js > lerConfigVantagens).
// `ctx` = { energias (gastas no golpe), fichaAlvo, cenario, oculta }.
// ==========================================
import { lerConfigVantagens } from './vantagemElemental.js';
import { energiaDoAlvoOculta, energiasDoAlvo, nomesDasEnergias, relacaoDeEnergia } from './vantagemEnergia.js';
import { DANO_POR_TURNO, ESTADOS_NAO_NEGATIVOS, FORCA_MIN, iconeDoEstado, nomeDoEstado } from './condicoes.js';
import { definicaoEstadoNovo } from './estadosNovos.js';
import { DURACAO_ESTADO_MAX } from './duracaoEstados.js';
import { LIMITE_DURACAO_DEBUFF, lerFatorCura } from './aoAcertar.js';

const NEUTRO = { lado: 0, forca: 1 };

// De que lado o efeito está: { lado: 1 | 0 | -1, forca, turnos, contra, oculta? }.
export function relacaoDoEfeito(prejudicadas, { energias, fichaAlvo, cenario = null, oculta = false } = {}) {
    const cfg = lerConfigVantagens(cenario);
    if (!cfg.ligado || !fichaAlvo || !(cfg.energiaEfeito > 0 || cfg.energiaTurnos > 0)) return NEUTRO;
    const propria = (prejudicadas || []).length > 0;
    const contra = propria ? prejudicadas : energiasDoAlvo(fichaAlvo, cenario);
    const lado = relacaoDeEnergia(energias, contra);
    if (lado === 0) return NEUTRO;
    return {
        lado, contra, turnos: cfg.energiaTurnos,
        forca: Math.max(FORCA_MIN, 1 + (lado * cfg.energiaEfeito) / 100),
        // A energia que o alvo está usando é segredo dele; a que o efeito prejudica, não.
        ...(oculta || (!propria && energiaDoAlvoOculta(fichaAlvo, contra)) ? { oculta: true } : {}),
    };
}

// As energias que uma condição prejudica (enfraquece os golpes dela ou a encarece).
export function energiasPrejudicadas(id) {
    const def = definicaoEstadoNovo(id) || {};
    return [...new Set([def.golpeFraco, def.custoMais].map(x => x && x.energia).filter(Boolean))];
}

// A condição tem algum número que a força muda (dano, porcentagem, custo)?
export function estadoTemNumero(id, stacks = 1) {
    if (DANO_POR_TURNO[id]) return true;
    const def = definicaoEstadoNovo(id);
    if (!def) return false;
    if (def.dano || def.danoAtingido || def.golpeFraco || def.custoMais) return true;
    const ef = def.efeito(stacks);
    return ef.custoDefesa > 0 || ['evasiva', 'resistencia', 'mov', 'cura'].some(k => ef[k] !== undefined && ef[k] < 1);
}

const duracaoAjustada = (duracao, r, temNumero, max) => {
    const n = Number(duracao);
    if (!(n > 0)) return duracao; // permanente continua permanente
    if (r.lado > 0) return Math.min(max, n + r.turnos);
    return temNumero ? n : Math.max(1, Math.ceil(n * r.forca));
};

// Junta os avisos do mesmo lado e da mesma energia numa frase só. Só o Mestre e quem distingue as energias leem (avisosDeEnergiaVisiveis).
function montarAvisos(mudancas, { energias, nomeAlvo = '' }) {
    const grupos = new Map();
    mudancas.forEach(({ nome, r }) => {
        const chave = `${r.lado}|${nomesDasEnergias(r.contra)}|${r.oculta ? 1 : 0}`;
        if (!grupos.has(chave)) grupos.set(chave, { r, nomes: [] });
        const g = grupos.get(chave);
        if (!g.nomes.includes(nome)) g.nomes.push(nome);
    });
    return [...grupos.values()].map(({ r, nomes }) => ({
        texto: `${nomeAlvo ? `${nomeAlvo}: ` : ''}efeito ${r.lado > 0 ? 'mais forte' : 'mais fraco'} pela energia, ${nomesDasEnergias(energias)} contra ${nomesDasEnergias(r.contra)} (${nomes.join(', ')})`,
        ...(r.oculta ? { oculta: true } : {}),
    }));
}

// Estados já resolvidos (core/estadosGolpe.js > resolverEstadosNoAlvo). Devolve { aplicados, avisos }.
export function ajustarEstadosPelaEnergia(aplicados, ctx = {}) {
    const mudancas = [];
    const saida = (aplicados || []).map((a) => {
        if (!a || ESTADOS_NAO_NEGATIVOS.includes(a.id)) return a;
        const r = relacaoDoEfeito(energiasPrejudicadas(a.id), ctx);
        if (r.lado === 0) return a;
        const temNumero = estadoTemNumero(a.id, a.stacks);
        const duracao = duracaoAjustada(a.duracao, r, temNumero, DURACAO_ESTADO_MAX);
        const forca = temNumero ? r.forca : 1;
        if (forca === 1 && duracao === a.duracao) return a;
        mudancas.push({ nome: `${iconeDoEstado(a.id)} ${nomeDoEstado(a.id)}`, r });
        return { ...a, ...(forca !== 1 ? { forca } : {}), ...(duracao !== undefined ? { duracao } : {}) };
    });
    return { aplicados: saida, avisos: montarAvisos(mudancas, ctx) };
}

// Número inteiro continua inteiro (e nunca some); quebrado fica com 2 casas.
const escalar = (v, forca) => {
    const n = Math.abs(v) * forca;
    return Math.sign(v) * (Number.isInteger(v) ? Math.max(1, Math.round(n)) : Math.round(n * 100) / 100);
};
const fatorEscalado = (fator, forca) => (fator <= 0 ? fator : Math.max(0.01, Math.round((1 - (1 - fator) * forca) * 1000) / 1000));

// Efeitos "Ao acertar" no ALVO (core/aoAcertar.js): dreno, debuff e cura reduzida. Os que saem do dano (repetir, executar) já mudaram com ele.
export function ajustarAoAcertarPelaEnergia(entradas, ctx = {}) {
    const mudancas = [];
    const saida = (entradas || []).map((e) => {
        if (!e || !['drenarEnergiaAlvo', 'debuffAlvo', 'reduzirCuraAlvo'].includes(e.tipo)) return e;
        const r = relacaoDoEfeito(e.tipo === 'drenarEnergiaAlvo' ? [e.energia] : [], ctx);
        if (r.lado === 0) return e;
        // O Mestre pôs a força em 0%: só os turnos mudam.
        if (r.forca === 1 && (e.tipo === 'drenarEnergiaAlvo' || duracaoAjustada(e.duracao, r, true, LIMITE_DURACAO_DEBUFF) === e.duracao)) return e;
        if (e.tipo === 'drenarEnergiaAlvo') {
            mudancas.push({ nome: '🕳️ dreno', r });
            const valor = e.valor * r.forca;
            return { ...e, valor: e.modo === 'fixo' ? Math.round(valor) : Math.min(100, valor) };
        }
        const duracao = duracaoAjustada(e.duracao, r, true, LIMITE_DURACAO_DEBUFF);
        if (e.tipo === 'debuffAlvo') {
            mudancas.push({ nome: '⬇️ enfraquecimento', r });
            return { ...e, valor: escalar(e.valor, r.forca), duracao };
        }
        const fator = lerFatorCura(e.fator);
        if (fator === null) return e;
        mudancas.push({ nome: '🩹 cura reduzida', r });
        return { ...e, fator: fatorEscalado(fator, r.forca), duracao };
    });
    return { entradas: saida, avisos: montarAvisos(mudancas, ctx) };
}

const MULTIPLICADORES = ['mbase', 'mgeral', 'mformas', 'mabs', 'munico'];
const ehMultiplicador = (b) => MULTIPLICADORES.includes(String(b.propriedade || '').toLowerCase());
// O bônus prejudica quem o recebe? Multiplicador abaixo de 1 também enfraquece (x0,5 corta pela metade).
export const enfraquece = (b) => { const v = parseFloat(b && b.valor); return v < 0 || (!!b && ehMultiplicador(b) && v < 1); };

// Penalidades de uma Habilidade de uso direto (bônus negativos do Suporte). Os bônus bons não mudam; como o prazo é um só para todos, ele
// só muda se a Habilidade não dá nenhum bônus bom. Devolve { buffs, duracao, avisos }.
export function ajustarPenalidadesPelaEnergia(buffs, duracao, ctx = {}) {
    const igual = { buffs, duracao, avisos: [] };
    if (!(buffs || []).some(enfraquece)) return igual;
    const r = relacaoDoEfeito([], ctx);
    if (r.lado === 0) return igual;
    const prazo = buffs.every(enfraquece) ? duracaoAjustada(duracao, r, true, LIMITE_DURACAO_DEBUFF) : duracao;
    const mudaNumero = r.forca !== 1 && buffs.some(b => enfraquece(b) && Number.isFinite(Number(b.valor)));
    if (!mudaNumero && prazo === duracao) return igual;
    return {
        buffs: buffs.map((b) => {
            const v = Number(b.valor);
            if (!enfraquece(b) || !Number.isFinite(v)) return b; // dado ("-2d6") fica como está
            return { ...b, valor: v < 0 ? escalar(v, r.forca) : fatorEscalado(v, r.forca) };
        }),
        duracao: prazo,
        avisos: montarAvisos([{ nome: '⬇️ penalidade', r }], ctx),
    };
}
