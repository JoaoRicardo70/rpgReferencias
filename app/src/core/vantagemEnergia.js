// ==========================================
// 🔋 VANTAGENS ENTRE ENERGIAS — lógica pura: Aura > Mana > Chakra > Aura. O golpe que gasta a energia que vence a do alvo causa mais dano;
// a que perde, menos. A energia do alvo é a do Escudo que ele declarou (aba Defesa; vale até o próximo turno dele) ou, sem ele, a dos Poderes
// ligados. As três juntas, o Corpo e a energia desconhecida são neutros. O Domínio não entra: ele é por elemento.
// A porcentagem é do Mestre: cenario.vantagensElementais.energia (core/vantagemElemental.js > lerConfigVantagens).
// Aqui é só o DANO; a força dos efeitos que o golpe deixa fica em core/efeitoEnergia.js.
// ==========================================
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { lerCustosPorTurno } from './custoPorTurno.js';
import { lerConfigVantagens } from './vantagemElemental.js';
import { poderBloqueado } from './racas.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';
import { separarEnergias, veEnergiaEscondida } from './energiaEscondida.js';
import { getIdentificacoes } from './identificacao.js';

const VENCE = { aura: 'mana', mana: 'chakra', chakra: 'aura' };
const NOMES = { aura: 'Aura', mana: 'Mana', chakra: 'Chakra' };
export const VALIDADE_ESCUDO_MS = 10 * 60 * 1000;

const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
// Só as do ciclo; as três juntas não têm lado.
const doCiclo = (energias) => { const e = [...new Set(lista(energias))].filter(x => VENCE[x]); return e.length === 3 ? [] : e; };

// O Escudo declarado neste turno (core/acoes.js > restaurarAcoes o apaga; o prazo é para quem saiu do combate): ficha.combate.escudoEnergia = { energia, ts }.
export function energiaDoEscudo(ficha, agora = Date.now()) {
    const e = ficha && ficha.combate && ficha.combate.escudoEnergia;
    return e && e.energia && agora - (Number(e.ts) || 0) < VALIDADE_ESCUDO_MS ? String(e.energia) : '';
}

// As energias que o alvo usa agora.
export function energiasDoAlvo(ficha, cenario = null, agora = Date.now()) {
    if (!ficha) return [];
    const escudo = energiaDoEscudo(ficha, agora);
    if (escudo) return doCiclo(escudo === 'poder' ? Object.keys(VENCE) : [escudo]);
    const ligados = fontesDoGolpe(ficha).poderes.filter(p => !['ataque', 'infusao', 'direto'].includes(p.uso) && !poderBloqueado(cenario, ficha, p).bloqueado);
    return doCiclo(ligados.flatMap(p => [
        ...lerCustosPorTurno(p.custoPorTurno).custos.map(c => c.energia),
        // O Elemental inato gasta Mana, Aura e Chakra juntas: não pende para nenhum lado.
        ...((parseFloat(p.custoPercentual) || 0) > 0 && !String(p.vertente || '').toLowerCase().includes('elemental') ? [p.energiaCombustao || 'mana'] : []),
    ]));
}

export const nomesDasEnergias = (l) => lista(l).map(e => NOMES[e]).filter(Boolean).join(' e ');

// 1 = o golpe leva vantagem, -1 = perde, 0 = neutro.
export function relacaoDeEnergia(doGolpe, doAlvo) {
    const a = doCiclo(doGolpe); const b = doCiclo(doAlvo);
    let saldo = 0;
    a.forEach(x => b.forEach((y) => { if (VENCE[x] === y) saldo += 1; else if (VENCE[y] === x) saldo -= 1; }));
    return Math.sign(saldo);
}

// Alguma das energias do alvo vem de Habilidade secreta ou está escondida (esconder_*)?
export function energiaDoAlvoOculta(ficha, energias) {
    if (separarEnergias(ficha, energias).escondidas.length > 0) return true;
    return !energiaDoEscudo(ficha) && fontesDoGolpe(ficha).poderes.some(p => habilidadeEhSecreta(p));
}

// No máximo UM passo de dano (formato de core/reducaoDano.js). O nome diz as energias: nunca vai para um texto público, só para o
// Mestre e, pelo avisoDeEnergia, para quem as distingue. `oculta` = o golpe esconde a energia dele.
export function passosDaVantagemDeEnergia({ energias, fichaAlvo, cenario = null, oculta = false } = {}) {
    const cfg = lerConfigVantagens(cenario);
    if (!cfg.ligado || !(cfg.energia > 0) || !fichaAlvo) return [];
    const doAlvo = energiasDoAlvo(fichaAlvo, cenario);
    const lado = relacaoDeEnergia(energias, doAlvo);
    if (lado === 0) return [];
    return [{
        nome: `${lado > 0 ? 'Vantagem' : 'Desvantagem'} de energia: ${nomesDasEnergias(doCiclo(energias))} contra ${nomesDasEnergias(doAlvo)}`,
        percentual: -lado * cfg.energia, origem: 'energia', ...(oculta || energiaDoAlvoOculta(fichaAlvo, doAlvo) ? { oculta: true } : {}),
    }];
}

// O aviso que vai no Feed em `avisosEnergia` (lista), separado dos textos públicos: { texto, oculta? } ou null.
export function avisoDeEnergia(passos) {
    const p = lista(passos).find(x => x && x.origem === 'energia');
    return p ? { texto: `${p.nome} (${p.percentual > 0 ? '−' : '+'}${Math.abs(p.percentual)}%)`, ...(p.oculta ? { oculta: true } : {}) } : null;
}

// Os avisos que esta pessoa pode ler: o Mestre, todos; os outros precisam distinguir as energias (identificar_energia) e, se alguma
// está escondida, enxergar as escondidas (ver_energia_escondida).
export function avisosDeEnergiaVisiveis(avisos, ficha, isMestre = false) {
    const todos = lista(avisos).filter(a => a && a.texto);
    if (todos.length === 0 || isMestre) return todos.map(a => a.texto);
    return todos.filter(a => (a.oculta ? veEnergiaEscondida(ficha) : getIdentificacoes(ficha).energia)).map(a => a.texto);
}
