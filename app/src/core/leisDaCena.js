// ==========================================
// 📜 LEIS DA CENA (Vertente Conceitual) — lógica pura + a leitura da mesa (como core/efeitosDeInimigos.js).
//   Quem tem a Vertente Conceitual decreta Leis que reescrevem a cena. O jogador decreta; vale quando o Mestre/Co-Mestre aprova
//   (o que o Mestre decreta já vale). Toda Lei aprovada é PÚBLICA: aparece no Mapa e é anunciada no Feed.
//   • Quantas ao mesmo tempo: o nível da Vertente (Poder 1, Infinity 2, Singularidade 3) — core/vertentes.js.
//   • Leis com efeito: Peso (Evasiva), Fragilidade (Resistência), Hesitação (Acerto) e Lentidão (Iniciativa). A força é a do nível
//     de quem decretou (3 / 6 / 10), gravada na aprovação. Lei livre = só a regra escrita (o Mestre arbitra).
//   • Quem obedece: todos na cena ativa, menos quem decretou (ou só os inimigos dele, se a Lei disser). Autoridade: quem está
//     ACIMA na Hierarquia da Alma do que o nível da Lei não se curva a ela (uma Lei de Poder não prende um Infinity), nem quem tem
//     mais Autoridade de Realidade que o autor (core/realidade.js: Comum < Filho da Realidade < A Singularidade < Divindade).
//   • Leis do mesmo tipo não somam: vale a mais forte. O total por atributo não passa de -LIMITE_LEIS.
// ==========================================
import { relacaoEntre } from './lados.js';
import { naCena } from './aliadosEmCampo.js';
import useStore from '../stores/useStore.js';
import { maximoDeLeis, nivelDaVertente, nivelHierarquico, POTENCIA_LEI, NIVEIS_HIERARQUIA } from './vertentes.js';
import { nivelAutoridadeRealidade } from './realidade.js';

export const TIPOS_LEI = [
    { id: 'livre', rotulo: '📜 Lei livre', dica: 'Só a regra escrita; o Mestre arbitra.', atributo: '' },
    { id: 'peso', rotulo: '⛓️ Lei do Peso', dica: 'Ninguém se move direito: Evasiva menor.', atributo: 'evasiva' },
    { id: 'fragilidade', rotulo: '🩸 Lei da Fragilidade', dica: 'Corpos frágeis: Resistência menor.', atributo: 'resistencia' },
    { id: 'hesitacao', rotulo: '🌫️ Lei da Hesitação', dica: 'Toda mão treme: Acerto menor.', atributo: 'acerto' },
    { id: 'lentidao', rotulo: '⏳ Lei da Lentidão', dica: 'O tempo pesa para os outros: Iniciativa menor.', atributo: 'iniciativa' },
];
const POR_TIPO = Object.fromEntries(TIPOS_LEI.map(t => [t.id, t]));
export const ALCANCES_LEI = [
    { id: 'todos', rotulo: 'Todos na cena (menos você)' },
    { id: 'inimigos', rotulo: 'Só os seus inimigos' },
];
export const LIMITE_LEIS = 20;
export const LIMITE_LEIS_GUARDADAS = 12;

const texto = (v) => String(v == null ? '' : v).trim();
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const sanitizar = (n) => (!n ? '' : String(n).replace(/[.#$[\]/]/g, '_').trim());

export function normalizarLei(l, i = 0) {
    return {
        ...l,
        id: texto(l.id) || `l${i}`,
        texto: texto(l.texto),
        tipo: POR_TIPO[l.tipo] ? l.tipo : 'livre',
        alcance: l.alcance === 'inimigos' ? 'inimigos' : 'todos',
        estado: l.estado === 'pendente' ? 'pendente' : 'ativa', // antigas (sem estado) já valiam
        nivel: Math.max(0, Math.min(3, Math.floor(Number(l.nivel) || 0))),
    };
}

export const leisDaFicha = (ficha) => comoLista(ficha?.combate?.leis).map(normalizarLei);
export const leisAtivas = (ficha) => leisDaFicha(ficha).filter(l => l.estado === 'ativa');
export const infoTipoLei = (tipo) => POR_TIPO[tipo] || POR_TIPO.livre;
export const rotuloNivel = (n) => NIVEIS_HIERARQUIA.find(x => x.nivel === n)?.rotulo || 'Mestre';

// Pode decretar mais uma? { ok, motivo }. O Mestre decreta sem limite (para NPCs e cenas especiais).
export function podeDecretar(ficha, { isMestre = false } = {}) {
    if (isMestre) return { ok: true, motivo: '' };
    const max = maximoDeLeis(ficha);
    if (max <= 0) return { ok: false, motivo: 'Só quem tem a Vertente Conceitual decreta Leis da Cena.' };
    const emUso = leisDaFicha(ficha).length;
    if (emUso >= max) return { ok: false, motivo: `Limite de ${max} Lei${max === 1 ? '' : 's'} (revogue uma antes).` };
    return { ok: true, motivo: '' };
}

// Força da Lei pelo nível (0 = Mestre sem Vertente: força de Infinity).
export const potenciaDaLei = (nivel) => POTENCIA_LEI[nivel] || POTENCIA_LEI[2];

// Decreta. Do jogador nasce pendente; do Mestre já ativa (com o nível do dono da ficha). Devolve a Lei ou null.
export function decretarLei(f, { texto: t, tipo, alcance }, { isMestre = false, autor = '', agora = Date.now() } = {}) {
    if (!f || !texto(t) || !podeDecretar(f, { isMestre }).ok) return null;
    if (!f.combate || typeof f.combate !== 'object') f.combate = {};
    const lista = leisDaFicha(f);
    if (lista.length >= LIMITE_LEIS_GUARDADAS) return null;
    const lei = normalizarLei({
        id: `l${agora.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, texto: texto(t).slice(0, 200), tipo, alcance,
        estado: isMestre ? 'ativa' : 'pendente', nivel: isMestre ? nivelDaVertente(f, 'Conceitual') : 0, em: agora, ...(texto(autor) ? { autor: texto(autor) } : {}),
    });
    f.combate.leis = [...lista, lei];
    return lei;
}

// O Mestre aprova: a Lei passa a valer com o nível atual da Vertente de quem a decretou. Sem a Vertente (perdeu enquanto a Lei
// esperava), não aprova: uma Lei de nível 0 seria a do Mestre (força de Infinity e sem autoridade a respeitar).
export function aprovarLei(f, id) {
    const lista = leisDaFicha(f);
    const lei = lista.find(l => l.id === id);
    if (!lei || lei.estado === 'ativa' || nivelDaVertente(f, 'Conceitual') <= 0) return null;
    lei.estado = 'ativa';
    lei.nivel = nivelDaVertente(f, 'Conceitual');
    f.combate.leis = lista;
    return lei;
}

export function revogarLei(f, id) {
    const lista = leisDaFicha(f);
    const lei = lista.find(l => l.id === id);
    if (!lei) return null;
    f.combate.leis = lista.filter(l => l.id !== id);
    return lei;
}

// Puro. As penalidades que as Leis ativas da cena impõem a `alvo` ({ dados, nome }): efeitos BASE negativos, já com a autoridade checada.
export function coletarEfeitosDasLeis({ alvo, personagens, cenario, cenaId }) {
    if (!alvo || !alvo.dados || !cenaId) return [];
    if (!naCena(alvo.dados, cenaId)) return []; // a Lei é da cena: quem não está nela não obedece
    const nomeAlvo = sanitizar(alvo.nome);
    const autoridadeAlvo = nivelHierarquico(alvo.dados);
    const porAtributo = {};
    Object.keys(personagens || {}).forEach((nome) => {
        const autor = personagens[nome];
        if (!autor || typeof autor !== 'object' || autor === alvo.dados || (nomeAlvo && sanitizar(nome) === nomeAlvo)) return;
        if (!naCena(autor, cenaId)) return;
        leisAtivas(autor).forEach((lei) => {
            const atributo = infoTipoLei(lei.tipo).atributo;
            if (!atributo) return;
            if (lei.nivel > 0 && autoridadeAlvo > lei.nivel) return; // acima na Hierarquia: não se curva
            // Mais Autoridade de Realidade que o autor (core/realidade.js) também livra. A Lei do próprio Mestre (nível 0, ficha sem a Vertente) vale para todos; decretada pelo Mestre numa ficha com a Vertente, ela usa o nível do dono.
            if (lei.nivel > 0 && nivelAutoridadeRealidade(alvo.dados) > nivelAutoridadeRealidade(autor)) return;
            if (lei.alcance === 'inimigos' && relacaoEntre(cenario, alvo.dados, autor) !== 'hostil') return;
            const valor = -potenciaDaLei(lei.nivel);
            if (porAtributo[atributo] === undefined || valor < porAtributo[atributo]) porAtributo[atributo] = valor;
        });
    });
    return Object.keys(porAtributo).map(atributo => ({ nome: 'Lei da Cena', atributo, propriedade: 'base', valor: Math.max(-LIMITE_LEIS, porAtributo[atributo]) }));
}

// Puro. As Leis ativas da cena para mostrar no Mapa: [{ autor, lei }].
export function leisNaCena(personagens, cenaId) {
    const saida = [];
    Object.keys(personagens || {}).forEach((nome) => {
        const f = personagens[nome];
        if (!f || typeof f !== 'object' || !naCena(f, cenaId)) return;
        leisAtivas(f).forEach(lei => saida.push({ autor: nome, lei }));
    });
    return saida;
}

const temLeis = (f) => !!f && typeof f === 'object' && comoLista(f.combate?.leis).length > 0;
let cacheIndice = null;
function autoresComLeis(st) {
    if (cacheIndice && cacheIndice.p === st.personagens) return cacheIndice.v;
    const v = {};
    Object.keys(st.personagens || {}).forEach((n) => { if (temLeis(st.personagens[n])) v[n] = st.personagens[n]; });
    cacheIndice = { p: st.personagens, v };
    return v;
}

let cache = null;
// Penalidades das Leis da mesa ativa para a ficha `ficha` de `nome` ([] sem mesa ou sem Leis). Compartilhado: não mute.
export function efeitosDasLeisDaMesa(ficha, nome) {
    if (!ficha || typeof ficha !== 'object') return [];
    try {
        const st = useStore.getState();
        if (cache && cache.p === st.personagens && cache.c === st.cenario && cache.f === ficha && cache.n === nome) return cache.v;
        const autores = autoresComLeis(st);
        let v = [];
        if (Object.keys(autores).length > 0) {
            const cenaId = (st.cenario && st.cenario.ativa) || 'default';
            v = coletarEfeitosDasLeis({ alvo: { dados: ficha, nome }, personagens: autores, cenario: st.cenario || null, cenaId });
        }
        cache = { p: st.personagens, c: st.cenario, f: ficha, n: nome, v };
        return v;
    } catch (e) { return []; }
}
