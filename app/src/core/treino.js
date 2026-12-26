// ==========================================
// 🏋️ TREINO — lógica pura. Um personagem treina de 1 a 4 itens de ficha.poderes durante um tempo da história:
//   ficha.treinos = [{ id, nome, itens: [{ id, nome, inicial }], meta, feito, maestriaFinal, prestigio, desbloqueios: [{ id, texto, liberado }],
//                      registros: [{ ts, dias, nota? }], prestigioDado? }]
// `meta` e `feito` são dias da história. Só o Mestre avança o treino. Conforme avança:
//   Maestria   de cada item vai do valor inicial até `maestriaFinal` (nunca baixa o que subiu por outro motivo).
//   Sincronia  (treino de 2 ou mais Formas) = % concluída. É a Maestria de usar AQUELES itens juntos: core/fadiga.js usa a maior entre
//              ela e a média das Maestrias quando tudo que está ligado faz parte do treino.
// O Prestígio do fim do treino sai pelo caminho de sempre (services/prestigioMestre.js, motivo "treino").
// ==========================================
export const MAX_ITENS_TREINO = 4;
export const LIMITE_TREINOS = 10;
export const LIMITE_NOME_TREINO = 60;
export const LIMITE_NOTA_TREINO = 160;
export const LIMITE_DIAS_TREINO = 100000;
export const LIMITE_DESBLOQUEIOS = 10;
export const MAX_REGISTROS_TREINO = 30;

const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const preso = (v, min, max) => Math.min(max, Math.max(min, num(v)));
const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const umaCasa = (v) => Math.round(v * 10) / 10;

export function normalizarTreino(t) {
    if (!t || typeof t !== 'object') return null;
    const itens = lista(t.itens).filter(i => i.id !== undefined && i.id !== null && i.id !== '').slice(0, MAX_ITENS_TREINO)
        .map(i => ({ id: String(i.id), nome: texto(i.nome, 80) || 'Sem nome', inicial: preso(i.inicial, 0, 100) }));
    if (!t.id || itens.length === 0) return null;
    const meta = Math.max(1, Math.round(preso(t.meta, 1, LIMITE_DIAS_TREINO)));
    return {
        id: String(t.id), nome: texto(t.nome, LIMITE_NOME_TREINO) || 'Treino', itens, meta, feito: umaCasa(preso(t.feito, 0, meta)),
        maestriaFinal: preso(t.maestriaFinal, 0, 100), prestigio: Math.floor(preso(t.prestigio, 0, 100000)),
        desbloqueios: lista(t.desbloqueios).map(d => ({ id: String(d.id || ''), texto: texto(d.texto, LIMITE_NOTA_TREINO), liberado: d.liberado === true })).filter(d => d.id && d.texto).slice(0, LIMITE_DESBLOQUEIOS),
        registros: lista(t.registros).filter(r => num(r.dias) !== 0).map(r => ({ ts: num(r.ts), dias: num(r.dias), ...(texto(r.nota, LIMITE_NOTA_TREINO) ? { nota: texto(r.nota, LIMITE_NOTA_TREINO) } : {}) })).slice(-MAX_REGISTROS_TREINO),
        ...(t.prestigioDado === true ? { prestigioDado: true } : {}),
    };
}
export const listaDeTreinos = (ficha) => lista(ficha && ficha.treinos).map(normalizarTreino).filter(Boolean).slice(0, LIMITE_TREINOS);

export const progressoDoTreino = (t) => Math.min(100, Math.floor((Math.round(t.feito * 10) * 10) / t.meta));
export const treinoConcluido = (t) => t.feito >= t.meta;

const acharPoder = (ficha, id) => lista(ficha && ficha.poderes).find(p => String(p.id) === String(id)) || null;
// Só Formas entram na conta da Fadiga: com menos de duas no treino, a Sincronia não teria efeito.
export const temSincronia = (t, ficha) => t.itens.filter(i => String(acharPoder(ficha, i.id)?.categoria || '').toLowerCase() === 'forma').length >= 2;
// Maestria que o treino dá a um item com `feito` dias.
const maestriaEm = (t, item, feito) => umaCasa(item.inicial + Math.max(0, t.maestriaFinal - item.inicial) * (feito / t.meta));

// Itens que dá para treinar: os que ficam ligados e usam Maestria.
export const itensParaTreinar = (ficha) => lista(ficha && ficha.poderes).filter(p => p.id !== undefined && p.uso !== 'direto');

// Cria no rascunho Immer. Devolve { ok, id } ou { ok: false, motivo }.
export function criarTreino(ficha, { nome, ids, meta, maestriaFinal = 100, prestigio = 0, agora = Date.now() } = {}) {
    const itens = [...new Set((ids || []).map(String))].map(id => itensParaTreinar(ficha).find(p => String(p.id) === id)).filter(Boolean);
    if (itens.length < 1 || itens.length > MAX_ITENS_TREINO) return { ok: false, motivo: `Escolha de 1 a ${MAX_ITENS_TREINO} itens para treinar.` };
    if (!(num(meta) >= 1)) return { ok: false, motivo: 'Diga quantos dias da história o treino leva.' };
    const atuais = listaDeTreinos(ficha);
    if (atuais.length >= LIMITE_TREINOS) return { ok: false, motivo: `A ficha já tem ${LIMITE_TREINOS} treinos.` };
    const novo = normalizarTreino({
        id: `tr${agora}`, nome: texto(nome, LIMITE_NOME_TREINO) || itens.map(p => p.nome || 'Sem nome').join(' + '), meta, feito: 0, maestriaFinal, prestigio,
        itens: itens.map(p => ({ id: String(p.id), nome: p.nome, inicial: p.maestria })),
    });
    ficha.treinos = [...atuais, novo];
    return { ok: true, id: novo.id };
}

function mudarTreino(ficha, id, mudar) {
    const treinos = listaDeTreinos(ficha);
    const t = treinos.find(x => x.id === String(id));
    if (!t || mudar(t) === false) return null;
    ficha.treinos = treinos;
    return t;
}

// Soma dias (negativo corrige um engano). A Maestria acompanha; se alguém a mudou à mão, avançar só sobe e corrigir não mexe.
// Devolve { dias (os que valeram), concluiu } ou null.
export function avancarTreino(ficha, id, dias, { nota = '', agora = Date.now() } = {}) {
    let saida = null;
    mudarTreino(ficha, id, (t) => {
        const antes = t.feito;
        const depois = umaCasa(preso(antes + num(dias), 0, t.meta));
        if (depois === antes) return false;
        t.feito = depois;
        t.itens.forEach((item) => {
            const p = acharPoder(ficha, item.id);
            if (!p) return;
            const atual = preso(p.maestria, 0, 100);
            const novo = maestriaEm(t, item, depois);
            if (atual === maestriaEm(t, item, antes) || (depois > antes && novo > atual)) p.maestria = novo;
        });
        const n = texto(nota, LIMITE_NOTA_TREINO);
        t.registros = [...t.registros, { ts: agora, dias: umaCasa(depois - antes), ...(n ? { nota: n } : {}) }].slice(-MAX_REGISTROS_TREINO);
        saida = { dias: umaCasa(depois - antes), concluiu: depois >= t.meta && antes < t.meta };
        return true;
    });
    return saida;
}

// false se já estava assim (o botão clicado duas vezes não dá duas vezes).
export const marcarPrestigioDado = (ficha, id, dado = true) => !!mudarTreino(ficha, id, (t) => {
    if (!!t.prestigioDado === dado) return false;
    if (dado) t.prestigioDado = true; else delete t.prestigioDado;
    return true;
});
export function apagarTreino(ficha, id) {
    const resto = listaDeTreinos(ficha).filter(t => t.id !== String(id));
    ficha.treinos = resto;
}

export function adicionarDesbloqueio(ficha, id, frase, agora = Date.now()) {
    const limpo = texto(frase, LIMITE_NOTA_TREINO);
    return !!limpo && !!mudarTreino(ficha, id, (t) => {
        if (t.desbloqueios.length >= LIMITE_DESBLOQUEIOS) return false;
        t.desbloqueios = [...t.desbloqueios, { id: `d${agora}`, texto: limpo, liberado: false }];
        return true;
    });
}
export const alternarDesbloqueio = (ficha, id, idDesbloqueio) => !!mudarTreino(ficha, id, (t) => { t.desbloqueios = t.desbloqueios.map(d => (d.id === idDesbloqueio ? { ...d, liberado: !d.liberado } : d)); });
export const removerDesbloqueio = (ficha, id, idDesbloqueio) => !!mudarTreino(ficha, id, (t) => { t.desbloqueios = t.desbloqueios.filter(d => d.id !== idDesbloqueio); });

// Maestria de usar juntas as Formas ligadas agora (0 = nenhum treino cobre todas elas).
export function sincroniaDasFormas(ficha, formasLigadas) {
    if (!ficha || !ficha.treinos || !Array.isArray(formasLigadas) || formasLigadas.length < 2) return 0;
    const ids = formasLigadas.map(p => String(p.id));
    return listaDeTreinos(ficha).filter(t => ids.every(id => t.itens.some(i => i.id === id)))
        .reduce((m, t) => Math.max(m, progressoDoTreino(t)), 0);
}
