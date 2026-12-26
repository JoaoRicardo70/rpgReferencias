// ==========================================
// 📖 PARTES DA CLASSIFICAÇÃO (página IV) — lógica pura. Poder, Infinity e Singularidade são partes separadas, cada uma com o
// seu selo (só Mestre/Co-Mestre marcam) e, embaixo, o capítulo da própria Vertente. Marcadores & Adaptação ficam em comum.
// Os três acumulam. Selada, a parte some para o jogador. Os mesmos selos estão no Painel do Mestre > Entidades > Hierarquia.
// ==========================================
import { ehASingularidade } from './singularidadeAcesso.js';
import { idVertente } from './vertentes.js';
import { manipulaRealidade } from './realidade.js';
import { conexaoDaForca } from './forca.js';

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

// Vertente → capítulo dela. O Acumulativo não tem capítulo próprio: ele age nos Stacks por Turno e na Adaptação (Marcadores & Adaptação).
export const CAPITULO_DA_VERTENTE = { Elemental: 'elemental', Conceitual: 'conceitual', Utilitario: 'utilitario' };
export const CAPITULOS_DE_VERTENTE = ['elemental', 'conceitual', 'utilitario'];

// Algum dado já escrito no capítulo (para nunca esconder uma mecânica que está em uso).
export function capituloTemDados(ficha, capitulo) {
    const c = ficha?.combate || {};
    if (capitulo === 'conceitual') return Array.isArray(c.leis) && c.leis.length > 0;
    if (capitulo === 'utilitario') return Array.isArray(c.copias) && c.copias.length > 0;
    return false; // o Reator não guarda lista: só mostra
}

export const PARTES_CLASSIFICACAO = [
    { id: 'poder', label: 'Poder', icon: '✨', selo: 'poder', vertente: 'poderVertente' },
    { id: 'infinity', label: 'Infinity', icon: '♾️', selo: 'infinity', vertente: 'infinityVertente' },
    { id: 'singularidade', label: 'Singularidade', icon: '🌌', selo: 'singularidade', vertente: 'singularidadeVertente' },
    { id: 'comum', label: 'Marcadores & Adaptação', icon: '⚖️' },
];

// Capítulos de cada parte nesta ficha. O capítulo de uma Vertente vai para a parte que a usa; uma Vertente que nenhuma parte
// liberada usa fica no Comum se tiver dados (ou, para o Mestre, sempre).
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
    const soltos = CAPITULOS_DE_VERTENTE.filter(c => !usados.has(c) && (isMestre || capituloTemDados(ficha, c)));
    // 🌀 Manipulação de Realidade (core/realidade.js): para quem manipula ou tem Autoridade sobre ela, e sempre para o Mestre.
    // 🌌 A Força (core/forca.js): para quem o Mestre conectou, e sempre para o Mestre.
    return ['acumulativo', ...soltos, ...(isMestre || manipulaRealidade(ficha) ? ['realidade'] : []), ...(isMestre || conexaoDaForca(ficha).acesso ? ['forca'] : [])];
}

export const parteSeladaParaJogador = (parte, ficha) => !!parte.selo && !lerSelosHierarquia(ficha)[parte.selo];

// Partes que aparecem: o Mestre vê todas (as seladas marcadas); o jogador só as liberadas e a Comum.
export function partesVisiveisClassificacao(ficha, isMestre = false) {
    return PARTES_CLASSIFICACAO
        .filter(p => isMestre || !parteSeladaParaJogador(p, ficha))
        .map(p => ({ ...p, capitulos: capitulosDaParte(p.id, ficha, isMestre) }));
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
    forca: { label: 'A Força', icon: '🌌' },
};
