// ==========================================
// ✏️ PEDIDO DE EDIÇÃO DE UM JOGADOR — lógica pura.
//
// O jogador envia para o Mestre a edição que a Sexta-Feira preparou (core/edicaoSexta.js). O pedido fica no banco, onde
// qualquer um da mesa consegue escrever: por isso nada do que ele diz sobre "antes" e "depois" é usado. O que o Mestre vê
// e o que é gravado saem daqui, calculados da ficha de verdade e do objeto validado de novo.
// ==========================================
import { normalizarProposta, normalizarHabilidadesInternas, CAMPO_FICHA_POR_TIPO } from './sextaFeiraCriacao.js';
import { planejarFilhas, temMudancaNasFilhas, filhasDoPoder, MAX_FILHAS_POR_EDICAO } from './edicaoFilhas.js';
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

const semValor = (v) => v === undefined || v === null || v === '' || v === false || v === 0 || (Array.isArray(v) && v.length === 0);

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
    // Um campo só sai do item se o pedido veio mesmo sem ele: um valor recusado na validação de agora não apaga nada.
    const chaves = chavesSeguras(pedido.edicao.chaves, objeto, item).filter(k => !igual(item[k], objeto[k]) && (objeto[k] !== undefined || semValor(pedido.objeto?.[k])));
    // Dados andam em par (quantidade + faces): mudou um, o antes → depois mostra os dois ("4d8 → 6d8", não "— → —").
    [['dadosQtd', 'dadosFaces'], ['dadosExtraQtd', 'dadosExtraFaces']].forEach(([q, f]) => {
        if ((chaves.includes(q) || chaves.includes(f)) && objeto[q] !== undefined && objeto[f] !== undefined) {
            if (!chaves.includes(q)) chaves.push(q);
            if (!chaves.includes(f)) chaves.push(f);
        }
    });
    // 🧩 Habilidades de dentro do Poder: o plano sai de novo da ficha de verdade (core/edicaoFilhas.js), com as habilidades
    // validadas outra vez; só vale um filhaId que de fato nasce deste Poder.
    const extrasFilhas = campo === 'poderes' ? filhasDoPedido(pedido.edicao, ficha, item) : null;
    if (chaves.length === 0 && !extrasFilhas) return { erro: 'O pedido de edição não muda nada.' };
    return { campo, id: item.id, nome: String(item.nome || ''), chaves, antes: escolherChaves(item, chaves), depois: escolherChaves(objeto, chaves), objeto, ...(extrasFilhas || {}) };
}

// { habilidades, removerHabilidades, filhas } recalculados, ou null se o pedido não mexe nelas (ou nada mudaria).
function filhasDoPedido(edicao, ficha, poder) {
    const brutas = Array.isArray(edicao.habilidades) ? edicao.habilidades.slice(0, MAX_FILHAS_POR_EDICAO) : [];
    const remover = Array.isArray(edicao.removerHabilidades) ? edicao.removerHabilidades.slice(0, MAX_FILHAS_POR_EDICAO).map(n => String(n ?? '').slice(0, 60)) : [];
    if (!brutas.length && !remover.length) return null;
    const ids = new Set(filhasDoPoder(ficha, poder.id).map(f => String(f.id)));
    const pares = [];
    brutas.forEach((p) => {
        if (!p || typeof p !== 'object') return;
        const [hab] = normalizarHabilidadesInternas([p.hab], []);
        if (!hab) return;
        const filhaId = p.filhaId !== undefined && p.filhaId !== null && ids.has(String(p.filhaId)) ? p.filhaId : null;
        pares.push({ filhaId, hab });
    });
    const filhas = planejarFilhas(ficha, poder, pares, remover, []);
    return temMudancaNasFilhas(filhas) ? { habilidades: pares, removerHabilidades: remover, filhas } : null;
}
