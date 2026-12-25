// ==========================================
// 🔄 CONVERTER O ELEMENTO RECEBIDO — lógica pura. O efeito `converter_elemento` (base, valor 1, escopo = elemento de destino) faz todo
// golpe ELEMENTAL recebido contar como o elemento de destino na defesa: Resistências, Imunidades, Fraquezas e Domínio do portador.
// Não muda golpe sem elemento (Cinético) nem Dano Verdadeiro. A Adaptação por tipo de ataque continua olhando o elemento original.
// ==========================================
import { listarEfeitosDeAtributo } from './percepcaoPoder.js';
import { chaveElemento } from './elementos.js';
import { ATRIBUTO_CONVERTER_ELEMENTO, normalizarAlvoDoEfeito } from './alvoDano.js';

const SEM_ELEMENTO = ['', 'fisico', 'cinetico', 'neutro'];

// Id do elemento em que o golpe se converte para esta ficha, ou null (sem conversão, ou já é o de destino).
export function elementoConvertido(ficha, elemento) {
    if (!ficha || typeof elemento !== 'string') return null;
    const origem = chaveElemento(elemento);
    if (SEM_ELEMENTO.includes(origem)) return null;
    const destino = listarEfeitosDeAtributo(ficha, ATRIBUTO_CONVERTER_ELEMENTO)
        .filter(e => e.valor > 0).map(e => normalizarAlvoDoEfeito(ATRIBUTO_CONVERTER_ELEMENTO, e.escopo)).find(Boolean);
    return destino && chaveElemento(destino) !== origem ? destino : null;
}
