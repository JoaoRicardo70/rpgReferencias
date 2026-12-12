// ==========================================
// 💨 ARREMESSO AUTOMÁTICO — regras puras (decisões do Mestre).
// Há arremesso quando o golpe tem "Empurra", tira ≥25% da Vida máxima, ou o atacante tem ≥2x o Poder (sem teste).
// Senão é um teste secreto: d20 + Força do atacante contra d20 + o melhor entre Força e Constituição do alvo.
// Paralisado/Inconsciente falham; Surpreso/Cego testam com desvantagem e, com o atacante ≥1,5x mais forte, falham.
// ==========================================
import { getRawBase } from './attributes.js';
import { getVidaMaxExibidaFicha } from './danoProporcional.js';
import { FATOR_EXIBICAO_VITAIS } from './vitals.js';
import { modificadorDezena } from './utils.js';
import { stacksDe } from './condicoes.js';
import { ALTURA_MAXIMA } from './obstaculos.js';
import { EMPURRAO_MAXIMO, normalizarEmpurrao } from './empurrao.js';

export const PCT_VIDA_QUE_ARREMESSA = 25;
export const CASAS_MINIMAS = 2;
export const PODER_AUTOMATICO = 2;
export const PODER_COM_SURPRESA = 1.5;

// Vantagem de Poder em degraus (é só o que viaja no pedido, para não expor o Poder de ninguém):
// 2 = atacante com o dobro ou mais; 1 = com 1,5x ou mais; 0 = o resto (ou sem Poder para comparar).
export function vantagemDePoder(poderAtacante, poderAlvo) {
    const vazio = (v) => v === null || v === undefined || v === '' || !Number.isFinite(Number(v));
    if (vazio(poderAtacante) || vazio(poderAlvo)) return 0;
    const a = Number(poderAtacante);
    const d = Number(poderAlvo);
    if (!(a > 0)) return 0;
    if (a >= d * PODER_AUTOMATICO) return 2;
    return a >= d * PODER_COM_SURPRESA ? 1 : 0;
}

// Por que este golpe arremessa: 'empurra' | 'golpe' | 'poder' | null.
export function motivoDoArremesso({ empurrao = 0, pctVida = 0, vantagem = 0, dano = 0 } = {}) {
    if (normalizarEmpurrao(empurrao)) return 'empurra';
    if (Number(pctVida) >= PCT_VIDA_QUE_ARREMESSA) return 'golpe';
    return vantagem >= 2 && Number(dano) > 0 ? 'poder' : null;
}

// "Empurra" usa o número da técnica; os outros golpes, 2 casas a cada 5% da Vida tirada.
export function casasDoArremesso({ empurrao = 0, pctVida = 0 } = {}) {
    const daTecnica = normalizarEmpurrao(empurrao);
    if (daTecnica) return daTecnica;
    const porDano = Math.floor((Number(pctVida) || 0) / 5 + 1e-9) * 2;
    return Math.min(EMPURRAO_MAXIMO, Math.max(CASAS_MINIMAS, porDano));
}

// Força para atravessar estruturas, separada da distância (core/obstaculos.js: árvore 3, casa 6, prédio 10).
export function forcaDoArremesso({ pctVida = 0, vantagem = 0 } = {}) {
    return Math.floor((Number(pctVida) || 0) / 5 + 1e-9) + (vantagem >= 2 ? 6 : vantagem === 1 ? 3 : 0);
}

// O interruptor do Mestre (cenario.arremessoManual). Desligado, nada voa sozinho.
export const arremessoAutomaticoLigado = (cenario) => cenario?.arremessoManual !== true;

// O que um golpe aplicado conta ao pedido de arremesso. vidaAntes/vidaDepois na escala gravada da Vida.
export function dadosDoGolpe({ ficha, disputa, dano, vidaAntes, vidaDepois }) {
    const maximo = (Number(getVidaMaxExibidaFicha(ficha)) || 0) * FATOR_EXIBICAO_VITAIS;
    const perdida = Math.max(0, (Number(vidaAntes) || 0) - (Number(vidaDepois) || 0));
    return {
        pct: maximo > 0 ? Math.min(100, (perdida / maximo) * 100) : 0,
        vantagem: disputa?.ativa ? vantagemDePoder(disputa.poderAtacante, disputa.poderDefensor) : 0,
        dano: Math.max(0, Number(dano) || 0),
        anulado: !!(disputa?.ativa && disputa.fator <= 0),
    };
}

const d20 = () => Math.floor(Math.random() * 20) + 1;
const modDe = (ficha, atributo) => modificadorDezena(getRawBase(ficha, atributo));

// → { resistiu, automatico: null | motivo da falha, desvantagem, atacante?: {dado,mod,total}, alvo?: {...} }
export function resolverTesteDeArremesso({ fichaAtacante, fichaAlvo, vantagem = 0, rolar = d20 } = {}) {
    const tem = (id) => stacksDe(fichaAlvo, id) > 0;
    const falha = (automatico) => ({ resistiu: false, automatico, desvantagem: false });
    if (tem('paralisado')) return falha('Paralisado');
    if (tem('inconsciente')) return falha('Inconsciente');
    const desprevenido = tem('surpreso') ? 'Surpreso' : (tem('cego') || tem('cegosurdo') ? 'Cego' : '');
    if (vantagem >= 2) return falha('Poder muito superior');
    if (desprevenido && vantagem >= 1) return falha(`${desprevenido} e atacante bem mais forte`);

    const modAtacante = modDe(fichaAtacante, 'forca');
    const forca = modDe(fichaAlvo, 'forca');
    const constituicao = modDe(fichaAlvo, 'constituicao');
    const modAlvo = Math.max(forca, constituicao);
    const dadoAtacante = rolar();
    const dadoAlvo = desprevenido ? Math.min(rolar(), rolar()) : rolar();
    const atacante = { dado: dadoAtacante, mod: modAtacante, total: dadoAtacante + modAtacante };
    const alvo = { dado: dadoAlvo, mod: modAlvo, total: dadoAlvo + modAlvo, atributo: constituicao > forca ? 'Constituição' : 'Força' };
    return { resistiu: alvo.total >= atacante.total, automatico: null, desvantagem: !!desprevenido, atacante, alvo }; // empate: o alvo se segura
}

// Para onde voa: na linha do atacante até o alvo, inclusive na altura (golpe de cima joga para baixo). null = sem direção.
export function trajetoriaAutomatica(posAtacante, posAlvo, casas, escala = 1.5) {
    const n = normalizarEmpurrao(casas);
    if (!posAtacante || !posAlvo || !n) return null;
    const metros = Number(escala) > 0 ? Number(escala) : 1.5;
    const dx = posAlvo.x - posAtacante.x;
    const dy = posAlvo.y - posAtacante.y;
    const dz = (Number(posAlvo.z) || 0) - (Number(posAtacante.z) || 0);
    const horizontal = Math.hypot(dx, dy);
    const limitar = (z) => Math.min(ALTURA_MAXIMA, Math.max(-ALTURA_MAXIMA, Math.round(z * 10) / 10));
    const z = Number(posAlvo.z) || 0;
    if (!(horizontal > 0)) {
        if (dz === 0) return null;
        return { x: posAlvo.x, y: posAlvo.y, z: limitar(z + Math.sign(dz) * n * metros) };
    }
    return {
        x: Math.round(posAlvo.x + (dx / horizontal) * n),
        y: Math.round(posAlvo.y + (dy / horizontal) * n),
        z: limitar(z + (dz / horizontal) * n),
    };
}
