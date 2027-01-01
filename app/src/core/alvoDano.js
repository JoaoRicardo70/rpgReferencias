// ==========================================
// 🎯 ALVO DE UMA REDUÇÃO — "contra qual dano ela vale" (core/reducaoDano.js), nas Habilidades de Redução e no escopo dos efeitos reducao_dano /
// reducao_dano_fixa. Valores: 'todos' (ou vazio), id de elemento ('fogo', 'fisico'), 'cat:<categoria inteira de elementos>', 'pol:yin|yang|neutro',
// 'dano:<tipo de dano>' e 'tipo:projetil|golpe'.
// ==========================================
import { CATEGORIAS_ELEMENTO, ELEMENTOS_SISTEMA, chaveElemento } from './elementos.js';
import { POLARIDADES, normalizarNome } from './polaridade.js';
import { TIPOS_DANO, PREFIXO_TIPO_DANO, infoTipoDano } from './tiposDano.js';

export const PREFIXO_CATEGORIA = 'cat:';
const slugDe = (s) => normalizarNome(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// 'Elementos Avançados' -> 'cat:elementos-avancados'
export const alvoDaCategoria = (categoria) => `${PREFIXO_CATEGORIA}${slugDe(categoria)}`;
export const CATEGORIAS_ALVO = CATEGORIAS_ELEMENTO.map(nome => ({ id: alvoDaCategoria(nome), nome }));

const elementoDoSistema = (valor) => {
    const chave = chaveElemento(valor);
    return chave ? ELEMENTOS_SISTEMA.find(e => e.id === chave || chaveElemento(e.nome) === chave) || null : null;
};

// O golpe do `elemento` (vazio = sem elemento = Cinético) é da categoria do alvo 'cat:...'?
export function elementoNaCategoria(elemento, alvo) {
    const el = elementoDoSistema(elemento || 'fisico');
    return !!el && alvoDaCategoria(el.categoria) === alvo;
}

// 🔗 Alvo COMBINADO "parte&parte" (ex.: 'cat:elementos-primordiais&pol:yin' = só os Primordiais Yin): vale quando TODAS as partes
// valem (core/reducaoDano.js > alvoCombina). Cada parte segue as regras de um alvo simples; 'todos' não entra numa combinação.
export const SEPARADOR_ALVO_COMBINADO = '&';

// Alvo em forma canônica ('' = todo dano) ou null se não existir no sistema.
export function normalizarAlvoDano(valor) {
    const texto = String(valor ?? '');
    if (texto.includes(SEPARADOR_ALVO_COMBINADO)) {
        const partes = texto.split(SEPARADOR_ALVO_COMBINADO).map(p => normalizarAlvoSimples(p));
        if (partes.some(p => !p)) return null; // parte inválida ou "todo dano" numa combinação
        const unicas = [...new Set(partes)];
        return unicas.length === 1 ? unicas[0] : unicas.join(SEPARADOR_ALVO_COMBINADO);
    }
    return normalizarAlvoSimples(valor);
}

function normalizarAlvoSimples(valor) {
    const bruto = normalizarNome(valor);
    if (!bruto || bruto === 'todos') return '';
    if (bruto.startsWith(PREFIXO_TIPO_DANO)) return infoTipoDano(bruto.slice(PREFIXO_TIPO_DANO.length)) ? bruto : null;
    if (bruto.startsWith('pol:')) return POLARIDADES[bruto.slice(4)] ? bruto : null;
    if (bruto === 'tipo:projetil' || bruto === 'tipo:golpe') return bruto;
    const slug = slugDe(bruto.startsWith(PREFIXO_CATEGORIA) ? bruto.slice(PREFIXO_CATEGORIA.length) : bruto);
    const el = bruto.startsWith(PREFIXO_CATEGORIA) ? null : elementoDoSistema(bruto);
    if (el) return el.id;
    const cat = CATEGORIAS_ALVO.find(c => c.id === `${PREFIXO_CATEGORIA}${slug}`);
    return cat ? cat.id : null;
}

// Nome curto, sem ícone ("Todo dano", "Elementos Avançados", "Fogo"). Desconhecido volta como veio.
export function rotuloAlvoDano(alvo) {
    const a = String(alvo || '');
    if (a.includes(SEPARADOR_ALVO_COMBINADO)) return a.split(SEPARADOR_ALVO_COMBINADO).map(rotuloAlvoDano).join(' + ');
    if (!a || a === 'todos') return 'Todo dano';
    if (a.startsWith(PREFIXO_CATEGORIA)) return (CATEGORIAS_ALVO.find(c => c.id === a) || { nome: a }).nome;
    if (a.startsWith(PREFIXO_TIPO_DANO)) { const t = infoTipoDano(a.slice(PREFIXO_TIPO_DANO.length)); return t ? t.nome : a; }
    if (a === 'tipo:projetil') return 'Projéteis';
    if (a === 'tipo:golpe') return 'Golpes';
    if (a.startsWith('pol:')) { const pol = POLARIDADES[a.slice(4)]; return pol ? `Elemento ${pol.nome}` : a; }
    const el = elementoDoSistema(a);
    return el ? el.nome : a;
}

// Atributos de efeito cujo escopo (opcional) é um alvo de dano; vazio = todo dano.
// O converter_elemento (core/converterElemento.js) usa o mesmo campo, mas só aceita um elemento: aquele em que o golpe recebido se transforma.
export const ATRIBUTO_CONVERTER_ELEMENTO = 'converter_elemento';
// O dominio_elemental (core/dominioDosEfeitos.js) também: o elemento cujo Domínio sobe.
export const ATRIBUTO_DOMINIO_ELEMENTAL = 'dominio_elemental';
// O elemento_no_corpo (core/vantagemElemental.js) também: o elemento em que o portador fica envolto (valor 1 = normal, 2 = Verdadeiro).
export const ATRIBUTO_ELEMENTO_NO_CORPO = 'elemento_no_corpo';
export const ATRIBUTOS_COM_ESCOPO_DANO = ['reducao_dano', 'reducao_dano_fixa', ATRIBUTO_CONVERTER_ELEMENTO, ATRIBUTO_DOMINIO_ELEMENTAL, ATRIBUTO_ELEMENTO_NO_CORPO];
// Estes exigem UM elemento no escopo.
export const pedeElemento = (atributo) => atributo === ATRIBUTO_CONVERTER_ELEMENTO || atributo === ATRIBUTO_DOMINIO_ELEMENTAL || atributo === ATRIBUTO_ELEMENTO_NO_CORPO;

const ehElementoDeDestino = (id) => id !== 'fisico' && ELEMENTOS_SISTEMA.some(e => e.id === id);

// Como normalizarAlvoDano, mas pela regra do atributo (null = inválido para ele).
export function normalizarAlvoDoEfeito(atributo, valor) {
    const alvo = normalizarAlvoDano(valor);
    if (!pedeElemento(atributo)) return alvo;
    return alvo && ehElementoDeDestino(alvo) ? alvo : null;
}

// Para os formulários: { escopo } canônico do efeito de redução, ou {} (outro atributo, "todo dano" ou sobra de outro campo).
export function campoEscopoDaReducao(atributo, escopo) {
    const alvo = ATRIBUTOS_COM_ESCOPO_DANO.includes(atributo) ? normalizarAlvoDoEfeito(atributo, escopo) : '';
    return alvo ? { escopo: alvo } : {};
}

// " contra Elementos Avançados", " em Água" ('' nos outros efeitos). Quem pede elemento não faz nada sem ele: o texto avisa.
export const textoContraDoEfeito = (e) => (e && pedeElemento(e.atributo) && !e.escopo ? ' (falta escolher o elemento)' : e && e.escopo && ATRIBUTOS_COM_ESCOPO_DANO.includes(e.atributo) ? ` ${pedeElemento(e.atributo) ? 'em' : 'contra'} ${rotuloAlvoDano(e.escopo)}` : '');

// Grupos para os seletores (`Todo dano` fica por conta de quem usa).
export const GRUPOS_ALVO_DANO = [
    { titulo: 'Categoria inteira de elementos', itens: CATEGORIAS_ALVO.map(c => ({ id: c.id, rotulo: `Todos: ${c.nome}` })) },
    { titulo: 'Tipo de ataque', itens: [{ id: 'tipo:projetil', rotulo: '🏹 Projéteis (à distância)' }, { id: 'tipo:golpe', rotulo: '👊 Golpes (corpo a corpo)' }] },
    { titulo: 'Tipo de Dano', itens: TIPOS_DANO.map(t => ({ id: `${PREFIXO_TIPO_DANO}${t.id}`, rotulo: `${t.icone} ${t.nome}` })) },
    { titulo: 'Polaridade do elemento', itens: Object.values(POLARIDADES).map(p => ({ id: `pol:${p.id}`, rotulo: `${p.icone} Elemento ${p.nome}` })) },
    // 🔗 Categoria só de uma polaridade ("imune aos Primordiais Yin").
    { titulo: 'Categoria de uma polaridade', itens: CATEGORIAS_ALVO.flatMap(c => Object.values(POLARIDADES).filter(p => p.id !== 'neutro').map(p => ({ id: `${c.id}${SEPARADOR_ALVO_COMBINADO}pol:${p.id}`, rotulo: `${p.icone} ${c.nome} ${p.nome}` }))) },
    ...CATEGORIAS_ELEMENTO.map(c => ({ titulo: c, itens: ELEMENTOS_SISTEMA.filter(e => e.categoria === c).map(e => ({ id: e.id, rotulo: `${e.icone} ${e.nome}` })) })),
];
// Só elementos (converter_elemento e dominio_elemental).
export const GRUPOS_ELEMENTO_DESTINO = GRUPOS_ALVO_DANO.map(g => ({ ...g, itens: g.itens.filter(i => ehElementoDeDestino(i.id)) })).filter(g => g.itens.length > 0);
