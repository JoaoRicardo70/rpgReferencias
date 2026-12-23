// ==========================================
// 🔑 CHAVES DA SEXTA-FEIRA POR PESSOA — lógica pura (sem React/Firebase).
//
// Cada um pode pôr a PRÓPRIA chave do Gemini (e da voz da Microsoft/Azure). Ela fica só no navegador de quem colou
// (localStorage, chave `rpgSextaChave_{conta}`, ver donoDaChave): ninguém mais da mesa consegue ler.
// A chave da MESA (mesas/{id}/sextaFeira/config, cadastrada pelo Mestre) continua existindo:
//   • o Mestre/Co-Mestre sempre pode usá-la (é dele);
//   • os jogadores só a usam se o Mestre ligar "Emprestar a chave da mesa" (config.emprestarParaJogadores) e se
//     não tiverem a própria.
// A chave própria sempre vem antes da da mesa. Gemini e voz são decididos separadamente.
// O store (stores/useStore.js) guarda as duas configs e põe em `sextaFeiraConfig` a que vale (combinarConfigSexta),
// então quem só lê `sextaFeiraConfig` não precisa saber de onde a chave veio.
// ==========================================

export const PREFIXO_CHAVE_PESSOAL = 'rpgSextaChave_';
const LIMITE_CHAVE = 200;
const LIMITE_MODELO = 80;
const LIMITE_REGIAO = 40;

const texto = (v, max) => String(v ?? '').trim().slice(0, max);
const nomeSeguro = (nome) => String(nome ?? '').replace(/[.#$[\]/]/g, '_').trim();

// De quem é a chave: a CONTA logada (o nick do login), não o personagem em jogo; sem login, o nome em jogo.
// Assim o Mestre que troca para um NPC (Troca Rápida) e quem tem vários personagens continuam com a mesma chave.
export const donoDaChave = (userLogado, meuNome) => String(userLogado || meuNome || '').trim();

export const chaveLocalPessoal = (nome) => (nomeSeguro(nome) ? `${PREFIXO_CHAVE_PESSOAL}${nomeSeguro(nome)}` : '');

// { chaveGemini?, modelo?, chaveAzure?, regiaoAzure? } com só o que veio preenchido; null se não sobrou nada.
export function normalizarConfigPessoal(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const saida = {};
    const gemini = texto(bruto.chaveGemini, LIMITE_CHAVE);
    if (gemini) {
        saida.chaveGemini = gemini;
        const modelo = texto(bruto.modelo, LIMITE_MODELO);
        if (modelo) saida.modelo = modelo;
    }
    const azure = texto(bruto.chaveAzure, LIMITE_CHAVE);
    const regiao = texto(bruto.regiaoAzure, LIMITE_REGIAO).toLowerCase();
    if (azure && regiao) { saida.chaveAzure = azure; saida.regiaoAzure = regiao; }
    return Object.keys(saida).length ? saida : null;
}

// Lê/grava no localStorage de quem está jogando. Sem localStorage (modo privado bloqueado): segue sem chave própria.
export function lerConfigPessoal(nome, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    const k = chaveLocalPessoal(nome);
    if (!k || !armazenamento) return null;
    try { return normalizarConfigPessoal(JSON.parse(armazenamento.getItem(k) || 'null')); } catch (e) { return null; }
}

// Devolve a config guardada, null se ficou sem chave, ou { erro: true } se o navegador recusou.
export function gravarConfigPessoal(nome, config, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    const k = chaveLocalPessoal(nome);
    if (!k || !armazenamento) return null;
    const limpa = normalizarConfigPessoal(config);
    try {
        if (limpa) armazenamento.setItem(k, JSON.stringify(limpa));
        else armazenamento.removeItem(k);
    } catch (e) { return { erro: true }; }
    return limpa;
}

// O Mestre empresta a chave da mesa para quem não tem a própria?
export const mesaEmpresta = (mesa) => !!(mesa && mesa.emprestarParaJogadores === true);

// A config que vale para quem está jogando: { chaveGemini?, modelo?, chaveAzure?, regiaoAzure?, origemGemini?, origemAzure? } ou null.
// `souMestre` = papel verdadeiro (Mestre/Co-Mestre, mesmo em Modo Jogador): ele é o dono da chave da mesa.
export function combinarConfigSexta({ mesa = null, pessoal = null, souMestre = false } = {}) {
    const m = mesa && typeof mesa === 'object' ? mesa : {};
    const p = normalizarConfigPessoal(pessoal) || {};
    const podeUsarMesa = !!souMestre || mesaEmpresta(m);
    let gemini = {};
    if (p.chaveGemini) gemini = { chaveGemini: p.chaveGemini, origemGemini: 'pessoal', ...((p.modelo || m.modelo) ? { modelo: p.modelo || String(m.modelo) } : {}) };
    else if (podeUsarMesa && m.chaveGemini) gemini = { chaveGemini: String(m.chaveGemini), origemGemini: 'mesa', ...(m.modelo ? { modelo: String(m.modelo) } : {}) };
    let voz = {};
    if (p.chaveAzure && p.regiaoAzure) voz = { chaveAzure: p.chaveAzure, regiaoAzure: p.regiaoAzure, origemAzure: 'pessoal' };
    else if (podeUsarMesa && m.chaveAzure && m.regiaoAzure) voz = { chaveAzure: String(m.chaveAzure), regiaoAzure: String(m.regiaoAzure), origemAzure: 'mesa' };
    const saida = { ...gemini, ...voz };
    return Object.keys(saida).length ? saida : null;
}

// "🔑 Sua chave" / "🤝 Chave da mesa" / "💤 Sem chave" — para mostrar de onde vem cada uma.
export function descreverOrigem(origem) {
    if (origem === 'pessoal') return '🔑 sua chave';
    if (origem === 'mesa') return '🤝 chave da mesa';
    return '💤 sem chave';
}
