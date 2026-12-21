// ==========================================
// 👹 FICHA DE NPC PELA SEXTA-FEIRA — lógica pura.
//
// A Sexta-Feira cria a ficha inteira de um NPC (propor_npc em core/sextaFeiraCriacao.js): identidade, aparência,
// história, atributos, vitais e os poderes/Técnicas/itens dele. Os números vêm calibrados pelo GRUPO: o nível de
// ameaça (Lacaio → Calamidade) multiplica a média dos personagens de jogadores, para um "chefe" ser chefe de verdade
// nesta mesa (e não um número chutado). Números que o Mestre/ela mandarem explicitamente valem por cima.
// A ficha nasce do modelo padrão do app (fichaPadrao, passado por quem chama) e entra na mesa como NPC.
// ==========================================

export const AMEACAS_NPC = [
    { id: 'lacaio', rotulo: 'Lacaio', fator: 0.3 },
    { id: 'comum', rotulo: 'Comum', fator: 0.7 },
    { id: 'forte', rotulo: 'Forte', fator: 1 },
    { id: 'elite', rotulo: 'Elite', fator: 1.6 },
    { id: 'chefe', rotulo: 'Chefe', fator: 3 },
    { id: 'calamidade', rotulo: 'Calamidade', fator: 8 },
];
export const IDS_AMEACAS_NPC = AMEACAS_NPC.map(a => a.id);
export const AMEACA_PADRAO = 'forte';

export const ATRIBUTOS_NPC = ['forca', 'destreza', 'constituicao', 'inteligencia', 'sabedoria', 'carisma', 'stamina', 'energiaEsp'];
export const VITAIS_NPC = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
export const MAX_LISTA_NPC = 8; // poderes, Técnicas e itens que vêm junto (mais que isso: propor_* depois, com alvo = o NPC)

// Mesmo critério de sanitizarNome (stores/useStore.js): caracteres que quebram caminhos do Firebase viram "_".
export const chaveSegura = (v) => String(v ?? '').replace(/[.#$[\]/]/g, '_').trim();
export const MAX_NOME_NPC = 50; // o banco recusa nomes de personagem com mais de 50 caracteres
export const FATOR_VITAIS_NPC = 1000; // a ficha mostra os vitais divididos por 1000 (core/vitals.js FATOR_EXIBICAO_VITAIS)

const ehNpcFicha = (f) => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));
const numeroPositivo = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

export function ameacaDoNpc(id) {
    return AMEACAS_NPC.find(a => a.id === id) || AMEACAS_NPC.find(a => a.id === AMEACA_PADRAO);
}

// Média da BASE de cada atributo e vital entre as fichas de jogadores (NPCs ficam de fora). Sem jogadores: {}.
export function mediasDoGrupo(fichas) {
    const jogadores = (Array.isArray(fichas) ? fichas : []).filter(f => f && typeof f === 'object' && !ehNpcFicha(f));
    const medias = {};
    [...ATRIBUTOS_NPC, ...VITAIS_NPC].forEach((k) => {
        const valores = jogadores.map(f => numeroPositivo(f[k] && f[k].base)).filter(v => v !== null);
        if (valores.length) medias[k] = valores.reduce((s, v) => s + v, 0) / valores.length;
    });
    return medias;
}

// Números finais do NPC: o que veio explícito (> 0) vale; o resto = média do grupo x fator da ameaça
// (sem grupo, o valor do modelo padrão x fator). Devolve { valores, calculados: [chaves derivadas da ameaça] }.
export function numerosDoNpc({ ameaca, explicitos = {}, medias = {}, padrao = {} } = {}) {
    const fator = ameacaDoNpc(ameaca).fator;
    const valores = {};
    const calculados = [];
    [...ATRIBUTOS_NPC, ...VITAIS_NPC].forEach((k) => {
        const dado = numeroPositivo(explicitos[k]);
        if (dado !== null) { valores[k] = Math.round(Math.min(dado, 1e18)); return; }
        const referencia = numeroPositivo(medias[k]) ?? numeroPositivo(padrao[k] && padrao[k].base) ?? 1;
        valores[k] = Math.max(1, Math.round(referencia * fator));
        calculados.push(k);
    });
    return { valores, calculados };
}

// A ficha completa do NPC a partir do objeto normalizado (core/sextaFeiraCriacao.js normalizarNpc).
// `fichaBase`: o modelo padrão do app (stores/useStore.js fichaPadrao), clonado aqui. `agora`: o carimbo de criação
// (o ↩️ Desfazer só apaga se a ficha na mesa ainda for esta).
export function montarFichaNpc(objeto, fichaBase = {}, agora = Date.now()) {
    const ficha = JSON.parse(JSON.stringify(fichaBase || {}));
    const o = objeto || {};
    const bio = o.bio || {};
    ficha.bio = {
        ...(ficha.bio || {}),
        raca: bio.raca || 'Criatura', classe: bio.classe || 'NPC - Ameaça', idade: bio.idade || '', fisico: bio.fisico || '',
        alinhamento: bio.alinhamento || '', afiliacao: bio.afiliacao || 'Sem Clã / Bestas Soltas', apelido: bio.apelido || '', mesa: 'npc',
    };
    const numeros = o.numeros || {};
    ATRIBUTOS_NPC.forEach((k) => { if (numeros[k]) ficha[k] = { ...(ficha[k] || {}), base: numeros[k] }; });
    VITAIS_NPC.forEach((k) => { if (numeros[k]) ficha[k] = { ...(ficha[k] || {}), base: numeros[k], atual: numeros[k] }; });
    ficha.avatar = { ...(ficha.avatar || {}), base: o.avatar || '' };
    // O elemento vira chave no Firebase: sem . # $ [ ] / (que quebram o caminho).
    const chaveElemento = chaveSegura(o.elemento);
    if (chaveElemento) {
        ficha.dominios = { ...(ficha.dominios || {}) };
        ficha.dominios.elementos = { ...(ficha.dominios.elementos || {}), [chaveElemento]: { nivel: 1, nome: 'Básico' } };
    }
    let seq = 0;
    const comId = (item) => ({ ...item, id: agora + (++seq) });
    const lore = {
        id: agora, nome: '📖 Linhagem & Lore', ativa: true, dano: '0',
        descricao: [
            `Ameaça: ${ameacaDoNpc(o.ameaca).rotulo}`,
            `Elemento Mágico: ${o.elemento || 'Nenhum'}`,
            `Clã de Origem: ${ficha.bio.afiliacao}`,
            o.aparencia ? `\nAparência: ${o.aparencia}` : '',
            `\nHistória: ${o.historia || 'Sem registros.'}`,
        ].filter(Boolean).join('\n'),
    };
    ficha.poderes = [lore, ...(Array.isArray(o.poderes) ? o.poderes : []).map(comId)];
    ficha.ataquesElementais = (Array.isArray(o.magias) ? o.magias : []).map(comId);
    ficha.inventario = (Array.isArray(o.itens) ? o.itens : []).map(comId);
    ficha.isNPC = true;
    ficha.criadoPelaSexta = true;
    ficha.dataCriacao = agora;
    return ficha;
}

const formatar = (n) => Number(n || 0).toLocaleString('pt-BR');

// Uma linha de resumo (cartão e resposta da ferramenta).
export function resumirNpc(objeto) {
    if (!objeto) return '';
    const n = objeto.numeros || {};
    const partes = [
        ameacaDoNpc(objeto.ameaca).rotulo,
        [objeto.bio?.raca, objeto.bio?.classe].filter(Boolean).join(' · ') || 'Criatura',
        `Vida ${formatar(n.vida)}`,
        `${(objeto.poderes || []).length} poder(es), ${(objeto.magias || []).length} Técnica(s), ${(objeto.itens || []).length} item(ns)`,
    ];
    return partes.join(' · ');
}

// Linhas de detalhe do cartão (atributos em ordem, com marcação do que veio da ameaça).
export function linhasDoNpc(objeto) {
    if (!objeto) return [];
    const n = objeto.numeros || {};
    const calculados = new Set(objeto.calculados || []);
    const rotulo = { forca: 'FOR', destreza: 'DES', constituicao: 'CON', inteligencia: 'INT', sabedoria: 'SAB', carisma: 'CAR', stamina: 'STA', energiaEsp: 'ESP', vida: 'Vida', mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
    const linhas = [];
    linhas.push(VITAIS_NPC.map(k => `${rotulo[k]} ${formatar(n[k])}${calculados.has(k) ? '*' : ''}`).join(' · '));
    linhas.push(ATRIBUTOS_NPC.map(k => `${rotulo[k]} ${formatar(n[k])}${calculados.has(k) ? '*' : ''}`).join(' · '));
    (objeto.poderes || []).forEach(p => linhas.push(`⚡ ${p.nome}`));
    (objeto.magias || []).forEach(m => linhas.push(`🔮 ${m.nome}${m.elemento ? ` (${m.elemento})` : ''}`));
    (objeto.itens || []).forEach(i => linhas.push(`🗡️ ${i.nome}`));
    return linhas;
}
