// ==========================================
// ✏️ PEDIDO DE EDIÇÃO DE UM JOGADOR — lógica pura.
//
// O jogador envia para o Mestre a edição que a Sexta-Feira preparou (core/edicaoSexta.js). O pedido fica no banco, onde
// qualquer um da mesa consegue escrever: por isso nada do que ele diz sobre "antes" e "depois" é usado. O que o Mestre vê
// e o que é gravado saem daqui, calculados da ficha de verdade e do objeto validado de novo.
// ==========================================
import { normalizarProposta, CAMPO_FICHA_POR_TIPO } from './sextaFeiraCriacao.js';
import { acharItemParaEditar, chavesSeguras, escolherChaves } from './edicaoSexta.js';

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Mesma regra de sanitizarNome (stores/useStore.js), sem importar a store na lógica pura.
const sanitizarNomeChave = (n) => (!n ? '' : String(n).replace(/[.#$[\]/]/g, '_').trim());

// A ficha do alvo de um pedido: a minha ou a de outro personagem da mesa.
export function fichaDoAlvo({ meuNome, minhaFicha, personagens }, alvo) {
    const chave = sanitizarNomeChave(alvo);
    if (!chave) return null;
    if (chave === sanitizarNomeChave(meuNome)) return minhaFicha || null;
    const nome = Object.keys(personagens || {}).find(n => sanitizarNomeChave(n) === chave);
    return nome ? personagens[nome] : null;
}

// { campo, id, nome, chaves, antes, depois, objeto } ou { erro }; null se o pedido não é de edição.
export function verificarPedidoDeEdicao(pedido, ficha) {
    if (!pedido || !pedido.edicao || typeof pedido.edicao !== 'object') return null;
    const campo = CAMPO_FICHA_POR_TIPO[pedido.tipo];
    if (!campo) return { erro: 'Tipo de pedido inválido.' };
    const { objeto, valido } = normalizarProposta(pedido.tipo, pedido.objeto);
    if (!valido) return { erro: 'O conteúdo do pedido é inválido.' };
    const id = pedido.edicao.id;
    const item = id === undefined || id === null ? null : acharItemParaEditar(ficha, campo, String(id));
    if (!item || String(item.id) !== String(id)) return { erro: 'O item que o pedido edita não está mais na ficha.' };
    const chaves = chavesSeguras(pedido.edicao.chaves, objeto).filter(k => !igual(item[k], objeto[k]));
    // Dados andam em par (quantidade + faces): mudou um, o antes → depois mostra os dois ("4d8 → 6d8", não "— → —").
    [['dadosQtd', 'dadosFaces'], ['dadosExtraQtd', 'dadosExtraFaces']].forEach(([q, f]) => {
        if ((chaves.includes(q) || chaves.includes(f)) && objeto[q] !== undefined && objeto[f] !== undefined) {
            if (!chaves.includes(q)) chaves.push(q);
            if (!chaves.includes(f)) chaves.push(f);
        }
    });
    if (chaves.length === 0) return { erro: 'O pedido de edição não muda nada.' };
    return { campo, id: item.id, nome: String(item.nome || ''), chaves, antes: escolherChaves(item, chaves), depois: escolherChaves(objeto, chaves), objeto };
}
