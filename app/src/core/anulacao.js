// ==========================================
// 🚫 ANULAÇÃO — lógica pura. Uma Habilidade com `anula` (ex.: a Anulação do Rinnegan) nega, no ALVO, uma habilidade dele
// (um Poder/Habilidade do Grimório ou uma Técnica Elemental) e/ou um atributo, até o próximo turno do alvo.
//
//   habilidade.anula = { habilidade: true?, atributo: true? }   (o que esta habilidade pode negar; quem usa escolhe qual)
//   fichaDoAlvo.anulacoes = [{ id, fonte, ref?: { campo: 'poderes'|'ataquesElementais', id, nome }, atributo?, em }]
//
// Enquanto vale:
//   • a habilidade anulada não liga, não é usada nem preparada, e os efeitos dela (se estava ligada) não contam;
//   • o atributo anulado fica só com o valor BASE: efeitos, Formas, itens, buffs e os multiplicadores dele não valem.
// Acaba no começo do próximo turno do alvo (core/anulacao.js > expirarAnulacoesNoTurno, chamado no início de turno), ou
// quando o Mestre/o dono tira na ficha. O Instinto rompido pelos Nervos
// (core/nervos.js) também conta como anulado. Só importa core/bloqueioDepois.js e core/nervos.js (core/attributes.js importa daqui).
// ==========================================

import { motivoTecnicasBloqueadas } from './bloqueioDepois.js';
import { instintoRompidoNoItem } from './nervos.js';

export const ATRIBUTOS_ANULAVEIS = [
    { id: 'forca', rotulo: 'Força' },
    { id: 'destreza', rotulo: 'Destreza' },
    { id: 'constituicao', rotulo: 'Constituição' },
    { id: 'inteligencia', rotulo: 'Inteligência' },
    { id: 'sabedoria', rotulo: 'Sabedoria' },
    { id: 'carisma', rotulo: 'Carisma' },
    { id: 'stamina', rotulo: 'Stamina' },
    { id: 'energiaEsp', rotulo: 'Energia Espiritual' },
];
export const CAMPOS_ANULAVEIS = ['poderes', 'ataquesElementais'];
export const MAX_ANULACOES = 10;
const LIMITE_NOME = 80;

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const texto = (v, max) => String(v ?? '').trim().slice(0, max);

// O atributo pelo id ou pelo rótulo ("Força", "forca", "energiaesp"); '' se não for um atributo anulável.
export function idAtributoAnulavel(v) {
    const t = String(v ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!t) return '';
    const a = ATRIBUTOS_ANULAVEIS.find(x => x.id.toLowerCase() === t || x.rotulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === t);
    return a ? a.id : '';
}
export const rotuloAtributoAnulavel = (id) => (ATRIBUTOS_ANULAVEIS.find(a => a.id === id) || {}).rotulo || String(id || '');

// O que uma Habilidade pode anular: { habilidade?, atributo? } ou null (não anula nada).
export function normalizarAnula(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const saida = {};
    if (bruto.habilidade === true) saida.habilidade = true;
    if (bruto.atributo === true) saida.atributo = true;
    return Object.keys(saida).length ? saida : null;
}

function normalizarRef(ref) {
    if (!ref || typeof ref !== 'object') return null;
    const campo = CAMPOS_ANULAVEIS.includes(ref.campo) ? ref.campo : null;
    if (!campo || ref.id === undefined || ref.id === null || String(ref.id).trim() === '') return null;
    // `secreta`: habilidade que os outros não veem (secreta, Genjutsu, de Raça oculta): o nome não vai para o Feed público.
    return { campo, id: typeof ref.id === 'number' ? ref.id : String(ref.id).slice(0, 80), nome: texto(ref.nome, LIMITE_NOME), ...(ref.secreta === true ? { secreta: true } : {}) };
}

// Lista limpa de anulações de uma ficha (cada uma com algo anulado; no máximo MAX_ANULACOES, as mais novas).
export function normalizarAnulacoes(bruto) {
    const saida = [];
    lista(bruto).forEach((a) => {
        const ref = normalizarRef(a.ref);
        const atributo = idAtributoAnulavel(a.atributo);
        if (!ref && !atributo) return;
        saida.push({
            id: texto(a.id, 40) || `an_${saida.length}`,
            fonte: texto(a.fonte, LIMITE_NOME),
            ...(ref ? { ref } : {}),
            ...(atributo ? { atributo } : {}),
            em: Number.isFinite(Number(a.em)) ? Number(a.em) : 0,
        });
    });
    return saida.slice(-MAX_ANULACOES);
}

export const anulacoesDaFicha = (ficha) => normalizarAnulacoes(ficha && ficha.anulacoes);

// O atributo está anulado nesta ficha? (aceita a chave em qualquer caixa: 'energiaesp' = 'energiaEsp')
export function atributoAnulado(ficha, statKey) {
    if (!ficha || !ficha.anulacoes || !statKey) return false;
    const k = String(statKey).toLowerCase();
    return anulacoesDaFicha(ficha).some(a => a.atributo && a.atributo.toLowerCase() === k);
}

// O item (Poder/Habilidade em `poderes` ou Técnica em `ataquesElementais`) está anulado? O bloqueio pós-uso de Técnicas
// (core/bloqueioDepois.js) conta aqui: vale para todas elas, nos mesmos lugares.
export function itemAnulado(ficha, campo, id) {
    if (campo === 'ataquesElementais' && motivoTecnicasBloqueadas(ficha)) return true;
    if (campo === 'poderes' && instintoRompidoNoItem(ficha, id)) return true;
    if (!ficha || !ficha.anulacoes || id === undefined || id === null) return false;
    return anulacoesDaFicha(ficha).some(a => a.ref && a.ref.campo === campo && String(a.ref.id) === String(id));
}

// Por que o item não pode ser ligado/usado agora ('' = pode).
export function motivoItemAnulado(ficha, campo, item) {
    if (!item || !itemAnulado(ficha, campo, item.id)) return '';
    if (campo === 'poderes' && instintoRompidoNoItem(ficha, item.id)) return `"${item.nome || 'Este Instinto'}" foi rompido${ficha.combate.instintoRompido.turnos ? ` por ${ficha.combate.instintoRompido.turnos} turno(s)` : ' até o fim do combate'}.`;
    const a = anulacoesDaFicha(ficha).find(x => x.ref && x.ref.campo === campo && String(x.ref.id) === String(item.id));
    if (!a) return motivoTecnicasBloqueadas(ficha);
    return `"${item.nome || 'Esta habilidade'}" está anulada${a && a.fonte ? ` por ${a.fonte}` : ''} até o próximo turno.`;
}

// O que dá para anular no alvo: os Poderes/Habilidades e as Técnicas dele, pelo nome.
// `esconder(item)` = true para não listar (o que quem escolhe não pode ver, como habilidade de Raça oculta).
export function itensAnulaveis(fichaAlvo, esconder = null) {
    const saida = [];
    const pode = (x) => x.id !== undefined && x.id !== null && String(x.nome || '').trim() && !(typeof esconder === 'function' && esconder(x));
    lista(fichaAlvo && fichaAlvo.poderes).forEach((p) => { if (pode(p)) saida.push({ campo: 'poderes', id: p.id, nome: String(p.nome) }); });
    lista(fichaAlvo && fichaAlvo.ataquesElementais).forEach((m) => { if (pode(m)) saida.push({ campo: 'ataquesElementais', id: m.id, nome: String(m.nome) }); });
    return saida;
}

// A lista nova de anulações do alvo com mais uma (não muta). `escolha` = { ref?, atributo? } (o que quem usou escolheu).
// Devolve { lista, nova } ou { erro }.
export function adicionarAnulacao(atuais, { fonte = '', ref = null, atributo = '', agora = Date.now(), permitir = { habilidade: true, atributo: true } } = {}) {
    const r = permitir && permitir.habilidade ? normalizarRef(ref) : null;
    const at = permitir && permitir.atributo ? idAtributoAnulavel(atributo) : '';
    if (!r && !at) return { erro: 'Escolha a habilidade ou o atributo a anular.' };
    const nova = { id: `an_${agora.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, fonte: texto(fonte, LIMITE_NOME), ...(r ? { ref: r } : {}), ...(at ? { atributo: at } : {}), em: agora };
    return { lista: normalizarAnulacoes([...normalizarAnulacoes(atuais), nova]), nova };
}

// Tira uma anulação pelo id (não muta).
export const removerAnulacao = (atuais, id) => normalizarAnulacoes(atuais).filter(a => a.id !== id);

// "🚫 Genjutsu e Força anulados por Natsu".
export function descreverAnulacao(a) {
    if (!a) return '';
    const partes = [a.ref ? `"${a.ref.nome || 'habilidade'}"` : '', a.atributo ? rotuloAtributoAnulavel(a.atributo) : ''].filter(Boolean);
    return `🚫 ${partes.join(' e ')} ${partes.length > 1 ? 'anulados' : 'anulado(a)'}${a.fonte ? ` por ${a.fonte}` : ''}`;
}

// Começo do turno do portador: todas as anulações que estavam nele acabam ("até o próximo turno do alvo").
// Muta o rascunho; devolve o texto do Feed ('' se não havia nenhuma).
export function expirarAnulacoesNoTurno(ficha) {
    if (!ficha || !ficha.anulacoes) return '';
    const atuais = anulacoesDaFicha(ficha);
    delete ficha.anulacoes;
    if (!atuais.length) return '';
    return `🚫 Acabou: ${atuais.map(a => [a.ref ? (a.ref.secreta ? 'uma habilidade' : a.ref.nome) : '', a.atributo ? rotuloAtributoAnulavel(a.atributo) : ''].filter(Boolean).join(' e ')).join('; ')} volta(m) a valer.`;
}
