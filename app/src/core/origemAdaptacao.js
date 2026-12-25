// ==========================================
// 🧬 ORIGEM DA ADAPTAÇÃO — de onde vem a Adaptação (core/adaptacao.js) deste personagem: um item do Grimório dele (Poder, Infinity,
// Singularidade, Forma, Habilidade...) ou um texto livre. Lógica pura. A conta da Adaptação é a mesma para todos; a CATEGORIA da origem
// muda a fração da diferença de Poder ganha por turno (FRACAO_POR_CATEGORIA), e a fração digitada na ficha sempre vence a da categoria.
//   ficha.combate.adaptacaoOrigem = { tipo: 'poder', id, nome, exige?: true, como? } | { tipo: 'livre', nome, como? }
//     exige = Adaptação ATIVA: só ganha no turno enquanto o item estiver ligado (e não anulado). Sem ele, é PASSIVA (padrão): sempre age.
//     como = como ela funciona neste personagem (texto)
// A categoria é lida AO VIVO do item: se o Poder evoluir para Infinity ou Singularidade, a origem acompanha sozinha.
// Sem origem escolhida, vale o Poder de modelo que ligou a Adaptação (core/modelosPoder.js), se houver.
// ==========================================
import { categoriaDoPoderFicha, infoCategoriaPoder } from './categoriasPoder.js';
import { itemAnulado } from './anulacao.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';
import { ADAPTACAO_FRACAO_PADRAO, getFracaoAdaptacao, temFracaoManual } from './adaptacao.js';

// Fração (%) de cada categoria; as outras (e sem origem) usam o padrão, 50. Nenhuma chega a 100: com 100% o portador ALCANÇA o oponente
// no primeiro turno e, por regra, quem alcançou repete o último ganho a cada turno: o Poder dispararia.
export const FRACAO_POR_CATEGORIA = { infinity: 65, singularidade: 80 };

export const LIMITE_NOME_ORIGEM = 60;
export const LIMITE_COMO_ORIGEM = 300;

const texto = (v, max) => String(v ?? '').trim().slice(0, max);
const listaPoderes = (ficha) => (ficha && Array.isArray(ficha.poderes) ? ficha.poderes.filter(p => p && typeof p === 'object') : []);

// Forma canônica do campo, ou null (sem origem).
export function normalizarOrigemAdaptacao(o) {
    if (!o || typeof o !== 'object') return null;
    const nome = texto(o.nome, LIMITE_NOME_ORIGEM);
    const como = texto(o.como, LIMITE_COMO_ORIGEM);
    const extra = como ? { como } : {};
    if (o.tipo === 'poder') {
        const id = texto(o.id, 80);
        if (!id && !nome) return null;
        return { tipo: 'poder', id, nome, ...(o.exige === true ? { exige: true } : {}), ...extra };
    }
    if (o.tipo === 'livre') return nome || como ? { tipo: 'livre', nome, ...extra } : null;
    return null;
}

// Pelo id; se o id mudou (item ensinado, importado), pelo nome.
function acharItem(ficha, { id, nome }) {
    const itens = listaPoderes(ficha);
    const porId = id ? itens.find(p => String(p.id) === id) : null;
    if (porId) return porId;
    const alvo = nome.toLowerCase();
    return (alvo && itens.find(p => texto(p.nome, LIMITE_NOME_ORIGEM).toLowerCase() === alvo)) || null;
}

const itemDoModelo = (ficha) => listaPoderes(ficha).find(p => p.modelo && p.modelo.adaptacao && p.modelo.adaptacao.ligou === true) || null;

// A origem em vigor: { tipo, nome, categoria, icone, como, exige, podeExigir, ligado, falta, secreta, automatica, item } ou null.
//   falta = o item escolhido não está mais na ficha.
export function origemDaAdaptacao(ficha) {
    let o = normalizarOrigemAdaptacao(ficha && ficha.combate && ficha.combate.adaptacaoOrigem);
    let automatica = false;
    if (!o) {
        const doModelo = itemDoModelo(ficha);
        if (!doModelo) return null;
        automatica = true;
        o = { tipo: 'poder', id: String(doModelo.id), nome: texto(doModelo.nome, LIMITE_NOME_ORIGEM) };
    }
    const base = { tipo: o.tipo, nome: o.nome, categoria: '', categoriaId: '', icone: '🧬', como: o.como || '', exige: o.exige === true, podeExigir: o.tipo === 'poder', ligado: true, falta: false, secreta: false, automatica, item: null };
    if (o.tipo === 'livre') return base;
    const item = acharItem(ficha, o);
    if (!item) return { ...base, ligado: false, falta: true };
    const info = infoCategoriaPoder(categoriaDoPoderFicha(item));
    return {
        ...base, item,
        nome: texto(item.nome, LIMITE_NOME_ORIGEM) || o.nome,
        categoria: (info && info.singular) || '',
        categoriaId: (info && info.id) || '',
        icone: (info && info.icone) || '🧬',
        // Uso direto (core/usoDireto.js) nunca fica ligado: não há como exigir, então a Adaptação é sempre passiva.
        podeExigir: item.uso !== 'direto',
        exige: o.exige === true && item.uso !== 'direto',
        ligado: !!item.ativa && !itemAnulado(ficha, 'poderes', item.id),
        secreta: categoriaDoPoderFicha(item) === 'habilidadeRaca' || !!item.genjutsu || habilidadeEhSecreta(item) || habilidadeEhSecreta(item.direto),
    };
}

// A fração em vigor: { valor, manual, daCategoria, categoria }. daCategoria = a que valeria sem o ajuste manual.
export function fracaoDaAdaptacao(ficha) {
    const o = origemDaAdaptacao(ficha);
    const daCategoria = (o && FRACAO_POR_CATEGORIA[o.categoriaId]) || ADAPTACAO_FRACAO_PADRAO;
    const manual = temFracaoManual(ficha);
    return { valor: manual ? getFracaoAdaptacao(ficha) : daCategoria, manual, daCategoria, categoria: (o && o.categoria) || '' };
}

// "Conversão (Poder)"; '' sem origem ou sem nome.
export function rotuloOrigemAdaptacao(ficha) {
    const o = origemDaAdaptacao(ficha);
    if (!o || !o.nome) return '';
    return o.categoria ? `${o.nome} (${o.categoria})` : o.nome;
}

// Por que a Adaptação não ganha agora ('' = ganha). Só quando a origem foi marcada como exigida.
export function motivoAdaptacaoParada(ficha) {
    const o = origemDaAdaptacao(ficha);
    if (!o || !o.exige || o.ligado) return '';
    return o.falta ? `${o.nome || 'A origem'} não está mais na ficha` : `${o.nome || 'A origem'} está desligado(a) ou anulado(a)`;
}

// Põe a origem no texto do turno que vai para o Feed: "Adaptação: +5%..." → "Adaptação de Conversão (Poder): +5%...".
// O Feed é lido por todos: não cita item secreto, nem Habilidade de Raça (denunciaria uma Raça oculta), nem item que saiu da ficha
// (não dá mais para saber se era secreto), nem a origem que ninguém escolheu (a do modelo).
export function textoComOrigem(ficha, frase) {
    const o = origemDaAdaptacao(ficha);
    const rotulo = o && !o.secreta && !o.automatica && !o.falta ? rotuloOrigemAdaptacao(ficha) : '';
    if (rotulo) return String(frase || '').replace(/^Adaptação:/, () => `Adaptação de ${rotulo}:`);
    // Ganho ÷ diferença = fração, que diria a categoria da origem escondida: a diferença sai do texto (o dono a vê no painel dele).
    const f = fracaoDaAdaptacao(ficha);
    return !f.manual && f.valor !== ADAPTACAO_FRACAO_PADRAO ? String(frase || '').replace(/^([\s\S]*) \+[\d.,]+% mais forte\) —/, '$1 mais forte) —') : String(frase || '');
}

// Itens do Grimório que podem ser a origem, por categoria: [{ categoria, rotulo, itens: [{ id, nome }] }].
export function opcoesDeOrigem(ficha) {
    const grupos = new Map();
    listaPoderes(ficha).forEach((p) => {
        if (p.id === undefined || p.id === null || p.id === '') return;
        const info = infoCategoriaPoder(categoriaDoPoderFicha(p));
        const id = (info && info.id) || 'poder';
        if (!grupos.has(id)) grupos.set(id, { categoria: id, rotulo: (info && info.nome) || 'Poderes', itens: [] });
        grupos.get(id).itens.push({ id: String(p.id), nome: texto(p.nome, LIMITE_NOME_ORIGEM) || 'Sem nome' });
    });
    const ordem = ['singularidade', 'infinity', 'poder'];
    const peso = (g) => { const i = ordem.indexOf(g.categoria); return i < 0 ? ordem.length : i; };
    return [...grupos.values()].sort((a, b) => peso(a) - peso(b));
}

// Grava no RASCUNHO (null ou vazio = sem origem).
export function definirOrigemAdaptacao(ficha, origem) {
    if (!ficha) return;
    if (!ficha.combate || typeof ficha.combate !== 'object') ficha.combate = {};
    const o = normalizarOrigemAdaptacao(origem);
    if (o) ficha.combate.adaptacaoOrigem = o; else delete ficha.combate.adaptacaoOrigem;
}
