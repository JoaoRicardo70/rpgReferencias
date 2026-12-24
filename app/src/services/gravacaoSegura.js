// ==========================================
// 💾 GRAVAÇÃO À PROVA DE QUEDA: cada pedaço da gravação (1 s) e cada trecho já transcrito vão para o banco do navegador
// (IndexedDB) enquanto a mesa acontece. Se o app fechar, travar ou o PC dormir, a sessão fica guardada e o Gravador oferece
// recuperar o arquivo e a transcrição na próxima vez. Ao encerrar normalmente, tudo é baixado e apagado daqui.
// Nada vai para a nuvem. O armazém é trocável (testes usam um em memória).
// ==========================================

const NOME_BANCO = 'rpgGravacoes';
const VERSAO_BANCO = 1;

function abrirBanco() {
    return new Promise((resolver, rejeitar) => {
        if (typeof indexedDB === 'undefined') { rejeitar(new Error('sem IndexedDB')); return; }
        const pedido = indexedDB.open(NOME_BANCO, VERSAO_BANCO);
        pedido.onupgradeneeded = () => {
            const banco = pedido.result;
            if (!banco.objectStoreNames.contains('sessoes')) banco.createObjectStore('sessoes');
            if (!banco.objectStoreNames.contains('pedacos')) banco.createObjectStore('pedacos');
        };
        pedido.onsuccess = () => resolver(pedido.result);
        pedido.onerror = () => rejeitar(pedido.error);
    });
}

function comoPromessa(pedido) {
    return new Promise((resolver, rejeitar) => { pedido.onsuccess = () => resolver(pedido.result); pedido.onerror = () => rejeitar(pedido.error); });
}

// Escrita só conta quando a transação termina de verdade (um disco cheio aborta a transação DEPOIS do sucesso do pedido).
function escrever(loja, operar) {
    return new Promise((resolver, rejeitar) => {
        const tx = loja.transaction;
        operar(loja);
        tx.oncomplete = () => resolver();
        tx.onabort = () => rejeitar(tx.error || new Error('gravação abortada'));
        tx.onerror = () => rejeitar(tx.error || new Error('erro ao gravar'));
    });
}

// Armazém do IndexedDB: { por, pegar, listar(store, prefixo) -> [[chave, valor]], apagar(store, prefixoOuChave) }.
export function criarArmazemIDB() {
    let bancoP = null;
    const banco = () => { if (!bancoP) bancoP = abrirBanco().catch((e) => { bancoP = null; throw e; }); return bancoP; };
    const loja = async (nome, modo) => (await banco()).transaction(nome, modo).objectStore(nome);
    return {
        async por(nome, chave, valor) { await escrever(await loja(nome, 'readwrite'), (l) => l.put(valor, chave)); },
        async pegar(nome, chave) { return comoPromessa((await loja(nome, 'readonly')).get(chave)); },
        async listar(nome, prefixo = '') {
            const l = await loja(nome, 'readonly');
            const faixa = prefixo ? IDBKeyRange.bound(prefixo, `${prefixo}\uffff`) : undefined;
            const [chaves, valores] = await Promise.all([comoPromessa(l.getAllKeys(faixa)), comoPromessa(l.getAll(faixa))]);
            return chaves.map((c, i) => [c, valores[i]]);
        },
        async apagar(nome, prefixo) {
            await escrever(await loja(nome, 'readwrite'), (l) => l.delete(IDBKeyRange.bound(prefixo, `${prefixo}\uffff`)));
        },
    };
}

let armazemPadrao = null;
const armazemAtual = () => { if (!armazemPadrao) armazemPadrao = criarArmazemIDB(); return armazemPadrao; };
export function usarArmazemDeGravacao(armazem) { armazemPadrao = armazem; }

const chavePedaco = (id, seq) => `${id}|${String(seq).padStart(8, '0')}`;

// Começa uma sessão guardada. meta: { inicio, tipo, extensao, mesa, nome }. Devolve o id (ou null se o navegador não deixar).
export async function iniciarSessaoSegura(meta = {}) {
    const id = `g${meta.inicio || Date.now()}`;
    try { await armazemAtual().por('sessoes', id, { ...meta, id, linhas: [], participantes: [] }); return id; } catch (e) { return null; }
}

export async function guardarPedacoSeguro(id, seq, blob) {
    if (!id || !blob) return false;
    try { await armazemAtual().por('pedacos', chavePedaco(id, seq), blob); return true; } catch (e) { return false; }
}

// Junta ao que já estava (ex.: as falas transcritas até agora).
export async function atualizarSessaoSegura(id, mudar) {
    if (!id) return;
    try {
        const a = armazemAtual();
        const atual = (await a.pegar('sessoes', id)) || { id };
        await a.por('sessoes', id, typeof mudar === 'function' ? mudar(atual) : { ...atual, ...mudar });
    } catch (e) { /* sem banco: segue só na memória */ }
}

// O arquivo inteiro, na ordem, a partir dos pedaços guardados.
export async function montarArquivoSeguro(id) {
    const a = armazemAtual();
    const meta = await a.pegar('sessoes', id);
    const pedacos = await a.listar('pedacos', `${id}|`);
    pedacos.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
    const tipo = String((meta && meta.tipo) || 'video/webm').split(';')[0];
    const lista = pedacos.map(([chave, blob]) => ({ seq: Number(String(chave).split('|')[1]), blob }));
    return { meta, blob: new Blob(lista.map(p => p.blob), { type: tipo }), quantos: lista.length, pedacos: lista };
}

export async function apagarSessaoSegura(id) {
    if (!id) return;
    try { const a = armazemAtual(); await a.apagar('pedacos', `${id}|`); await a.apagar('sessoes', id); } catch (e) { /* tanto faz */ }
}

// Sessões que não foram encerradas (o app caiu no meio). Ignora a que está gravando agora.
export async function listarSessoesInterrompidas(idAtual = null) {
    try {
        const sessoes = await armazemAtual().listar('sessoes');
        return sessoes.map(([, v]) => v).filter(v => v && v.id && v.id !== idAtual).sort((a, b) => (a.inicio || 0) - (b.inicio || 0));
    } catch (e) { return []; }
}
