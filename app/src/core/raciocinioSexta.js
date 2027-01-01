// ==========================================
// 🧠 RACIOCÍNIO DA SEXTA-FEIRA — lógica pura.
//
// Os modelos Gemini "pensam" antes de responder, e dá para pedir mais ou menos pensamento (thinkingConfig). Pensar
// mais deixa as contas, as criações e as análises muito melhores, mas demora mais e gasta mais da cota. Aqui o app
// escolhe o nível por pedido: uma saudação vai rápido; criar técnicas, ler a ficha, calcular dano ou montar uma
// estratégia vai no máximo. A pessoa pode fixar um nível nas preferências do chat.
// ==========================================

// Preferência da pessoa (preferências do chat): 'auto' decide por pedido.
export const NIVEIS_RACIOCINIO = ['auto', 'rapido', 'equilibrado', 'profundo'];
export const ROTULOS_RACIOCINIO = {
    auto: '🧠 Automático',
    rapido: '⚡ Rápido',
    equilibrado: '⚖️ Equilibrado',
    profundo: '🔬 Profundo',
};
export const DICAS_RACIOCINIO = {
    auto: 'Rápido em cumprimentos, normal no resto e a fundo em criações, contas e análises.',
    rapido: 'Responde mais depressa; bom para conversa e perguntas diretas.',
    equilibrado: 'O meio-termo do Gemini.',
    profundo: 'Sempre pensa a fundo (mais lento e gasta mais cota).',
};

// Rodadas de ferramentas por resposta: um pedido profundo costuma encadear mais consultas (índice da ficha → seção →
// página 2 → criar em lote → ajustar).
export const RODADAS_NORMAIS = 5;
export const RODADAS_PROFUNDAS = 8;

// O que pede raciocínio de verdade: criar, calcular, comparar, planejar, analisar, regras. Palavras inteiras (com
// acento: o \b do JS não entende "á"), para "montanha", "criança" ou "gerente" não contarem.
const PALAVRAS_PROFUNDAS = [
    'crie', 'cria', 'criar', 'criação', 'criações', 'criando', 'monte', 'monta', 'montar', 'gere', 'gera', 'gerar',
    'faça', 'faca', 'faz', 'fazer', 'traz', 'traga', 'trazer', 'importe', 'importar', 'adapte', 'adapta', 'adaptar', 'adaptadas', 'adaptados',
    'ajuste', 'ajusta', 'ajustar', 'equilibre', 'equilibrar', 'balanceie', 'balancear', 'balanceamento',
    'calcule', 'calcula', 'calcular', 'cálculo', 'calculo', 'simule', 'simula', 'simular', 'simulação',
    'compare', 'compara', 'comparar', 'comparação', 'estratégia', 'estrategia', 'tática', 'tatica', 'planeje', 'planejar', 'plano',
    'analise', 'analisa', 'analisar', 'análise', 'diagnóstico', 'diagnostico', 'otimize', 'otimizar', 'melhore', 'melhorar',
    'transcreva', 'transcrever', 'transcreve', 'transcrição', 'transcricao', 'porquê', 'explique', 'explica', 'explicar', 'regra', 'regras', 'mecânica', 'mecanica', 'mecânicas', 'mecanicas',
    'dano', 'combo', 'combos', 'técnica', 'tecnica', 'técnicas', 'tecnicas',
    'habilidade', 'habilidades', 'magia', 'magias', 'npc', 'npcs', 'lote', 'várias', 'varias', 'vários', 'varios', 'todas',
];
const PEDIDO_PROFUNDO = new RegExp(`(?:^|[^\\p{L}])(?:${PALAVRAS_PROFUNDAS.join('|')}|por qu[eê]|como funciona|follow[ -]?ups?|tier list)(?![\\p{L}])`, 'iu');
// Só cumprimento e agradecimento vão no rápido ("sim", "ok", "pode aplicar" costumam confirmar uma criação).
const PEDIDO_TRIVIAL = /^(?:oi+|ol[áa]|e a[íi]|bom dia|boa (?:tarde|noite)|(?:muito )?obrigad[oa]|valeu|vlw|kk+|haha+|tchau|at[ée] mais)[\s!.?,]*(?:sexta(?:[- ]feira)?)?[\s!.?,]*$/iu;

// Nível efetivo de um pedido: 'rapido' | 'equilibrado' | 'profundo'.
export function nivelDoPedido(mensagem, { preferencia = 'auto', comAnexo = false, comTela = false } = {}) {
    if (preferencia && preferencia !== 'auto' && NIVEIS_RACIOCINIO.includes(preferencia)) return preferencia;
    const texto = String(mensagem || '').trim();
    if (comAnexo) return 'profundo';
    if (!texto) return 'equilibrado';
    if (PEDIDO_TRIVIAL.test(texto)) return 'rapido';
    if (texto.length > 280 || PEDIDO_PROFUNDO.test(texto)) return 'profundo';
    return 'equilibrado';
}

// Família do modelo pelo nome: 'g3' (Gemini 3.x ou mais novo: thinkingLevel), 'g25' (2.5: thinkingBudget) ou
// 'antigo' (sem pensamento configurável). Nome desconhecido conta como novo.
export function familiaDoModelo(modelo) {
    const m = String(modelo || '').toLowerCase();
    const versao = m.match(/gemini-(\d+)(?:\.(\d+))?/);
    if (!versao) return 'g3';
    const maior = Number(versao[1]);
    const menor = Number(versao[2] || 0);
    if (maior >= 3) return 'g3';
    if (maior === 2 && menor >= 5) return 'g25';
    return 'antigo';
}

const NIVEL_G3 = { rapido: 'low', equilibrado: 'medium', profundo: 'high' };
// 2.5: orçamento de tokens de pensamento (-1 = o modelo decide).
const ORCAMENTO_G25 = { rapido: 1024, equilibrado: -1, profundo: 24576 };

// generationConfig.thinkingConfig para o modelo e o nível; null quando o modelo não aceita.
export function configuracaoDePensamento(modelo, nivel) {
    const familia = familiaDoModelo(modelo);
    const n = NIVEL_G3[nivel] ? nivel : 'equilibrado';
    if (familia === 'g3') return { thinkingConfig: { thinkingLevel: NIVEL_G3[n] } };
    if (familia === 'g25') {
        // Os "pro" não aceitam orçamento baixo: lá o rápido vira "o modelo decide".
        const nome = String(modelo).toLowerCase();
        // Pro não aceita orçamento baixo (o rápido vira "o modelo decide"); o Lite já vem sem pensar (rápido = 0).
        const orcamento = /pro/.test(nome) && n === 'rapido' ? -1 : (/lite/.test(nome) && n === 'rapido' ? 0 : ORCAMENTO_G25[n]);
        return { thinkingConfig: { thinkingBudget: orcamento } };
    }
    return null;
}

export function rodadasDoNivel(nivel) {
    return nivel === 'profundo' ? RODADAS_PROFUNDAS : RODADAS_NORMAIS;
}

// Pensamento alto pode deixar a resposta em silêncio por mais tempo antes do primeiro pedaço (sem resumos de
// pensamento no stream): o tempo limite de espera aumenta junto.
export const TEMPO_LIMITE_PROFUNDO_MS = 150000;
// ⏱️ No chat: quanto esperar o modelo COMEÇAR a responder antes de passar a pergunta para outro (services/sextaFeiraIA.js).
const PRAZO_PRIMEIRO_TEXTO = { rapido: 10000, equilibrado: 18000, profundo: 60000 };
export const prazoPrimeiroTexto = (nivel) => PRAZO_PRIMEIRO_TEXTO[nivel] || PRAZO_PRIMEIRO_TEXTO.equilibrado;
export function pensamentoLongo(geracao) {
    const t = geracao && geracao.thinkingConfig;
    if (!t) return false;
    return String(t.thinkingLevel || '').toLowerCase() === 'high' || Number(t.thinkingBudget) > 8192;
}

// Erro da API que reclama do thinkingConfig (modelo que não aceita aquele nível): vale tentar sem ele.
export function erroDePensamento(status, mensagem) {
    return Number(status) === 400 && /thinking/i.test(String(mensagem || ''));
}
