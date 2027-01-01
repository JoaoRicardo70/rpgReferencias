// ==========================================
// ⏳ PROGRESSO DA SEXTA-FEIRA — lógica pura.
//
// Enquanto ela trabalha (consulta fichas, roda diagnósticos, gera várias criações), o chat mostra uma barra com o que
// está acontecendo: a etapa (cada ida e volta ao Gemini), a ferramenta em uso, quantas consultas e criações já saíram e
// há quanto tempo. Não dá para saber quanto falta de verdade (é ela quem decide quando responde), então a barra cresce
// a cada passo e se aproxima do fim sem nunca chegar a 100% antes da resposta.
// ==========================================

// Nome de cada ferramenta como aparece na barra.
export const ROTULOS_FERRAMENTA = {
    consultar_ficha: '📋 Lendo a ficha',
    listar_personagens: '👥 Vendo quem está na mesa',
    estado_combate: '⚔️ Conferindo o combate',
    feed_recente: '📰 Lendo o feed de combate',
    buscar_lore: '📚 Procurando nos Registros',
    buscar_arvore: '🌳 Procurando na árvore genealógica',
    ler_ficha_referencia: '📄 Lendo a ficha de referência',
    transcricoes_recentes: '🎙️ Lendo as falas da sessão',
    poder_do_grupo: '📊 Comparando o poder do grupo',
    consultar_regras: '📘 Consultando as regras da mesa',
    simular_prestigio: '🏅 Simulando o prestígio',
    projetar_fadiga: '😮‍💨 Calculando a fadiga',
    medir_distancia: '📏 Medindo distâncias',
    posicoes_no_mapa: '🗺️ Vendo as posições no Mapa',
    marcar_no_mapa: '📍 Marcando no Mapa',
    mudar_clima: '🌦️ Mudando o clima',
    comandar_ficha: '🎮 Conferindo a ordem',
    memorizar_fato: '🧠 Guardando na memória',
    mandar_recado: '📨 Entregando o recado',
    registrar_mecanica_faltando: '📝 Anotando mecânica que falta',
    ver_item_da_ficha: '🔎 Abrindo um item da ficha',
    abrir_na_tela: '🖥️ Abrindo na tela',
    olhar_tela: '👁️ Olhando a tela',
    propor_habilidade: '🛠️ Montando uma habilidade',
    propor_magia: '🛠️ Montando uma técnica elemental',
    propor_item: '🛠️ Montando um item',
    propor_combo: '🛠️ Montando um combo',
    propor_follow_up: '🛠️ Montando um follow-up',
    propor_npc: '👹 Montando um NPC',
    propor_tier_list: '🏆 Montando a Tier List',
    propor_varias_habilidades: '📦 Montando várias habilidades',
    propor_varias_magias: '📦 Montando várias técnicas',
    propor_varios_itens: '📦 Montando vários itens',
};

// Um lote conta cada item como uma criação (até este tanto por chamada).
const MAX_ITENS_EVENTO = 10;

export function rotuloDaFerramenta(nome) {
    const n = String(nome || '');
    if (ROTULOS_FERRAMENTA[n]) return ROTULOS_FERRAMENTA[n];
    return n.startsWith('propor_') ? '🛠️ Montando uma criação' : '🔧 Consultando os dados';
}

// Começo de um trabalho. `fase`: 'conversa' (mensagem no chat) | 'resumo' (resumo de sessão).
export function progressoInicial(fase = 'conversa', agora = Date.now()) {
    return { fase, rodada: 0, maxRodadas: 0, consultas: 0, criacoes: 0, atual: '', inicio: agora };
}

// Evento do serviço (services/sextaFeiraIA.js → aoProgresso):
//   { tipo: 'rodada', rodada, max }  — começou mais uma ida ao Gemini
//   { tipo: 'ferramenta', nome, quantidade? } — uma ferramenta vai rodar (num lote, quantidade = itens)
export function avancarProgresso(progresso, evento) {
    const p = progresso || progressoInicial();
    if (!evento || typeof evento !== 'object') return p;
    if (evento.tipo === 'rodada') {
        const rodada = Math.max(p.rodada, Math.max(0, Number(evento.rodada) || 0));
        const maxRodadas = Math.max(0, Number(evento.max) || p.maxRodadas || 0);
        return { ...p, rodada, maxRodadas, atual: rodada > 0 ? '✍️ Juntando o que achou' : p.atual };
    }
    if (evento.tipo === 'ferramenta') {
        const nome = String(evento.nome || '');
        const criacao = nome.startsWith('propor_');
        // Só os lotes (propor_varias_*) contam por item: o "itens" do propor_npc é o inventário do NPC.
        const lote = /^propor_vari/.test(nome);
        const quantas = criacao ? (lote ? Math.max(1, Math.min(MAX_ITENS_EVENTO, Math.floor(Number(evento.quantidade) || 1))) : 1) : 0;
        return { ...p, consultas: p.consultas + (criacao ? 0 : 1), criacoes: p.criacoes + quantas, atual: rotuloDaFerramenta(nome) };
    }
    return p;
}

// 0–95: sobe a cada passo (etapa conta 1, ferramenta meio) e nunca chega ao fim antes da resposta.
export function percentualProgresso(progresso, agora = Date.now()) {
    if (!progresso) return 0;
    const passos = (Number(progresso.rodada) || 0) + 0.5 * ((Number(progresso.consultas) || 0) + (Number(progresso.criacoes) || 0));
    // Mesmo parado num passo, o tempo empurra um pouco (1 passo a cada ~20 s).
    const tempo = Math.max(0, (agora - (Number(progresso.inicio) || agora)) / 20000);
    const p = 1 - 1 / (1 + 0.45 * (passos + tempo));
    return Math.max(5, Math.min(95, Math.round(5 + 90 * p)));
}

// Barra só quando vale a pena: já usou ferramenta ou passou alguns segundos.
export const SEGUNDOS_PARA_BARRA = 3;
export function mostrarBarra(progresso, agora = Date.now()) {
    if (!progresso) return false;
    if (progresso.consultas > 0 || progresso.criacoes > 0 || progresso.rodada > 0) return true;
    return agora - (Number(progresso.inicio) || agora) >= SEGUNDOS_PARA_BARRA * 1000;
}

export function segundosDecorridos(progresso, agora = Date.now()) {
    return progresso ? Math.max(0, Math.floor((agora - (Number(progresso.inicio) || agora)) / 1000)) : 0;
}

// "🛠️ Montando uma habilidade · etapa 2 · 3 consultas · 2 criações · 14 s"
export function textoProgresso(progresso, agora = Date.now()) {
    if (!progresso) return '';
    const s = segundosDecorridos(progresso, agora);
    const tempo = s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
    const base = progresso.atual || (progresso.fase === 'resumo' ? '📝 Escrevendo o resumo da sessão' : progresso.profundo ? '🧠 Pensando a fundo' : '💭 Pensando');
    return [
        base,
        progresso.rodada > 0 ? `etapa ${progresso.rodada + 1}` : '',
        progresso.consultas > 0 ? `${progresso.consultas} consulta${progresso.consultas === 1 ? '' : 's'}` : '',
        progresso.criacoes > 0 ? `${progresso.criacoes} criaç${progresso.criacoes === 1 ? 'ão' : 'ões'}` : '',
        tempo,
    ].filter(Boolean).join(' · ');
}
