// ==========================================
// 🎯 VERTENTES — lista ÚNICA (Hierarquia da Alma, Grimório e Sexta-Feira) e a influência delas por NÍVEL. Lógica pura, sem imports pesados.
//   Três níveis: ✨ Poder (1) < ♾️ Infinity (2) < 🌌 Singularidade (3). As quatro Vertentes valem para os três; o nível é o que muda
//   o quanto ela pesa no personagem. Poder é genérico (vários podem ter Poder de Fogo); Infinity e Singularidade de um mesmo
//   elemento/conceito, só um personagem da mesa tem.
//   • 📈 Acumulativo: Stacks por Turno ganham +nível por turno (além do +1 de sempre); a Adaptação já rende mais por nível (origemAdaptacao).
//   • 🌪️ Elemental: o Domínio do elemento oficial nunca fica abaixo de um piso (Poder 3, Infinity 6, Singularidade 9).
//   • 🧩 Conceitual: Leis da Cena (core/leisDaCena.js): quantas ao mesmo tempo, a força e quem é obrigado a obedecer.
//   • 🛠️ Utilitário: quantas cópias a Matriz guarda (core/matrizCopias.js).
// ==========================================

export const VERTENTES = [
    { id: 'Acumulativo', rotulo: 'Acumulativo', icone: '📈', dica: 'Cresce com o tempo: Stacks por Turno e Adaptação.' },
    { id: 'Elemental', rotulo: 'Elemental', icone: '🌪️', dica: 'Domínio absoluto de forças e natureza.' },
    { id: 'Conceitual', rotulo: 'Conceitual', icone: '🧩', dica: 'Quebra regras absolutas: decreta Leis da Cena.' },
    { id: 'Utilitario', rotulo: 'Utilitário', icone: '🛠️', dica: 'Hackers da realidade: Mimetismo, cópia e anulação.' },
];
export const IDS_VERTENTE = VERTENTES.map(v => v.id);

export const NIVEIS_HIERARQUIA = [
    { id: 'poder', nivel: 1, rotulo: 'Poder', icone: '✨' },
    { id: 'infinity', nivel: 2, rotulo: 'Infinity', icone: '♾️' },
    { id: 'singularidade', nivel: 3, rotulo: 'Singularidade', icone: '🌌' },
];
const POR_NIVEL_ID = Object.fromEntries(NIVEIS_HIERARQUIA.map(n => [n.id, n]));
const GRAUS = new Set(['0', '1', '2', '3']);

const texto = (v) => String(v == null ? '' : v).trim();
const semAcento = (s) => texto(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Aceita 'Utilitário', 'utilitario', 'ELEMENTAL'... e devolve o id ('' se não é Vertente).
export function idVertente(valor) {
    const v = semAcento(valor);
    return VERTENTES.find(x => semAcento(x.id) === v || semAcento(x.rotulo) === v)?.id || '';
}
export const infoVertente = (valor) => VERTENTES.find(v => v.id === idVertente(valor)) || null;

// O nível está liberado na ficha (selo do Mestre)?
export function nivelLiberado(ficha, nivelId) {
    const h = ficha?.hierarquia || {};
    if (nivelId === 'singularidade') return GRAUS.has(String(h.singularidade ?? ''));
    return h[nivelId] === true;
}

// O nível mais alto da Hierarquia que a ficha tem (0 = Mundano). Usado também como "autoridade" diante de Leis da Cena.
export function nivelHierarquico(ficha) {
    return NIVEIS_HIERARQUIA.reduce((m, n) => (nivelLiberado(ficha, n.id) ? Math.max(m, n.nivel) : m), 0);
}

// Cada nível liberado com Vertente escolhida: [{ nivelId, nivel, vertente, elemento, nome }].
export function vertentesDaFicha(ficha) {
    const h = ficha?.hierarquia || {};
    return NIVEIS_HIERARQUIA
        .filter(n => nivelLiberado(ficha, n.id) && idVertente(h[`${n.id}Vertente`]))
        .map(n => ({ nivelId: n.id, nivel: n.nivel, vertente: idVertente(h[`${n.id}Vertente`]), elemento: texto(h[`${n.id}Elemento`]), nome: texto(h[`${n.id}Nome`]) }));
}

// O nível mais alto em que a ficha tem esta Vertente (0 = não tem).
export function nivelDaVertente(ficha, vertente) {
    const id = idVertente(vertente);
    return vertentesDaFicha(ficha).reduce((m, v) => (v.vertente === id ? Math.max(m, v.nivel) : m), 0);
}

// ---------- Influência por nível ----------
export const PISO_DOMINIO_ELEMENTAL = { 1: 3, 2: 6, 3: 9 };
export const POTENCIA_LEI = { 1: 3, 2: 6, 3: 10 };
export const CAPACIDADE_MATRIZ = { 1: 2, 2: 4, 3: 6 };

// 📈 Stacks ganhos por turno: 1 + o nível do Acumulativo.
export const ganhoDeStacksPorTurno = (ficha) => 1 + nivelDaVertente(ficha, 'Acumulativo');
// 🧩 Quantas Leis da Cena ao mesmo tempo (0 = não decreta).
export const maximoDeLeis = (ficha) => nivelDaVertente(ficha, 'Conceitual');
// 🛠️ Quantas cópias a Matriz guarda (0 = sem Utilitário; o Mestre ainda pode registrar).
export const capacidadeDaMatriz = (ficha) => CAPACIDADE_MATRIZ[nivelDaVertente(ficha, 'Utilitario')] || 0;

// 🌪️ Piso do Domínio de um elemento: o maior piso entre os níveis Elementais cujo elemento oficial é este (0 = nenhum).
export function pisoDominioElemental(ficha, elemento) {
    const alvo = semAcento(elemento);
    if (!alvo) return 0;
    return vertentesDaFicha(ficha).reduce((m, v) => (v.vertente === 'Elemental' && semAcento(v.elemento) === alvo ? Math.max(m, PISO_DOMINIO_ELEMENTAL[v.nivel] || 0) : m), 0);
}

// Frase da influência da Vertente neste nível (para a página IV).
export function textoInfluencia(vertente, nivel, elemento = '') {
    const id = idVertente(vertente);
    const n = Number(nivel) || 0;
    if (!id || !n) return '';
    if (id === 'Acumulativo') return `Stacks por Turno ganham +${1 + n} por turno; a Adaptação rende mais a cada nível.`;
    if (id === 'Elemental') return `O Domínio de ${elemento || 'seu elemento'} nunca fica abaixo do nível ${PISO_DOMINIO_ELEMENTAL[n]}.`;
    if (id === 'Conceitual') return `Até ${n} Lei${n === 1 ? '' : 's'} da Cena ao mesmo tempo, força ${POTENCIA_LEI[n]}; ${n >= 3 ? 'ninguém está acima na Hierarquia; só não obedece quem tem mais Autoridade de Realidade que você.' : `quem está acima de ${POR_NIVEL_ID[NIVEIS_HIERARQUIA[n - 1].id].rotulo} na Hierarquia não obedece, nem quem tem mais Autoridade de Realidade que você.`}`;
    if (id === 'Utilitario') return `A Matriz guarda até ${CAPACIDADE_MATRIZ[n]} cópias com efeito.`;
    return '';
}

// ---------- Unicidade (Infinity e Singularidade) ----------
// Chave do "mesmo conceito": Elemental pelo elemento; as outras pelo nome. '' = sem como comparar (sem nome/elemento).
export function chaveDeUnicidade(vertente, elemento, nome) {
    const id = idVertente(vertente);
    if (id === 'Elemental' && semAcento(elemento)) return `elemental:${semAcento(elemento)}`;
    if (semAcento(nome)) return `nome:${semAcento(nome)}`;
    return '';
}

// Outros personagens com o mesmo Infinity/Singularidade desta ficha: [{ nivelId, rotulo, outros: [nomes] }].
export function conflitosDeUnicidade(ficha, personagens, meuNome = '') {
    const limpar = (n) => texto(n).replace(/[.#$[\]/]/g, '_');
    const eu = limpar(meuNome);
    const saida = [];
    vertentesDaFicha(ficha).filter(v => v.nivelId !== 'poder').forEach((v) => {
        const chave = chaveDeUnicidade(v.vertente, v.elemento, v.nome);
        if (!chave) return;
        const outros = Object.keys(personagens || {}).filter((nome) => {
            const f = personagens[nome];
            if (!f || f === ficha || (eu && limpar(nome) === eu)) return false;
            return vertentesDaFicha(f).some(o => o.nivelId === v.nivelId && chaveDeUnicidade(o.vertente, o.elemento, o.nome) === chave);
        });
        if (outros.length > 0) {
            const rotulo = v.vertente === 'Elemental' && v.elemento ? `${POR_NIVEL_ID[v.nivelId].rotulo} de ${v.elemento}` : `${POR_NIVEL_ID[v.nivelId].rotulo} "${v.nome}"`;
            saida.push({ nivelId: v.nivelId, rotulo, outros });
        }
    });
    return saida;
}
