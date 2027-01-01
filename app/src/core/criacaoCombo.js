// ==========================================
// 🥋 COMBO, FOLLOW UP E TIER LIST SEM A IA — lógica pura, criações de core/criacaoGuiada.js. "crie um combo: Soco, Chute (acerto +2),
// Bola Ardente" → golpes na ordem, ligados ao que existe na ficha pelo nome, com os bônus que somam a cada golpe (core/combos.js). O
// Follow Up tem níveis que sobem com os Combos finalizados. A Tier List (só Mestre) sai dos ranks ditos ou do Poder de cada um.
// ==========================================
import { lerMecanicas, normal, textoDoBonus, textoDoBonusInteiro } from './mecanicasTexto.js';
import { ACOES_GOLPE, LIMITES } from './combos.js';
import { acharItemPorNome } from './sextaLocal.js';
import { IDS_RANKS } from './sextaFeiraCriacao.js';

const cortar = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const ACAO = { bonus: 'bonus', reacao: 'reacao', acao: 'padrao' };
const TIPO_DO_CAMPO = { poderes: 'habilidade', ataquesElementais: 'tecnica', inventario: 'arma' };
const SEM = /^(?:nenhum|nenhuma|nao|nada|sem(?: bonus)?|pular|pula)$/;

// Bônus de Combo só aceita condição em dado de dano: com outra condição ele valeria sempre, então fica de fora.
function buffsDe(m) {
    const todos = (m.bonus || []).slice(0, LIMITES.buffs);
    const servem = todos.filter(b => !b.quando || b.atributo === 'dano_dados');
    return { buffs: servem.map(b => ({ nome: cortar(textoDoBonus(b), 60), ...b, propriedade: b.propriedade === 'mult' ? 'mgeral' : b.propriedade })), fora: todos.filter(b => !servem.includes(b)).map(textoDoBonusInteiro) };
}
// Um golpe pelo nome: se for algo da ficha, entra ligado a ele (e com a ação dele).
function ligarGolpe(nome, ficha) {
    const limpo = cortar(nome, LIMITES.nome);
    const achado = ficha ? acharItemPorNome(ficha, limpo, { parcial: limpo.length >= 5 }) : null;
    const tipo = achado && (achado.campo !== 'inventario' || achado.item.tipo === 'arma') ? TIPO_DO_CAMPO[achado.campo] : null;
    if (!tipo) return { nome: limpo, tipo: 'livre', acao: 'padrao' };
    return { nome: cortar(achado.item.nome, LIMITES.nome), tipo, ...(achado.item.id !== undefined && achado.item.id !== null ? { refId: String(achado.item.id) } : {}), acao: ACAO[achado.item.tipoAcao] || 'padrao' };
}
// "1. Soco → Chute (acerto +2, ação bônus), Bola Ardente" → golpes em ordem. `fora`: o que foi dito e não tem mecânica.
export function lerGolpes(texto, ficha = null) {
    const dentro = [];
    const protegido = String(texto || '').slice(0, 1500).replace(/[([]([^)\]]*)[)\]]/g, (_, x) => ` «${dentro.push(x) - 1}» `);
    let partes = protegido.replace(/\s+(?=\d{1,2}\s*[.)]\s)/g, '\n').split(/\s*(?:→|->|=>|>|;|\n|,|\+(?=\s*\p{L}))\s*|\s+(?:e\s+)?(?:depois|em seguida|ent[aã]o)\s+|\s+(?:e\s+)?(?:termina(?:ndo)?|finaliza(?:ndo)?|fecha(?:ndo)?)\s+com\s+/iu)
        .map(p => p.replace(/^\s*(?:\d{1,2}\s*[.)ºª-]|[-•*]|e\s)\s*/u, '').replace(/^(?:e\s+)?(?:depois|ent[aã]o|em seguida|por fim|por [uú]ltimo|finalmente)\s+/iu, '').replace(/^(?:com|um|uma)\s+/iu, '').trim()).filter(Boolean);
    const ultima = partes[partes.length - 1] || '';
    const semMarca = ultima.replace(/«\d+»/g, '').trim();
    if (/\se\s/.test(ultima) && !(ficha && acharItemPorNome(ficha, semMarca, { parcial: false }))) { const i = ultima.lastIndexOf(' e '); partes = [...partes.slice(0, -1), ultima.slice(0, i), ultima.slice(i + 3)].map(p => p.trim()).filter(Boolean); }
    const fora = [];
    const golpes = partes.map((p) => {
        let extra = [...p.matchAll(/«(\d+)»/g)].map(x => dentro[Number(x[1])]).join(', ');
        let nome = p.replace(/«\d+»/g, ' ').replace(/\s+/g, ' ').trim();
        const solto = /\s+(?:com|dando|que d[aá])\s+(.*\d.*)$/iu.exec(nome);
        if (solto && (lerMecanicas(solto[1]).bonus || []).length) { extra = [extra, solto[1]].filter(Boolean).join(', '); nome = nome.slice(0, solto.index).trim(); }
        if (!(ficha && acharItemPorNome(ficha, nome, { parcial: false }))) nome = nome.replace(/^(?:o|a|os|as)\s+(?=\p{L}{3})/u, ''); // "A Lâmina" é nome; "o Soco" é a frase
        if (!nome) return null;
        const m = extra ? lerMecanicas(extra) : {};
        const { buffs, fora: semLugar } = buffsDe(m);
        fora.push(...semLugar, ...(m.semMecanica || []));
        if (extra && !buffs.length && !semLugar.length && !m.acao) fora.push(extra.trim());
        return { ...ligarGolpe(nome, ficha), ...(m.acao ? { acao: m.acao === 'livre' ? 'padrao' : m.acao } : {}), ...(buffs.length ? { buffs } : {}) };
    }).filter(Boolean);
    return { golpes: golpes.slice(0, LIMITES.passos + 1), fora, sobrou: Math.max(0, golpes.length - LIMITES.passos - 1) };
}
export const textoDosGolpes = (golpes) => golpes.map(g => `${g.nome}${(g.buffs || []).length ? ` (${g.buffs.map(textoDoBonus).join(', ')})` : ''}`).join(' → ');
function golpesDaFicha(ficha) {
    const ataques = [...listaDe(ficha && ficha.ataquesElementais).filter(t => t.nome && (Number(t.dadosExtraQtd) || 0) > 0), ...listaDe(ficha && ficha.poderes).filter(p => p.nome && p.categoria !== 'forma' && (Number(p.dadosQtd) || 0) > 0)];
    return ataques.map(x => cortar(x.nome, LIMITES.nome)).filter(n => !/[,;>→+]/.test(n));
}
const semente = (t) => [...String(t || '')].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
const NOMES = ['Dança das Lâminas', 'Sequência Carmesim', 'Passos do Trovão', 'Cerco Sem Fim', 'Ritmo da Ruína', 'Espiral de Impacto'];
const inventou = (t, pulou) => pulou || /^(?:inventa|invente|voce|escolhe|gera|qualquer)/.test(t);
const nomeLimpo = (r) => cortar(String(r || '').replace(/^["“]|["”]$/g, ''), LIMITES.nome);
const avisoDeFora = (fora) => (fora.length ? [`Não achei bônus de Combo para: ${[...new Set(fora)].join('; ')}. Ficou de fora.`] : []);

export const criacaoDeCombo = {
    rotulo: () => 'Combo', feminino: () => false,
    completar: (dados) => dados,
    etapa(c) {
        const d = c.dados || {};
        if (d.golpes === undefined) return 'golpes';
        if (d.nome === undefined) return 'nome';
        if (d.bonus === undefined && !lerGolpes(d.golpes).golpes.some(g => g.buffs)) return 'bonus';
        return 'pronto';
    },
    podeCriarJa: (c) => !!c.dados.golpes,
    resumo: (c, { ficha }) => [c.dados.golpes ? textoDosGolpes(lerGolpes(c.dados.golpes, ficha).golpes) : ''],
    pergunta(c, { ficha }) {
        switch (criacaoDeCombo.etapa(c)) {
            case 'golpes': {
                const daFicha = golpesDaFicha(ficha);
                return [`Quais golpes, em ordem? O primeiro inicia o Combo. Bônus vão entre parênteses: "Soco, Chute (acerto +2), Bola Ardente (ação bônus, 2d6 de dano extra)".${daFicha.length ? `\n\nDa ficha: ${daFicha.slice(0, 12).join(', ')}${daFicha.length > 12 ? '…' : ''}.` : ''}`, daFicha.length >= 2 ? [daFicha.slice(0, 3).join(', ')] : [], 'Quais golpes, em ordem? O primeiro inicia o Combo.'];
            }
            case 'nome': return ['Qual o nome do Combo?', ['Inventa você']];
            default: return ['Cada golpe que acerta dá algum bônus? Eles somam conforme o Combo avança.', ['Nenhum', 'Acerto +1', 'Evasiva +1', '1d10 de dano extra']];
        }
    },
    responder(c, resposta, { t, pulou, ficha }) {
        switch (criacaoDeCombo.etapa(c)) {
            case 'golpes': {
                const { golpes, sobrou } = lerGolpes(resposta, ficha);
                if (pulou || golpes.length < 2) return { aviso: 'Um Combo precisa de pelo menos dois golpes, separados por vírgula ou →.' };
                return { valor: String(resposta).trim().slice(0, 1500), aviso: sobrou ? `O Combo aceita até ${LIMITES.passos} golpes depois do primeiro: ${sobrou} ficaram de fora.` : '' };
            }
            case 'nome': return { valor: inventou(t, pulou) || !nomeLimpo(resposta) ? NOMES[semente(c.dados.golpes) % NOMES.length] : nomeLimpo(resposta) };
            default: {
                if (pulou || SEM.test(t)) return { valor: 'nenhum' };
                return buffsDe(lerMecanicas(resposta)).buffs.length ? { valor: cortar(resposta, 300) } : { aviso: 'Não achei um bônus que sirva em Combo. Ex.: "acerto +1", "evasiva +1", "1d10 de dano extra".' };
            }
        }
    },
    args(c, { ficha }) {
        const d = c.dados || {};
        const { golpes, fora } = lerGolpes(d.golpes, ficha);
        const geral = d.bonus && d.bonus !== 'nenhum' ? buffsDe(lerMecanicas(d.bonus)) : { buffs: [], fora: [] };
        const prontos = golpes.map(g => (g.buffs || !geral.buffs.length ? g : { ...g, buffs: geral.buffs }));
        const [iniciador, ...passos] = prontos;
        const soltos = prontos.filter(g => g.tipo === 'livre').map(g => g.nome);
        return {
            args: { nome: nomeLimpo(d.nome) || NOMES[semente(d.golpes) % NOMES.length], ...(d.descricao ? { descricao: d.descricao } : {}), iniciador, passos, ...(d.alvo ? { alvo: d.alvo } : {}) },
            avisos: [...avisoDeFora([...fora, ...geral.fora]), ...(soltos.length && soltos.length < prontos.length ? [`Golpe livre, sem vínculo com a ficha: ${soltos.join(', ')}.`] : [])],
        };
    },
    instrucao: ({ formato, pedido, comum, max }) => `Crie um Combo (sequência de golpes) para o meu RPG de anime ${pedido || '(escreva a ideia aqui)'}. ${comum}
{
  "formato": "${formato}",
  "itens": [{
    "nome": "", "descricao": "",
    "iniciador": { "nome": "", "tipo": "livre | arma | habilidade | tecnica | magia", "acao": "padrao | bonus | reacao", "buffs": [{ "nome": "", "atributo": "acerto | evasiva | resistencia | ca...", "propriedade": "base", "valor": 1 }] },
    "passos": [{ "nome": "", "tipo": "livre", "acao": "padrao", "buffs": [] }]
  }]
}

Regras:
- O "iniciador" é o primeiro golpe; "passos" são os seguintes, em ordem (até ${LIMITES.passos}). Os "buffs" somam a cada golpe que acerta: use valores pequenos.
- NÃO existe multiplicador de dano, de Vida nem de Status.
- Até ${max} Combos. Tire os campos que não usar.`,
};

// "acerto +2; com 2 combos acerto +4" → níveis em ordem de Combos finalizados.
export function lerNiveis(texto) {
    const fora = [];
    const niveis = String(texto || '').split(/[;\n]/).map(p => p.trim()).filter(Boolean).map((p) => {
        const n = /(\d{1,2})\s*combos?(?:\s+finalizados?)?/iu.exec(p);
        const resto = p.replace(/(?:com|ap[oó]s|depois de|a partir de|n[ií]vel)?\s*\d{1,2}\s*combos?(?:\s+finalizados?)?\s*:?/iu, ' ');
        const r = buffsDe(lerMecanicas(resto));
        fora.push(...r.fora);
        return r.buffs.length ? { combos: n ? Number(n[1]) : 0, buffs: r.buffs } : null;
    }).filter(Boolean).slice(0, LIMITES.niveis);
    return { niveis, fora };
}
const ACAO_FALADA = [['bonus', /bonus/], ['reacao', /reacao/], ['padrao', /\bacao\b|padrao|segurada/]];
export const criacaoDeFollowUp = {
    rotulo: () => 'Follow Up', feminino: () => false,
    completar(dados) {
        const t = normal(dados.pedido || '');
        const acao = (ACAO_FALADA.find(([, re]) => re.test(t)) || [])[0];
        const { niveis } = lerNiveis(dados.pedido || '');
        return { ...dados, ...(acao && !dados.acao ? { acao } : {}), ...(/\bqualquer (?:momento|hora)\b|\bfora d[eo] combo\b/.test(t) ? { quando: 'qualquer' } : {}), ...(niveis.length && !dados.niveis ? { niveis: cortar(dados.pedido, 500) } : {}) };
    },
    etapa: (c) => ['nome', 'acao', 'quando', 'niveis'].find(k => (c.dados || {})[k] === undefined) || 'pronto',
    podeCriarJa: (c) => !!c.dados.nome,
    resumo: (c) => [ACOES_GOLPE.find(a => a.id === c.dados.acao)?.rotulo, { combo: 'só em Combo', qualquer: 'a qualquer momento' }[c.dados.quando], ...(c.dados.niveis && c.dados.niveis !== 'nenhum' ? lerNiveis(c.dados.niveis).niveis.map(n => `${n.combos ? `${n.combos} Combo(s): ` : ''}${n.buffs.map(textoDoBonus).join(', ')}`) : [])],
    pergunta(c, { ficha }) {
        switch (criacaoDeFollowUp.etapa(c)) {
            case 'nome': return ['Qual o nome do golpe? Se for algo da ficha, use o mesmo nome que eu ligo os dois.', golpesDaFicha(ficha).slice(0, 4)];
            case 'acao': return ['O que ele gasta?', ['Reação', 'Ação Bônus', 'Ação segurada']];
            case 'quando': return ['Quando dá para usar?', ['Só durante um Combo', 'A qualquer momento']];
            default: return ['Que bônus ele dá? Pode subir com os Combos finalizados, separando por ponto e vírgula: "acerto +2; com 2 combos acerto +4".', ['Nenhum', 'Acerto +2', '1d10 de dano extra', 'Acerto +2; com 2 combos acerto +4']];
        }
    },
    responder(c, resposta, { t, pulou }) {
        switch (criacaoDeFollowUp.etapa(c)) {
            case 'nome': return { valor: inventou(t, pulou) ? 'Resposta Imediata' : nomeLimpo(resposta) || 'Resposta Imediata' };
            case 'acao': { const a = (ACAO_FALADA.find(([, re]) => re.test(t)) || [])[0] || (pulou ? 'reacao' : null); return a ? { valor: a } : { aviso: 'Diga Reação, Ação Bônus ou Ação.' }; }
            case 'quando': return /qualquer|sempre|fora/.test(t) ? { valor: 'qualquer' } : pulou || /combo/.test(t) ? { valor: 'combo' } : { aviso: 'Diga "só em Combo" ou "a qualquer momento".' };
            default: {
                if (pulou || SEM.test(t)) return { valor: 'nenhum' };
                return lerNiveis(resposta).niveis.length ? { valor: String(resposta).trim().slice(0, 600) } : { aviso: 'Não achei um bônus que sirva. Ex.: "acerto +2", "1d10 de dano extra; com 2 combos 2d10 de dano extra".' };
            }
        }
    },
    args(c, { ficha }) {
        const d = c.dados || {};
        const { niveis, fora } = d.niveis && d.niveis !== 'nenhum' ? lerNiveis(d.niveis) : { niveis: [], fora: [] };
        const golpe = ligarGolpe(d.nome || 'Resposta Imediata', ficha);
        const acao = d.acao || 'reacao';
        return { args: { ...golpe, acao, acoesPermitidas: [acao], quando: d.quando || 'combo', ...(niveis.length ? { niveis } : {}), ...(d.alvo ? { alvo: d.alvo } : {}) }, avisos: avisoDeFora(fora) };
    },
    instrucao: ({ formato, pedido, comum, max }) => `Crie um Follow Up (golpe de resposta rápida, usado dentro de Combos ou fora do turno) para o meu RPG de anime ${pedido || '(escreva a ideia aqui)'}. ${comum}
{
  "formato": "${formato}",
  "itens": [{
    "nome": "", "descricao": "", "tipo": "livre | arma | habilidade | tecnica | magia", "acao": "padrao | bonus | reacao", "acoesPermitidas": ["reacao"], "quando": "combo | qualquer",
    "niveis": [{ "combos": 0, "descricao": "", "buffs": [{ "nome": "", "atributo": "acerto | evasiva | resistencia | ca...", "propriedade": "base", "valor": 2 }] }]
  }]
}

Regras:
- "combos" = quantos Combos finalizados no combate liberam aquele nível (o primeiro é 0). Até ${LIMITES.niveis} níveis, subindo aos poucos.
- NÃO existe multiplicador de dano, de Vida nem de Status.
- Até ${max} Follow Ups. Tire os campos que não usar.`,
};

// ✏️ "adiciona Chute Final (acerto +2)", "tira o último golpe", "tira o Chute" num cartão de Combo → { args } | { aviso } | null.
export function ajustarCombo(texto, objeto, ficha = null) {
    const t = normal(texto).replace(/[.!]+$/, '');
    const passos = listaDe(objeto && objeto.passos);
    const mais = /^(?:adiciona|adicione|acrescenta|coloca|coloque|bota|bote|p[oõ]e)\s+(?:(?:mais\s+)?(?:o|a|um|uma)\s+)?(.+)$/iu.exec(String(texto || '').trim());
    if (mais) {
        // "bota fé", "coloca mais um turno" são conversa: só com cara de golpe (maiúscula, a palavra golpe, parênteses ou algo da ficha).
        const claro = /^(?:adicion|acrescent)/iu.test(texto.trim()) || /^golpe\s|^\p{Lu}|[([]/u.test(mais[1]) || !!(ficha && acharItemPorNome(ficha, mais[1], { parcial: false }));
        if (!claro || /\bturnos?\b/iu.test(mais[1])) return null;
        const { golpes, fora } = lerGolpes(mais[1].replace(/^golpe\s+(?=\p{Lu})/u, '').replace(/\s+no (?:fim|final)$/iu, ''), ficha);
        if (!golpes.length || ((lerMecanicas(mais[1]).bonus || /\d+d\d+/.test(mais[1])) && !/[([]/.test(mais[1]))) return { aviso: 'Para um bônus, diga em qual golpe: "adiciona Chute Final (acerto +2)".' };
        if (fora.length) return { aviso: avisoDeFora(fora)[0].replace(' Ficou de fora.', ' Diga outro bônus ou só o nome do golpe.') };
        if (passos.length + golpes.length > LIMITES.passos) return { aviso: `O Combo aceita até ${LIMITES.passos} golpes depois do primeiro.` };
        return { args: { passos: [...passos, ...golpes] } };
    }
    const menos = /^(?:tira|tire|remove|remova) (?:o |a )?(?:golpe )?(.+)$/.exec(t);
    if (!menos) return null;
    const alvo = menos[1].trim();
    const i = /^ultimo(?: golpe)?$/.test(alvo) ? passos.length - 1 : passos.findIndex(p => normal(p.nome) === alvo);
    if (i < 0) return { aviso: normal(objeto.iniciador && objeto.iniciador.nome) === alvo ? 'Esse é o golpe que inicia o Combo: ele não pode sair.' : `Não achei esse golpe. O Combo tem: ${passos.map(p => p.nome).join(', ')}.` };
    if (passos.length < 2) return { aviso: 'O Combo precisa de pelo menos um golpe depois do primeiro.' };
    return { args: { passos: passos.filter((_, n) => n !== i) } };
}

// ---------- Tier List (só Mestre) ----------
const TIER = /^((?:me )?(?:cri(?:e|a|ar)|mont(?:e|a|ar)|faz(?:er)?|faca|ger(?:e|a|ar)|atualiz(?:e|a|ar)|sugir(?:a|e)|sugere|sugerir) )?(?:uma |a )?(?:nova )?tier ?list\b/;
const FAIXAS = [[0.9, 'S+'], [0.65, 'S'], [0.45, 'S-'], [0.3, 'A+'], [0.2, 'A'], [0.12, 'A-'], [0.07, 'B+'], [0.04, 'B'], [0.02, 'B-'], [0.01, 'C']];
const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// "monte a tier list" → { porPoder: true }; "tier list: Bruno em S, Ana e Caio em A+" ou "tier list: S: Bruno; A: Ana" → { ranks }; null = outra coisa.
export function pedidoDeTierList(texto, nomes = []) {
    const original = String(texto || '').trim().replace(/^(?:sexta(?:[- ]feira)?|bb)[,:!]?\s+/i, '').replace(/\bsem (?:a )?ia\b/gi, ' ').trim();
    const t = normal(original);
    const m = TIER.exec(t);
    if (!m || original.length > 1500 || /\?\s*$/.test(original)) return null;
    const todos = [...new Set(nomes.filter(n => typeof n === 'string' && n.trim()))].sort((a, b) => b.length - a.length);
    const inteiro = original.slice(original.toLowerCase().search(/tier ?list/) + 8);
    // "sem o Bruno" tira alguém; sem verbo ("a tier list ficou ótima") só vale se vierem os ranks.
    const nome = todos.length ? `(?:(?:o|a)\\s+)?(?:${todos.map(escapar).join('|')})(?![\\p{L}\\d])` : '$^';
    const sem = new RegExp(`(?<![\\p{L}])sem\\s+(${nome}(?:(?:\\s*,\\s*|\\s+e\\s+)+${nome})*)(?!\\s*(?:em|no|rank|=|:|[\\p{L}\\d]))`, 'iu').exec(inteiro) || new RegExp(`(?<![\\p{L}])sem\\s+(${nome})`, 'iu').exec(inteiro);
    const citado = (n, onde) => new RegExp(`(?<![a-z0-9])${escapar(normal(n))}(?![a-z0-9])`).test(normal(onde));
    const fora = sem ? todos.filter(n => citado(n, sem[1])) : [];
    const resto = fora.length ? inteiro.replace(sem[0], ' ') : inteiro;
    const conhecidos = todos.filter(n => !fora.includes(n));
    const peloPoder = m[1] ? { porPoder: true, ...(fora.length ? { fora } : {}) } : null;
    if (!/\p{L}/u.test(resto) || !conhecidos.length) return peloPoder;
    const re = new RegExp(`(?<![\\p{L}\\d])(?:(?<nome>${conhecidos.map(escapar).join('|')})(?![\\p{L}\\d])|(?<rank>${[...IDS_RANKS].sort((a, b) => b.length - a.length).map(escapar).join('|')})(?![\\p{L}\\d+-]))`, 'giu');
    const fichas = [...resto.matchAll(re)].map(x => (x.groups.nome ? { nome: conhecidos.find(n => n.toLowerCase() === x[0].toLowerCase()) } : { rank: x[0].toUpperCase(), dito: x[0] === x[0].toUpperCase() || (/(?:\b(?:em|no|rank)\s+|[=:]\s*)$/i.test(resto.slice(0, x.index)) && !new RegExp(`^\\s+(?:${conhecidos.map(escapar).join('|')})`, 'iu').test(resto.slice(x.index + x[0].length))) })).filter(x => x.nome || x.dito); // "em s" vale; um "a" solto é artigo
    if (!fichas.some(f => f.rank) || !fichas.some(f => f.nome)) return peloPoder;
    const ranks = [];
    if (fichas[0].rank) { let atual = ''; fichas.forEach((f) => { if (f.rank) atual = f.rank; else ranks.push({ nome: f.nome, rank: atual }); }); } else {
        let esperando = [];
        fichas.forEach((f) => { if (f.nome) esperando.push(f.nome); else { esperando.forEach(nome => ranks.push({ nome, rank: f.rank })); esperando = []; } });
    }
    return { ranks: ranks.filter((r, i) => ranks.findIndex(x => x.nome === r.nome) === i) };
}
// Cada um pela fração do Poder do mais forte. Régua desta sugestão: o Mestre ajusta no cartão ou dizendo os ranks.
export function ranksPorPoder(jogadores) {
    const lista = listaDe(jogadores).filter(j => j.nome && Number(j.poderCalculado) > 0).sort((a, b) => b.poderCalculado - a.poderCalculado);
    const maior = lista.length ? Number(lista[0].poderCalculado) : 0;
    return lista.map(j => ({ nome: j.nome, rank: (FAIXAS.find(([min]) => j.poderCalculado / maior >= min) || [0, 'D'])[1] }));
}
