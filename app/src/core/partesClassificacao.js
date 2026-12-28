// ==========================================
// 📖 PARTES DA CLASSIFICAÇÃO (página IV) — lógica pura. Poder, Infinity e Singularidade são partes separadas, cada uma com o
// seu selo (só Mestre/Co-Mestre marcam) e, embaixo, o capítulo da própria Vertente. Marcadores & Adaptação ficam em comum.
// Os três acumulam. Selada, a parte some para o jogador. Os mesmos selos estão no Painel do Mestre > Entidades > Hierarquia.
// ==========================================
import { ehASingularidade } from './singularidadeAcesso.js';
import { idVertente } from './vertentes.js';
import { manipulaRealidade } from './realidade.js';
import { categoriaDoPoderFicha } from './categoriasPoder.js';
import { adaptacaoTipoDaFicha } from './adaptacaoTipo.js';
import { aprendidasDeOutros } from './matrizCopias.js';

// Selos (campo em ficha.hierarquia). A Singularidade guarda o Grau ('0'..'3'); '' = selada.
export const SELOS_HIERARQUIA = [
    { id: 'poder', campo: 'poder', label: 'Poder', icon: '✨' },
    { id: 'infinity', campo: 'infinity', label: 'Infinity', icon: '♾️' },
    { id: 'singularidade', campo: 'singularidade', label: 'Singularidade', icon: '🌌', grau: true },
    { id: 'ocular', campo: 'ocular', label: 'Poderes Oculares', icon: '👁️' },
];

export const GRAUS_HIERARQUIA = [
    { valor: '3', rotulo: 'Grau 3: Herdada (Poder transferido ou roubado)' },
    { valor: '2', rotulo: 'Grau 2: Desenvolvida (Evoluída além do limite de um Poder/Infinity)' },
    { valor: '1', rotulo: 'Grau 1: Nascida (Anomalia inata desde o berço)' },
    { valor: '0', rotulo: 'Grau 0: A Singularidade (o próprio Marcado nasce como Singularidade)' },
];
export const GRAU_PADRAO_SINGULARIDADE = '3';
const GRAUS_VALIDOS = new Set(GRAUS_HIERARQUIA.map(g => g.valor));

export const grauDaSingularidade = (ficha) => {
    const g = String(ficha?.hierarquia?.singularidade ?? '');
    return GRAUS_VALIDOS.has(g) ? g : '';
};

// { poder, infinity, singularidade, ocular } em booleanos.
export function lerSelosHierarquia(ficha) {
    const h = ficha?.hierarquia || {};
    return { poder: h.poder === true, infinity: h.infinity === true, singularidade: !!grauDaSingularidade(ficha), ocular: h.ocular === true };
}

// Grau para religar a Singularidade: o último que ela teve (guardado ao selar), senão o padrão.
export function grauParaReligar(ficha) {
    const g = String(ficha?.hierarquia?.singularidadeGrauAnterior ?? '');
    return GRAUS_VALIDOS.has(g) ? g : GRAU_PADRAO_SINGULARIDADE;
}

// Valor a gravar no campo do selo.
export function valorDoSelo(seloId, liberar, grau) {
    if (seloId === 'singularidade') return liberar ? (GRAUS_VALIDOS.has(String(grau)) ? String(grau) : GRAU_PADRAO_SINGULARIDADE) : '';
    return !!liberar;
}

// Vertente → capítulo dela. O do Acumulativo é Marcadores & Adaptação (Stacks por Turno, Adaptação, Zenkai e as regras da Adaptação Infinita).
export const CAPITULO_DA_VERTENTE = { Acumulativo: 'acumulativo', Elemental: 'elemental', Conceitual: 'conceitual', Utilitario: 'utilitario' };
export const CAPITULOS_DE_VERTENTE = ['acumulativo', 'elemental', 'conceitual', 'utilitario'];

// Poder, Infinity ou Singularidade do Grimório com esta Vertente (o "mesmo tipo" do capítulo dela).
const CATEGORIAS_DA_HIERARQUIA = new Set(['poder', 'infinity', 'singularidade']);
function temItemDaVertente(ficha, vertente) {
    const bruta = ficha?.poderes; // o Firebase pode devolver a lista como objeto
    const lista = Array.isArray(bruta) ? bruta : (bruta && typeof bruta === 'object' ? Object.values(bruta) : []);
    return lista.some(p => p && typeof p === 'object' && CATEGORIAS_DA_HIERARQUIA.has(categoriaDoPoderFicha(p)) && idVertente(p.vertente) === vertente);
}

// O capítulo Marcadores & Adaptação está em uso? Nunca some com uma mecânica ligada ou com dados da luta.
function acumulativoEmUso(ficha) {
    const c = ficha?.combate || {};
    const lista = (v) => (Array.isArray(v) ? v.length > 0 : !!(v && typeof v === 'object' && Object.keys(v).length > 0));
    return lista(ficha?.marcadores) || c.adaptacaoLigada === true || Number(c.adaptacaoTurnos) > 0 || c.zenkaiLigado === true
        || lista(c.adaptacaoTipos?.golpes) || lista(c.adaptacaoRegras) || temItemDaVertente(ficha, 'Acumulativo') || !!adaptacaoTipoDaFicha(ficha)
        || (Array.isArray(ficha?.poderes) && ficha.poderes.some(p => p && p.modelo && p.modelo.adaptacao && p.modelo.adaptacao.ligou === true));
}

// Algum dado já escrito no capítulo (para nunca esconder uma mecânica que está em uso).
// Também conta ter no Grimório um Poder/Infinity/Singularidade da Vertente do capítulo.
export function capituloTemDados(ficha, capitulo) {
    const c = ficha?.combate || {};
    if (capitulo === 'conceitual') return (Array.isArray(c.leis) && c.leis.length > 0) || temItemDaVertente(ficha, 'Conceitual');
    // Utilitário: também o que outros ensinaram e os despertares da Singularidade (a lista "Aprendido de outros" mora na Matriz).
    if (capitulo === 'utilitario') return (Array.isArray(c.copias) && c.copias.length > 0) || temItemDaVertente(ficha, 'Utilitario') || aprendidasDeOutros(ficha).length > 0;
    if (capitulo === 'acumulativo') return acumulativoEmUso(ficha);
    if (capitulo === 'elemental') return temItemDaVertente(ficha, 'Elemental'); // o Reator não guarda lista: só mostra
    return false;
}

export const PARTES_CLASSIFICACAO = [
    { id: 'poder', label: 'Poder', icon: '✨', selo: 'poder', vertente: 'poderVertente' },
    { id: 'infinity', label: 'Infinity', icon: '♾️', selo: 'infinity', vertente: 'infinityVertente' },
    { id: 'singularidade', label: 'Singularidade', icon: '🌌', selo: 'singularidade', vertente: 'singularidadeVertente' },
    { id: 'comum', label: 'Marcadores & Adaptação', icon: '⚖️' },
];

// Capítulos de cada parte nesta ficha. O capítulo de uma Vertente vai para a parte que a usa; uma Vertente que nenhuma parte
// liberada usa fica no Comum só se estiver em uso (para o Mestre também: cada capítulo aparece só para quem corresponde).
// Manipulação de Realidade só para quem manipula ou tem Autoridade (o Mestre marca nos Selos).
export function capitulosDaParte(parteId, ficha, isMestre = false) {
    const h = ficha?.hierarquia || {};
    const selos = lerSelosHierarquia(ficha);
    const daParte = (p) => (selos[p.selo] || isMestre) ? CAPITULO_DA_VERTENTE[idVertente(h[p.vertente])] : undefined;
    if (parteId === 'poder' || parteId === 'infinity') {
        const p = PARTES_CLASSIFICACAO.find(x => x.id === parteId);
        const cap = CAPITULO_DA_VERTENTE[idVertente(h[p.vertente])];
        return [parteId, ...(cap ? [cap] : [])];
    }
    if (parteId === 'singularidade') {
        const cap = CAPITULO_DA_VERTENTE[idVertente(h.singularidadeVertente)];
        return ['singularidade', ...(ehASingularidade(ficha) ? ['arquivo'] : []), ...(cap ? [cap] : [])];
    }
    const usados = new Set(PARTES_CLASSIFICACAO.filter(p => p.vertente).map(daParte).filter(Boolean));
    const soltos = CAPITULOS_DE_VERTENTE.filter(c => !usados.has(c) && capituloTemDados(ficha, c));
    // 🌀 Manipulação de Realidade (core/realidade.js): só para quem manipula ou tem Autoridade sobre ela.
    return [...soltos, ...(manipulaRealidade(ficha) ? ['realidade'] : [])];
}

export const parteSeladaParaJogador = (parte, ficha) => !!parte.selo && !lerSelosHierarquia(ficha)[parte.selo];

// Partes que aparecem: o Mestre vê todas (as seladas marcadas); o jogador só as liberadas e a Comum, se ela tiver algum capítulo.
// A Comum leva o nome do primeiro capítulo dela (Marcadores & Adaptação, Distorção Conceitual...). Pode voltar [] (jogador sem nada).
export function partesVisiveisClassificacao(ficha, isMestre = false) {
    return PARTES_CLASSIFICACAO
        .filter(p => isMestre || !parteSeladaParaJogador(p, ficha))
        .map(p => ({ ...p, capitulos: capitulosDaParte(p.id, ficha, isMestre) }))
        .filter(p => p.id !== 'comum' || p.capitulos.length > 0)
        .map(p => (p.id === 'comum' && p.capitulos[0] !== 'acumulativo' ? { ...p, label: p.capitulos.length > 1 ? 'Outros capítulos' : LABEL_CAPITULO_CLASSIFICACAO[p.capitulos[0]].label, icon: LABEL_CAPITULO_CLASSIFICACAO[p.capitulos[0]].icon } : p));
}

export const LABEL_CAPITULO_CLASSIFICACAO = {
    poder: { label: 'Poder', icon: '✨' },
    infinity: { label: 'Infinity', icon: '♾️' },
    singularidade: { label: 'Singularidade', icon: '🌌' },
    arquivo: { label: 'Arquivo', icon: '📜' },
    acumulativo: { label: 'Marcadores & Adaptação', icon: '⚖️' },
    elemental: { label: 'Reator de Ressonância', icon: '🌪️' },
    conceitual: { label: 'Distorção Conceitual', icon: '🧩' },
    utilitario: { label: 'Matriz Utilitária', icon: '🛠️' },
    realidade: { label: 'Manipulação de Realidade', icon: '🌀' },
};
