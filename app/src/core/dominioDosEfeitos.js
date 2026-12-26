// ==========================================
// 🌪️ DOMÍNIO PELOS EFEITOS — lógica pura. O efeito `dominio_elemental` (base, valor = níveis, escopo = elemento) soma níveis ao Domínio
// daquele elemento enquanto a fonte vale (Forma ligada, item equipado, passiva...). core/dominios.js > getNivelDominio soma isto depois do
// nível treinado e do piso da Hierarquia, até o teto. O nível treinado da ficha nunca muda. Só soma: valor negativo não conta.
// ==========================================
import { listarEfeitosDeAtributo } from './percepcaoPoder.js';
import { chaveElemento } from './elementos.js';
import { ATRIBUTO_DOMINIO_ELEMENTAL, normalizarAlvoDoEfeito } from './alvoDano.js';

// O Grimório pergunta o Domínio de dezenas de elementos na mesma tela: a ficha é varrida uma vez por execução. Só guarda ficha congelada
// (a da store) e só até o fim da tarefa atual, porque buffs de aliados e classes do Compêndio mudam sem mudar a ficha.
let memoria = null;
function efeitosDeDominio(ficha) {
    if (memoria && memoria.ficha === ficha) return memoria.lista;
    const lista = listarEfeitosDeAtributo(ficha, ATRIBUTO_DOMINIO_ELEMENTAL)
        .map(e => ({ valor: e.valor, elemento: chaveElemento(normalizarAlvoDoEfeito(ATRIBUTO_DOMINIO_ELEMENTAL, e.escopo) || '') }))
        .filter(e => e.valor > 0 && e.elemento);
    if (Object.isFrozen(ficha)) {
        memoria = { ficha, lista };
        queueMicrotask(() => { memoria = null; });
    }
    return lista;
}

// Níveis inteiros que os efeitos somam ao Domínio deste elemento (0 = nenhum).
export function bonusDominioDosEfeitos(ficha, nomeDominio) {
    if (!ficha || typeof ficha !== 'object' || !nomeDominio) return 0;
    const alvo = chaveElemento(nomeDominio);
    const soma = efeitosDeDominio(ficha).reduce((t, e) => (e.elemento === alvo ? t + e.valor : t), 0);
    return Math.floor(soma + 1e-9); // 1,1 + 4,1 + 1,8 dá 6,999... no computador
}
