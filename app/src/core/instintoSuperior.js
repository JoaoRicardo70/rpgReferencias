// ==========================================
// 🌌 INSTINTO SUPERIOR — lógica pura. Efeito `instinto_superior` de quem DEFENDE (propriedade BASE; o valor é quantas Desvantagens): o corpo
// reage sozinho, então quem ataca o portador rola com N Desvantagens (cada uma cancela uma Vantagem que o atacante tenha).
// Não é invencível. O Instinto não age quando:
//   • o atacante tem o efeito `engana_instinto` (valor 1): os raros seres capazes de pegar o portador desprevenido;
//   • o Poder do atacante é muito superior (core/forcaBruta.js): ele passa na força bruta;
//   • o atacante também tem o Instinto: um desconta o outro;
//   • os Nervos de alguém fazem o Instinto do portador falhar contra este atacante (core/nervos.js);
//   • o corpo do portador não consegue se mexer (core/evasao.js > semComoEsquivar). Preso, o Instinto só ajuda a se soltar (core/livrar.js).
//     Casos muito especiais: `instinto_incapacitado` (valor 1) o faz agir mesmo Imobilizado ou Incapacitado.
// Só em golpe de alvo único (em área o d20 é um só). Perceber ilusões é outro efeito (`detectar_ilusao`, core/ilusoes.js).
// ==========================================
import { semComoEsquivar } from './evasao.js';
import { instintoFalhaContra } from './nervos.js';
import { valoresDeEfeitos, montarContextoDeCombate, condicoesDoGolpe, LIMITE_DESVANTAGEM_IMPOSTA } from './efeitosCondicionais.js';

export const ATRIBUTO_INSTINTO = 'instinto_superior';
export const ATRIBUTO_ENGANA_INSTINTO = 'engana_instinto';
export const ATRIBUTO_INSTINTO_INCAPACITADO = 'instinto_incapacitado';

const ehFicha = (f) => !!f && typeof f === 'object';

// Maior valor do efeito na ficha, contra `outro` (dois Instintos na mesma ficha não se somam).
function maiorValor(ficha, atributo, outro, extras = {}) {
    if (!ehFicha(ficha)) return 0;
    const contexto = { ...montarContextoDeCombate(ficha, ehFicha(outro) ? outro : null), ...extras };
    const maior = valoresDeEfeitos(ficha, atributo, { contexto }).reduce((m, v) => (Number.isFinite(v) && v > m ? v : m), 0);
    return Math.min(LIMITE_DESVANTAGEM_IMPOSTA, Math.floor(maior));
}

export const enganaInstinto = (fichaAtacante, fichaAlvo = null) => maiorValor(fichaAtacante, ATRIBUTO_ENGANA_INSTINTO, fichaAlvo, ehFicha(fichaAtacante) ? condicoesDoGolpe(fichaAtacante) : {}) > 0;

// A força do Instinto da ficha, fora de um golpe (0 = não tem).
export const forcaDoInstinto = (ficha) => maiorValor(ficha, ATRIBUTO_INSTINTO, null);
export const instintoAgeIncapacitado = (ficha) => maiorValor(ficha, ATRIBUTO_INSTINTO_INCAPACITADO, null) > 0;

// O que o Instinto do defensor faz com este golpe: { desvantagens, vencido }. `vencido`: '' (agiu ou não existe) | 'nervos' | 'preso' | 'engana' | 'poder' | 'instinto'.
// `atacanteMuitoSuperior` (função, opcional) só é chamada quando há Instinto para vencer.
export function instintoContraGolpe({ fichaDefensor, fichaAtacante = null, atacanteMuitoSuperior = null }) {
    const n = maiorValor(fichaDefensor, ATRIBUTO_INSTINTO, fichaAtacante, ehFicha(fichaAtacante) ? condicoesDoGolpe(fichaAtacante) : {});
    if (n <= 0) return { desvantagens: 0, vencido: '' };
    if (instintoFalhaContra(fichaDefensor, fichaAtacante)) return { desvantagens: 0, vencido: 'nervos' };
    if (semComoEsquivar(fichaDefensor) && !instintoAgeIncapacitado(fichaDefensor)) return { desvantagens: 0, vencido: 'preso' };
    if (enganaInstinto(fichaAtacante, fichaDefensor)) return { desvantagens: 0, vencido: 'engana' };
    if (typeof atacanteMuitoSuperior === 'function' && atacanteMuitoSuperior() === true) return { desvantagens: 0, vencido: 'poder' };
    const desvantagens = Math.max(0, n - (instintoFalhaContra(fichaAtacante, fichaDefensor) ? 0 : maiorValor(fichaAtacante, ATRIBUTO_INSTINTO, fichaDefensor)));
    return { desvantagens, vencido: desvantagens > 0 ? '' : 'instinto' };
}
