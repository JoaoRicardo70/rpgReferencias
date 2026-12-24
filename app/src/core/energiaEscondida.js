// ==========================================
// 🫥 ENERGIA ESCONDIDA — lógica pura. Efeitos (propriedade BASE, valor 1):
//   esconder_mana / esconder_aura / esconder_chakra / esconder_corpo — quem identifica a energia do golpe não vê a que foi escondida.
//   ver_energia_escondida — enxerga também as escondidas (Gyo).
// No Feed o golpe leva as duas listas separadas; core/identificacao.js mostra a cada um só o que ele percebe.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate, condicoesDoGolpe } from './efeitosCondicionais.js';

export const ENERGIAS_QUE_ESCONDEM = ['mana', 'aura', 'chakra', 'corpo'];
export const ATRIBUTO_VER_ESCONDIDA = 'ver_energia_escondida';

const temEfeito = (ficha, atributo) => valoresDeEfeitos(ficha, atributo, { contexto: { ...montarContextoDeCombate(ficha), ...condicoesDoGolpe(ficha) } }).some(v => v > 0);

// { visiveis, escondidas } das energias de um golpe de quem tem a `ficha`.
export function separarEnergias(ficha, energias) {
    const lista = Array.isArray(energias) ? energias : [];
    const escondidas = ficha ? lista.filter(e => ENERGIAS_QUE_ESCONDEM.includes(e) && temEfeito(ficha, `esconder_${e}`)) : [];
    return { visiveis: lista.filter(e => !escondidas.includes(e)), escondidas };
}

// O custo escrito no Feed: com energia escondida, vai num campo que só o dono e o Mestre leem.
export const detalheDaEnergia = (escondidas, texto) => (Array.isArray(escondidas) && escondidas.length > 0 ? { detalheEnergia: '', detalheEnergiaOculta: texto || '' } : { detalheEnergia: texto });

export const veEnergiaEscondida = (ficha) => !!ficha && temEfeito(ficha, ATRIBUTO_VER_ESCONDIDA);
