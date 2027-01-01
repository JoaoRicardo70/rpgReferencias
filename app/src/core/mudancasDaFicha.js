// ==========================================
// ↩️ O QUE MUDOU NA FICHA — lógica pura: compara a ficha antes e depois de uma ação, para gravar só os campos tocados na ficha de outra
// pessoa (caminhos do Firebase) e para DESFAZER sem apagar o que veio depois. Lista com o mesmo tamanho e os mesmos ids é comparada item a
// item; fora isso a lista inteira é um valor só.
// ==========================================
const ehObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const igual = (a, b) => assinatura(a) === assinatura(b);
// O Firebase devolve as chaves em outra ordem e apaga null, [] e {}: isso sozinho não é mudança.
function limpo(v) {
    if (Array.isArray(v)) { const l = v.map(limpo); return l.length ? l : undefined; }
    if (ehObjeto(v)) {
        const o = {};
        Object.keys(v).sort().forEach((k) => { const x = limpo(v[k]); if (x !== undefined) o[k] = x; });
        return Object.keys(o).length ? o : undefined;
    }
    return v === null ? undefined : v;
}
const assinatura = (v) => JSON.stringify(limpo(v)) ?? '';
const mesmosItens = (a, b) => a.length === b.length && a.every((x, i) => ehObjeto(x) && ehObjeto(b[i]) && x.id !== undefined && String(x.id) === String(b[i].id));

// → [{ caminho: ['poderes', 2, 'ativa'], antes, depois }] (undefined = não existia).
export function mudancasDaFicha(antes, depois, base = []) {
    const [a, d] = [antes || {}, depois || {}];
    const chaves = Array.isArray(a) ? a.map((_, i) => i) : [...new Set([...Object.keys(a), ...Object.keys(d)])];
    return chaves.flatMap((k) => {
        const [x, y] = [a[k], d[k]];
        if (igual(x, y)) return [];
        const caminho = [...base, k];
        if ((ehObjeto(x) && ehObjeto(y)) || (Array.isArray(x) && Array.isArray(y) && mesmosItens(x, y))) return mudancasDaFicha(x, y, caminho);
        return [{ caminho, antes: x, depois: y }];
    });
}

// Caminhos do Firebase para salvarCamposPersonagem ({ 'vida/atual': 10 }; null apaga).
export const camposDasMudancas = (mudancas) => Object.fromEntries(mudancas.map(m => [m.caminho.join('/'), m.depois === undefined ? null : m.depois]));

const ler = (ficha, caminho) => caminho.reduce((v, k) => (v === undefined || v === null ? undefined : v[k]), ficha);
// Valores que seguem mudando na luta (Vida, energia, Fadiga, Ações): desfazer devolve a diferença, sem apagar o que veio depois.
const SOMAVEL = new Set(['atual', 'fadigaExtra']);
const VITAIS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
const ehEstado = (caminho) => caminho[0] === 'condicoes' || caminho[0] === 'duracaoEstados';
const condicoes = (ficha) => (Array.isArray(ficha && ficha.condicoes) ? ficha.condicoes : []);
// Um estado é a marca E o prazo: voltam sempre juntos (sem o prazo ele viraria permanente).
const lerEstado = (ficha, id) => { const c = condicoes(ficha).find(x => x && x.id === id); return c ? { marca: c, prazo: ((ficha && ficha.duracaoEstados) || {})[id] } : null; };
function gravarEstado(ficha, id, v) {
    const resto = condicoes(ficha).filter(x => !x || x.id !== id);
    const prazos = { ...(ficha.duracaoEstados || {}) };
    delete prazos[id];
    if (v && v.prazo) prazos[id] = v.prazo;
    ficha.condicoes = v ? [...resto, v.marca] : resto;
    if (Object.keys(prazos).length) ficha.duracaoEstados = prazos; else delete ficha.duracaoEstados;
}

// O que guardar para DESFAZER: de qual item é cada caminho que passa por uma lista, os estados um a um e, quando o máximo novo
// muda a notação da barra (core/vitals.js: a mesma energia escrita com outra potência de 10), quanto vale a conversão: `escalaDe(ficha, 'mana')`.
export function paraDesfazer(antes, depois, mudancas, escalaDe = null) {
    const estados = mudancas.some(m => ehEstado(m.caminho)) ? [...new Set([...condicoes(antes), ...condicoes(depois)].filter(Boolean).map(c => c.id))] : [];
    return [
        ...mudancas.filter(m => !ehEstado(m.caminho)).map((m) => {
            const ids = m.caminho.map((_, i) => m.caminho.slice(0, i + 1)).filter(c => typeof c[c.length - 1] === 'number').map(c => [c, String((ler(depois, c) || {}).id)]);
            const vital = escalaDe && m.caminho.length === 2 && m.caminho[1] === 'atual' && m.caminho[0] !== 'acoes';
            return { ...m, ...(ids.length ? { ids } : {}), ...(vital ? { razao: 10 ** (escalaDe(depois, m.caminho[0]) - escalaDe(antes, m.caminho[0])) } : {}) };
        }),
        ...estados.map(id => ({ estado: id, antes: lerEstado(antes, id), depois: lerEstado(depois, id) })).filter(e => !igual(e.antes, e.depois)),
    ];
}

// Desfaz no rascunho. A lista que continha o item precisa ter o mesmo item naquela posição. Devolve { voltaram, ficaram } (quantos).
export function desfazerMudancas(ficha, mudancas, tetoDe = null) {
    let voltaram = 0;
    let ficaram = 0;
    const exatos = new Set(); // voltaram ao valor de antes: estes não precisam do corte no máximo
    const acoes = [];
    const tetos0 = tetoDe ? VITAIS.map(k => [k, tetoDe(ficha, k)]) : [];
    const porDiferenca = new Set();
    [...mudancas].reverse().forEach(({ caminho, antes, depois, ids, razao = 1, estado }) => {
        if (estado) {
            const agora = lerEstado(ficha, estado);
            // O prazo pode ter andado; outra carga ou a saída do estado é mudança de verdade.
            if (!igual(agora && agora.marca, depois && depois.marca)) { ficaram += 1; return; }
            gravarEstado(ficha, estado, antes);
            voltaram += 1;
            return;
        }
        const pai = ler(ficha, caminho.slice(0, -1));
        const k = caminho[caminho.length - 1];
        const fora = (ids || []).some(([c, id]) => String((ler(ficha, c) || {}).id) !== id);
        if (fora || (caminho.length > 1 && (pai === undefined || pai === null))) { ficaram += 1; return; }
        const agora = pai[k];
        if (igual(agora, depois)) { if (antes === undefined) delete pai[k]; else pai[k] = antes; if (k === 'atual') exatos.add(caminho[0]); voltaram += 1; return; }
        if (SOMAVEL.has(k) && [agora, antes, depois].every(n => Number.isFinite(Number(n ?? 0)))) {
            pai[k] = Math.max(0, Number(agora ?? 0) * razao + Number(antes ?? 0) - Number(depois ?? 0) * razao);
            if (k === 'atual') { if (caminho[0] === 'acoes') acoes.push(pai); else porDiferenca.add(caminho[0]); }
            voltaram += 1;
            return;
        }
        ficaram += 1;
    });
    acoes.forEach((a) => { if (Number(a.max) >= 0 && a.atual > Number(a.max)) a.atual = Number(a.max); });
    // O máximo voltou a ser o de antes (ou a diferença passou dele): a barra não fica acima.
    tetos0.forEach(([k, teto0]) => {
        const teto = Number(tetoDe(ficha, k));
        if (!ficha[k] || !(teto > 0) || exatos.has(k) || !(porDiferenca.has(k) || teto < teto0)) return;
        if (Number(ficha[k].atual) > teto) ficha[k].atual = teto;
    });
    return { voltaram, ficaram };
}
