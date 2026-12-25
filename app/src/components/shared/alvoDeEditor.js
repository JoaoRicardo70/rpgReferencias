// Onde os editores compartilhados (EstadosGolpeEditor, SuporteEditor) leem e gravam: um item de uma lista da ficha
// (poderes / ataquesElementais / inventario) ou, para a Arma Espiritual, o bloco de um estado dela
// (ficha.armaEspiritual.efeitosEstados[estado], ver core/armaEspiritualEfeitos.js).
export const ROTULO_ESTADO_ARMA = { base: 'Base', verdadeira: 'Forma Verdadeira', fantasma: 'Fantasma Nobre' };
// As duas relíquias (Arma Espiritual e Fantasma Nobre) guardam os blocos do mesmo jeito.
const ehReliquia = (colecao) => colecao === 'armaEspiritual' || colecao === 'fantasmaNobre';

// Leitura (não cria nada). Devolve null se não achar.
export function lerAlvoDeEditor(ficha, colecao, itemId, estado) {
    if (!ficha) return null;
    if (ehReliquia(colecao)) {
        const arma = ficha[colecao];
        if (!arma) return null;
        const bloco = (arma.efeitosEstados && arma.efeitosEstados[estado]) || {};
        const padrao = colecao === 'fantasmaNobre' ? 'Fantasma Nobre' : 'Arma Espiritual';
        return { ...bloco, id: `arma_${estado}`, nome: `${arma.nome || padrao} (${ROTULO_ESTADO_ARMA[estado] || estado})`, tipo: 'arma_espiritual' };
    }
    return (ficha[colecao] || []).find(i => i && String(i.id) === String(itemId)) || null;
}

// Escrita (dentro de updateFicha): devolve o objeto mutável, criando o bloco da arma se preciso.
export function acharAlvoParaGravar(f, colecao, itemId, estado) {
    if (ehReliquia(colecao)) {
        if (!f[colecao]) f[colecao] = {};
        if (!f[colecao].efeitosEstados) f[colecao].efeitosEstados = {};
        if (!f[colecao].efeitosEstados[estado]) f[colecao].efeitosEstados[estado] = {};
        return f[colecao].efeitosEstados[estado];
    }
    return (f[colecao] || []).find(i => i && String(i.id) === String(itemId)) || null;
}
