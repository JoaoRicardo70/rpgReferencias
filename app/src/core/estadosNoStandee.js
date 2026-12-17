// ==========================================
// 🩸 CONDIÇÕES NO STANDEE (item 8): os estados ativos de um personagem viram ícones em cima do standee no mapa 3D
// (ícone + stacks quando passam de 1). Lê a MESMA lista limpa da ficha (core/condicoes.js > condicoesDaFicha), então
// vale o que a ficha diz, com ilusões já aplicadas por quem chama (a ficha "percebida"). Os mais fortes (mais stacks)
// aparecem primeiro; além de MAX_NO_STANDEE, sobra um "+N". Lógica pura: o desenho é do TokenAnimado3D.jsx.
// ==========================================
import { condicoesDaFicha, iconeDoEstado, nomeDoEstado, ESTADOS_NAO_NEGATIVOS } from './condicoes';

export const MAX_NO_STANDEE = 5;

// → { itens: [{ id, icone, nome, stacks }], resto } (resto = quantos ficaram de fora). Sem estados: itens vazio.
export function estadosDoStandee(ficha, max = MAX_NO_STANDEE) {
    const limite = Math.max(0, Math.floor(Number(max) || 0));
    // Negativos antes das situações (escondido, invisível, escalando, correndo); dentro de cada grupo, mais stacks
    // primeiro; empate fica na ordem da ficha (sort estável).
    const lista = condicoesDaFicha(ficha)
        .map((c, i) => ({ ...c, i, situacao: ESTADOS_NAO_NEGATIVOS.includes(c.id) }))
        .sort((a, b) => (a.situacao - b.situacao) || (b.stacks - a.stacks) || (a.i - b.i));
    const itens = lista.slice(0, limite).map(c => ({ id: c.id, icone: iconeDoEstado(c.id), nome: nomeDoEstado(c.id), stacks: c.stacks }));
    return { itens, resto: Math.max(0, lista.length - itens.length) };
}

// Texto para leitores de tela / dica: "Queimado ×3, Lento".
export function descreverEstadosDoStandee({ itens = [], resto = 0 } = {}) {
    const partes = itens.map(e => `${e.nome}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`);
    if (resto > 0) partes.push(`mais ${resto}`);
    return partes.join(', ');
}
