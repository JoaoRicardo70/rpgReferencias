// ==========================================
// 🧮 DECOMPOSIÇÃO DO PODER CALCULADO (só exibição, Ajustes > pág. VII)
// Mostra etapa por etapa de onde sai o número do Scouter. Não calcula nada novo: reusa as mesmas
// funções de core/poder.js > calcularPoderAtual, e o resultado final vem dela (nunca diverge).
// ==========================================
import {
    getGlobalMultipliers, getPoderDiretoMultiplier, calcularPoderAtual, calcularAscensaoParaPoder,
    amortecerPoderBruto, getMultiplicadorAscensaoPoder, ESCALA_PODER_CALCULADO,
} from './poder.js';
import { fatorAdaptacao } from './adaptacao.js';
import { calcularFadigaAtual } from './fadiga.js';
import { divisorIndividualDaFicha } from './singularidadeAcesso.js';

const num = (v, padrao = 1) => (Number.isFinite(Number(v)) ? Number(v) : padrao);

// Nome legível de cada fonte que core/poder.js usa como chave.
const ROTULOS_FONTE = {
    Ficha_Manual: 'Manual (esta página)',
    Buff_Sistema: 'Buffs (Classe, Itens, Pactos, Passivas)',
    Ganho_Permanente: 'Ganhos permanentes',
    Ganho_Combate: 'Ganhos deste combate',
    Eixo_vida: 'Formas da Vida', Eixo_mana: 'Formas da Mana', Eixo_aura: 'Formas da Aura',
    Eixo_chakra: 'Formas do Chakra', Eixo_corpo: 'Formas do Corpo', Eixo_status: 'Formas dos Status',
};
export const rotuloFonte = (chave) => ROTULOS_FONTE[chave] || String(chave || '');

const listaAditiva = (grupo) => Object.entries(grupo || {})
    .filter(([, v]) => Number.isFinite(v) && v !== 0)
    .map(([chave, v]) => ({ nome: rotuloFonte(chave), valor: v, modo: 'soma' }));

// Puro. Devolve { etapas: [{ id, rotulo, valor, modo, explica, fontes }], poderGlobal, poderExato, produtoConfere }.
// modo: 'mult' (×valor), 'div' (÷valor), 'pct' (valor em %), 'menos' (−valor%), 'base' (número de partida).
export function decomporPoder(ficha, divisorPoderMesa) {
    if (!ficha) return { etapas: [], poderGlobal: 0, poderExato: 0, produtoConfere: true };
    const final = calcularPoderAtual(ficha, divisorPoderMesa);
    const glob = getGlobalMultipliers(ficha);
    const ascensao = num(calcularAscensaoParaPoder(ficha), 0);
    const multAsc = getMultiplicadorAscensaoPoder(ascensao);
    const injecao = 1 + Math.max(0, ascensao);
    const fontesDireto = [];
    const direto = num(getPoderDiretoMultiplier(ficha, fontesDireto));
    const adaptacao = num(fatorAdaptacao(ficha));
    const supressao = num(final.supressao, 100);
    const fadiga = num(calcularFadigaAtual(ficha), 0);
    const divIndividual = parseFloat(divisorIndividualDaFicha(ficha, divisorPoderMesa));
    const divMesa = parseFloat(divisorPoderMesa);
    const divisor = (!isNaN(divIndividual) && divIndividual > 0) ? divIndividual : ((!isNaN(divMesa) && divMesa > 0) ? divMesa : 1);
    const bruto = amortecerPoderBruto(num(final.poderBase, 0));
    const fontes = glob.fontes || {};
    const unicos = (glob.fontesUnico || []).filter(f => f.valor !== 1).map(f => ({ nome: rotuloFonte(f.nome), valor: f.valor, modo: 'mult' }));
    // PODER (Direto): Σmbase × Σmgeral × Σmformas × Σmabs × produto dos mÚnicos (grupo vazio = 1; valor abaixo de 1 é bônus) — cada efeito vira uma linha.
    const ROT_PROP = { mbase: 'Mult Base', mgeral: 'Mult Geral', mformas: 'Mult Formas', mabs: 'Mult Absoluto', munico: 'Mult Único' };
    const fontesDiretoLista = fontesDireto.map(f => ({ nome: `${f.nome} (${ROT_PROP[f.propriedade] || f.propriedade})`, valor: f.valor, modo: f.propriedade === 'munico' ? 'mult' : 'soma' }));

    const etapas = [
        { id: 'bruto', rotulo: 'Atributos (bruto amortecido)', valor: bruto, modo: 'base', explica: 'Vida, energias, Corpo e Status somados e amortecidos (^0,9).' },
        { id: 'ascensao', rotulo: `Ascensão ${Math.round(ascensao * 100) / 100}`, valor: multAsc * injecao, modo: 'mult', explica: `×${fmtMult(multAsc)} da curva (1,1^Ascensão) e ×${fmtMult(injecao)} da injeção (1 + Ascensão).` },
        { id: 'mbase', rotulo: 'Mult Base', valor: glob.finalB, modo: 'mult', explica: 'Grupo aditivo: 1 + soma das fontes.', fontes: listaAditiva(fontes.MBASE) },
        { id: 'mgeral', rotulo: 'Mult Geral', valor: glob.finalG, modo: 'mult', explica: 'Grupo aditivo: 1 + soma das fontes (inclui os Ganhos de Poder).', fontes: listaAditiva(fontes.MGERAL) },
        { id: 'mformas', rotulo: 'Mult Formas', valor: glob.finalF, modo: 'mult', explica: 'Grupo aditivo: 1 + soma das Formas de cada vital e do manual.', fontes: listaAditiva(fontes.MFORMAS) },
        { id: 'mabs', rotulo: 'Mult Absoluto', valor: glob.finalA, modo: 'mult', explica: 'Grupo aditivo: 1 + soma das fontes.', fontes: listaAditiva(fontes.MABS) },
        { id: 'mpotencial', rotulo: 'Mult Potencial', valor: glob.finalP, modo: 'mult', explica: 'Só o valor manual desta página.' },
        { id: 'ganhos', rotulo: 'Fator composto dos Ganhos', valor: num(glob.fatorGanhoTotal), modo: 'mult', explica: `Permanente ×${fmtMult(num(glob.fatorGanhoComposto))} e deste combate ×${fmtMult(num(glob.fatorGanhoCombate))} (o Mestre ajusta no Scouter, pág. I).` },
        { id: 'munico', rotulo: 'Mult Único', valor: glob.finalUni, modo: 'mult', explica: 'Cada fonte multiplica as outras.', fontes: unicos },
        { id: 'direto', rotulo: 'PODER (Direto)', valor: direto, modo: 'mult', explica: 'Efeitos "Poder (Direto)" de Poderes, Pactos sincronizados, Entropia e Itens: cada tipo de Mult soma no seu grupo (50 e 10 = ×60; abaixo de 1 é bônus: 0,5 = +50%) e os grupos se multiplicam.', fontes: fontesDiretoLista },
        { id: 'adaptacao', rotulo: 'Adaptação', valor: adaptacao, modo: 'mult', explica: 'Fator de combate, composto turno a turno; zera no fim da luta.' },
        { id: 'supressao', rotulo: 'Supressão', valor: supressao, modo: 'pct', explica: 'Quanto do Poder está liberado.' },
        { id: 'fadiga', rotulo: 'Fadiga de Combate', valor: fadiga, modo: 'menos', explica: 'Desgaste acumulado na cena.' },
        { id: 'divisor', rotulo: 'Divisor de Poder', valor: divisor, modo: 'div', explica: (!isNaN(divIndividual) && divIndividual > 0) ? 'Divisor individual desta ficha (ou a redução automática de A Singularidade).' : 'Divisor da mesa.' },
        { id: 'escala', rotulo: 'Escala de exibição', valor: ESCALA_PODER_CALCULADO, modo: 'div', explica: 'Divisão fixa do número mostrado.' },
    ];

    // Confere: refazer o produto das etapas deve dar o poderExato (mesma ordem de core/poder.js).
    const multiplicado = bruto * multAsc * glob.finalF * glob.totalDano;
    const comAscensao = multiplicado > 0 ? multiplicado * injecao : (ascensao * 10) + multiplicado;
    const refeito = comAscensao * glob.finalUni * direto * adaptacao * (supressao / 100) * (1 - fadiga / 100) / divisor / ESCALA_PODER_CALCULADO;
    const alvo = num(final.poderExato, 0);
    const produtoConfere = Number.isFinite(refeito) && Number.isFinite(alvo) && Math.abs(refeito - alvo) <= Math.max(1e-9, Math.abs(alvo) * 1e-6);

    return { etapas, poderGlobal: final.poderGlobal, poderExato: alvo, produtoConfere };
}

// Número legível: "1,5", "34,73 mi", "3 bi", "1,2×10^18".
export function fmtMult(v) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    // Grandes em "mi"/"bi"/"tri"; acima disso, potência de 10 (10^15…).
    // Potência de 10 via toExponential (já arredonda a mantissa: 9,999…e17 vira 1×10^18), também para os muito pequenos (1e-6).
    const potencia = () => { const [m, e] = n.toExponential(2).split('e'); return `${Number(m).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}×10^${Number(e)}`; };
    if (Math.abs(n) >= 1e15 || (n !== 0 && Math.abs(n) < 0.001)) return potencia();
    if (Math.abs(n) >= 1e6) return n.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 2 });
    return n.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
}
