// ==========================================
// 🔄 CONVERTER ENERGIA — lógica pura. Só para quem tem o efeito `converter_energia` (propriedade BASE; o valor é quanto CHEGA, em %: 100 = sem
// perda, 50 = metade se perde). Passa pontos de uma energia para outra (Mana → Chakra, Aura → Corpo...). Com vários efeitos, vale o maior.
// Só sai o que cabe na outra barra, e energia bloqueada (core/bloqueioDepois.js) não pode ser gasta assim.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { motivoEnergiaBloqueada } from './bloqueioDepois.js';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from './vitals.js';

export const ATRIBUTO_CONVERTER_ENERGIA = 'converter_energia';
export const ENERGIAS_CONVERSIVEIS = ['mana', 'aura', 'chakra', 'corpo'];

// % que chega na outra energia (0 = não converte).
export function taxaDeConversao(ficha) {
    if (!ficha) return 0;
    const valores = valoresDeEfeitos(ficha, ATRIBUTO_CONVERTER_ENERGIA, { contexto: montarContextoDeCombate(ficha) }).map(v => Number(v) || 0);
    return Math.min(100, Math.max(0, ...valores));
}

// Plano de uma conversão. `pontos` na escala da tela. { erro } ou { de, para, sai, entra, saiTela, entraTela } (sai/entra na escala gravada).
export function planejarConversao(ficha, { de, para, pontos } = {}) {
    const taxa = taxaDeConversao(ficha) / 100;
    if (!(taxa > 0)) return { erro: 'Este personagem não converte energias.' };
    if (!ENERGIAS_CONVERSIVEIS.includes(de) || !ENERGIAS_CONVERSIVEIS.includes(para) || de === para) return { erro: 'Escolha duas energias diferentes.' };
    if (!ficha[de] || !ficha[para]) return { erro: 'Esta ficha não tem uma dessas energias.' };
    const pedido = Math.floor(Number(pontos) || 0) * FATOR_EXIBICAO_VITAIS;
    if (!(pedido > 0)) return { erro: 'Digite quanto converter.' };
    const bloqueio = motivoEnergiaBloqueada(ficha, de);
    if (bloqueio) return { erro: bloqueio };
    const temDe = Math.max(0, Number(ficha[de].atual) || 0);
    const espaco = Math.max(0, getTetoExibidoComFator(para, ficha) - (Number(ficha[para].atual) || 0));
    if (!(temDe > 0)) return { erro: 'Não resta dessa energia para converter.' };
    if (!(espaco > 0)) return { erro: 'A outra energia já está cheia.' };
    const sai = Math.min(pedido, temDe, espaco / taxa);
    const entra = Math.min(espaco, sai * taxa);
    // Menos de 1 ponto na tela dos dois lados: nada que valha converter (nem anunciar).
    if (sai < FATOR_EXIBICAO_VITAIS && entra < FATOR_EXIBICAO_VITAIS) return { erro: 'É pouco demais para converter.' };
    return { de, para, sai, entra, saiTela: Math.floor(sai / FATOR_EXIBICAO_VITAIS), entraTela: Math.floor(entra / FATOR_EXIBICAO_VITAIS) };
}

// Aplica no rascunho. Devolve o plano feito, ou { erro } sem mexer em nada.
export function converterEnergia(ficha, pedido) {
    const plano = planejarConversao(ficha, pedido);
    if (plano.erro) return plano;
    ficha[plano.de].atual = Math.max(0, (Number(ficha[plano.de].atual) || 0) - plano.sai);
    ficha[plano.para].atual = (Number(ficha[plano.para].atual) || 0) + plano.entra;
    return plano;
}
