// ==========================================
// 👥 INVOCAÇÃO DE CÓPIAS (sombras, clones) — lógica pura. Uma Habilidade com `invoca` (ex.: o Limbo do Rinnegan) cria, ao ser
// usada, N cópias de quem usa como figuras no Mapa (NPCs da mesa), ao lado dele.
//
//   habilidade.invoca = { quantidade: '1d4' | 3, nome: 'Sombra', invisivel?: true, imunidade: 'nenhuma'|'total'|'exceto_selo' }
//   habilidade.invoca.quem = nome de um NPC da mesa: em vez de cópias de quem usa, entra UM com a ficha desse NPC (espírito, familiar).
//   ficha da cópia    = a ficha de quem usou (atributos, vitais cheios, Grimório…), como NPC, com
//                       invocacao = { dono, fonte: { id, nome }, alvo?, em } e, se imune, combate.imuneExceto (core/marcas.js).
// Invisível = o token entra em cenario.tokensOcultos (o Mestre vê) e o DONO também vê as dele (ocultoPara). As cópias atacam o
// alvo designado pela ficha delas (o Mestre conduz, como os outros NPCs) e somem pelo botão Dispensar do dono ou do Mestre.
// ==========================================
import { equipeDe, ladoEstaOculto, EQUIPE_INIMIGOS } from './lados.js';

// "1d4", "2D6+1" → "1d4", "2d6+1" ('' se não for dado). Local: core/habilidadesPoder.js importa daqui.
function normalizarDados(v) {
    const m = String(v ?? '').replace(/\s+/g, '').toLowerCase().match(/^(\d{0,2})d(\d{1,3})(\+\d{1,2})?$/);
    if (!m) return '';
    const qtd = m[1] === '' ? 1 : Number(m[1]);
    const faces = Number(m[2]);
    if (qtd < 1 || faces < 2) return '';
    return `${qtd}d${faces}${m[3] || ''}`;
}

export const MAX_INVOCACOES = 10;
export const NOME_INVOCACAO_PADRAO = 'Sombra';
export const IMUNIDADES_INVOCACAO = [
    { id: 'nenhuma', rotulo: 'Sem imunidade' },
    { id: 'exceto_selo', rotulo: 'Imune a tudo, exceto Selo' },
    { id: 'total', rotulo: 'Imune a tudo' },
];
const LIMITE_NOME_INVOCACAO = 30;
const MAX_NOME_PERSONAGEM = 50; // o banco recusa nomes de personagem maiores
// O que a cópia NÃO herda de quem a invocou (posição, turno, estado de combate, conversas, marcações…).
const CHAVES_SEM_COPIA = ['posicao', 'posicoes', 'iniciativa', 'anulacoes', 'condicoes', 'duracaoEstados', 'combate', 'buffsTemporarios',
    'escudos', 'invocacao', 'chatSexta', 'memoriaSexta', 'historico', 'notas', 'acoes', 'cenaId'];

const chaveSegura = (v) => String(v ?? '').replace(/[.#$[\]/]/g, '_').trim();
const lista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []));

// { quantidade, nome, quem?, invisivel?, imunidade } ou null.
export function normalizarInvoca(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    let quantidade = normalizarDados(bruto.quantidade);
    if (!quantidade) {
        const n = Math.floor(Number(bruto.quantidade));
        quantidade = Number.isFinite(n) && n >= 1 ? Math.min(MAX_INVOCACOES, n) : 1;
    }
    const quem = typeof bruto.quem === 'string' ? bruto.quem.trim().slice(0, MAX_NOME_PERSONAGEM) : '';
    if (quem) quantidade = 1;
    const nome = String(bruto.nome ?? '').trim().slice(0, LIMITE_NOME_INVOCACAO) || quem.slice(0, LIMITE_NOME_INVOCACAO) || NOME_INVOCACAO_PADRAO;
    const imunidade = IMUNIDADES_INVOCACAO.some(i => i.id === bruto.imunidade) ? bruto.imunidade : 'nenhuma';
    return { quantidade, nome, ...(quem ? { quem } : {}), ...(bruto.invisivel === true ? { invisivel: true } : {}), imunidade };
}

// Quantas cópias saem: o número fixo, ou a rolagem do dado (1 a MAX_INVOCACOES). `rolar(faces)` → 1..faces.
export function rolarQuantidade(quantidade, rolar = (f) => Math.floor(Math.random() * f) + 1) {
    if (typeof quantidade === 'number') return Math.max(1, Math.min(MAX_INVOCACOES, Math.floor(quantidade)));
    const m = String(quantidade || '').match(/^(\d+)d(\d+)(\+(\d+))?$/);
    if (!m) return 1;
    let total = Number(m[4] || 0);
    for (let i = 0; i < Number(m[1]); i++) total += rolar(Number(m[2]));
    return Math.max(1, Math.min(MAX_INVOCACOES, total));
}

// "Sombra 2 de Natsu", ou "Espírito de Fulano" com `i` vazio (cabe no limite do banco e não tem caracteres que quebram caminhos).
export function nomeDaInvocacao(nomeBase, i, dono) {
    const base = chaveSegura(`${nomeBase || NOME_INVOCACAO_PADRAO} ${i ?? ''}`);
    const sufixo = ` de ${chaveSegura(dono)}`;
    return `${base}${sufixo}`.slice(0, MAX_NOME_PERSONAGEM).trim();
}

// As cópias que `dono` invocou (de uma fonte, se dada), pelos nomes da mesa.
export function invocacoesDe(personagens, dono, fonteId = null) {
    return Object.entries(personagens || {})
        .filter(([, f]) => f && f.invocacao && f.invocacao.dono === dono && (fonteId === null || String(f.invocacao.fonte && f.invocacao.fonte.id) === String(fonteId)))
        .map(([nome]) => nome).sort();
}

// O token está escondido para quem olha? O Mestre vê tudo; o dono vê as próprias cópias invisíveis.
export function ocultoPara({ nome, ficha, tokensOcultos, isMestre = false, meuNome = '' }) {
    if (isMestre) return false;
    if (!lista(tokensOcultos).includes(nome)) return false;
    return !(ficha && ficha.invocacao && meuNome && ficha.invocacao.dono === meuNome);
}

// Casas livres ao redor de `centro` (anéis de distância 1, 2, 3…), na ordem: até `n`.
export function casasLivresAoRedor(centro, ocupadas, n) {
    const usadas = new Set(lista(ocupadas).map(p => `${Math.round(Number(p.x) || 0)},${Math.round(Number(p.y) || 0)}`));
    const cx = Math.round(Number(centro && centro.x) || 0);
    const cy = Math.round(Number(centro && centro.y) || 0);
    usadas.add(`${cx},${cy}`);
    const saida = [];
    for (let r = 1; r <= 6 && saida.length < n; r++) {
        for (let dy = -r; dy <= r && saida.length < n; dy++) {
            for (let dx = -r; dx <= r && saida.length < n; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const x = cx + dx;
                const y = cy + dy;
                if (x < 0 || y < 0 || usadas.has(`${x},${y}`)) continue;
                usadas.add(`${x},${y}`);
                saida.push({ x, y });
            }
        }
    }
    return saida;
}

const RECURSOS_CHEIOS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];

// Tira `invoca` de tudo que a cópia herdou (Poderes, uso direto, Habilidades de dentro, em qualquer nível).
function tirarInvoca(v, nivel = 0) {
    if (!v || typeof v !== 'object' || nivel > 12) return;
    if (!Array.isArray(v)) delete v.invoca;
    Object.values(v).forEach(x => tirarInvoca(x, nivel + 1));
}

// As fichas das cópias: [{ nome, ficha }]. `posicaoDono` = { x, y, z? } na cena (sem posição, elas entram sem lugar no Mapa).
// `encher(ficha)` enche Vida e energias pela conta da ficha (services/invocacao.js usa core/vitals.js, com Prestígio e teto).
// `nomesUsados` = nomes que já existem na mesa: a cópia pula para o próximo número livre em vez de sobrescrever alguém.
// `fichaBase` = a ficha do NPC invocado (inv.quem); sem ela, quem entra é cópia do dono. O lado é sempre o do dono.
export function montarInvocacoes({ fichaDono, fichaBase = null, dono, fonte, invoca, quantidade, alvo = '', cenaId = 'default', posicaoDono = null, ocupadas = [], agora = Date.now(), encher = null, nomesUsados = [] }) {
    const inv = normalizarInvoca(invoca);
    if (!fichaDono || !dono || !inv || (inv.quem && !fichaBase)) return [];
    const n = Math.max(1, Math.min(MAX_INVOCACOES, Math.floor(Number(quantidade)) || 1));
    const casas = posicaoDono ? casasLivresAoRedor(posicaoDono, ocupadas, n) : [];
    const base = JSON.parse(JSON.stringify(inv.quem ? fichaBase : fichaDono));
    const equipe = equipeDe(fichaDono);
    CHAVES_SEM_COPIA.forEach(k => { delete base[k]; });
    tirarInvoca(base.poderes); // a cópia não invoca outras cópias
    const usados = new Set(lista(nomesUsados));
    const saida = [];
    for (let i = 1, tentativa = 1; i <= n && tentativa <= n + 50; tentativa++) {
        const nome = nomeDaInvocacao(inv.nome, inv.quem && tentativa === 1 ? null : tentativa, dono);
        if (!nome || usados.has(nome)) continue;
        usados.add(nome);
        const ficha = JSON.parse(JSON.stringify(base));
        ficha.isNPC = true;
        ficha.bio = { ...(ficha.bio || {}), nome, mesa: 'npc' };
        if (typeof encher === 'function') encher(ficha);
        else RECURSOS_CHEIOS.forEach((k) => { if (ficha[k] && Number(ficha[k].max) > 0) ficha[k] = { ...ficha[k], atual: Number(ficha[k].max) }; });
        ficha.invocacao = { dono, fonte: { id: fonte && fonte.id !== undefined ? fonte.id : '', nome: String((fonte && fonte.nome) || '').slice(0, 80) }, ...(alvo ? { alvo: String(alvo).slice(0, 50) } : {}), em: agora };
        // NPC sem lado gravado é inimigo: quem luta por um jogador precisa do lado dele.
        // Lado oculto do dono continua oculto nas invocações.
        ficha.combate = { ...(equipe === EQUIPE_INIMIGOS ? {} : { equipe }), ...(ladoEstaOculto(fichaDono) ? { ladoOculto: true } : {}) };
        if (inv.imunidade !== 'nenhuma') ficha.combate.imuneExceto = { marcas: inv.imunidade === 'exceto_selo' ? ['selo'] : [], origem: `${inv.nome} (${(fonte && fonte.nome) || 'invocação'})` };
        if (inv.invisivel) ficha.condicoes = [{ id: 'invisivel', stacks: 1, fonte: dono }];
        const casa = casas[i - 1];
        if (casa) ficha.posicoes = { [cenaId]: { x: casa.x, y: casa.y, z: Number(posicaoDono && posicaoDono.z) || 0 } };
        ficha.dataCriacao = agora;
        saida.push({ nome, ficha });
        i++;
    }
    return saida;
}

// "👥 3 Sombras (invisíveis, imunes exceto Selo) atacam Fulano".
export function descreverInvocacao(inv, n, alvo = '') {
    const i = normalizarInvoca(inv);
    if (!i) return '';
    if (i.quem) return `👻 ${i.nome}${i.invisivel ? ' (invisível)' : ''} entra em campo${alvo ? ` e ataca ${alvo}` : ''}`;
    const extras = [i.invisivel ? 'invisíveis' : '', i.imunidade === 'exceto_selo' ? 'imunes exceto a Selo' : (i.imunidade === 'total' ? 'imunes a tudo' : '')].filter(Boolean);
    return `👥 ${n} ${i.nome}${n === 1 ? '' : 's'}${extras.length ? ` (${extras.join(', ')})` : ''}${alvo ? ` atacam ${alvo}` : ' no campo'}`;
}
