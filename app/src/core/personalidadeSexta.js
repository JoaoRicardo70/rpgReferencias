// ==========================================
// 🎭 PERSONALIDADE DA SEXTA-FEIRA — lógica pura.
//
// A personalidade dela (prompt em core/sextaFeira.js) tem três tons:
//   - 'criador': Protocolo Chara — cúmplice, leal e zoeira com carinho, só com Natsu Ackermann.
//   - 'mestre':  confiança total com o Mestre da mesa — parceira de bastidor, direta e completa, ironia leve.
//   - 'jogador': deboche alto com o resto da mesa, e responde só o que foi perguntado (não entrega análise de graça).
//   - 'perigo':  Vida baixa ou risco de morte — fria, direta, só tática.
// Aqui ficam (1) o "clima da conversa": pistas do momento (hora, combate, a sorte recente nos dados) que vão no
// contexto para ela reagir ao que está acontecendo, e (2) as falas dos avisos do 3D (core/avisosSexta.js) em cada
// tom, sem IA (não gasta a chave do Gemini). Só leitura: nada é gravado.
// ==========================================

export const LIMIAR_PERIGO = 25; // % de Vida em que ela larga o sarcasmo
const EVENTOS_DA_SORTE = 12; // quantos eventos recentes do feed olhar para a "sorte nos dados"

const normalizar = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Natsu Ackermann (o personagem pode ser só "Natsu"): quem ativa o Protocolo Chara. Nome exato: um "Natsu Dragneel"
// qualquer não ganha o tratamento de criador.
export function ehCriador(nome) {
    const n = normalizar(nome).replace(/\s+/g, ' ');
    return n === 'natsu' || n === 'natsu ackermann';
}

// O tom de agora: perigo vence tudo; senão criador, Mestre ou jogador.
export function tomDaSexta({ meuNome, vidaPct, isMestre = false } = {}) {
    if (Number.isFinite(vidaPct) && vidaPct <= LIMIAR_PERIGO) return 'perigo';
    if (ehCriador(meuNome)) return 'criador';
    return isMestre ? 'mestre' : 'jogador';
}

export function periodoDoDia(hora) {
    if (hora === null || hora === undefined || hora === '') return null;
    const h = Number(hora);
    if (!Number.isFinite(h)) return null;
    if (h < 5) return 'madrugada';
    if (h < 12) return 'manhã';
    if (h < 18) return 'tarde';
    return 'noite';
}

// Acertos/erros recentes de quem fala no feed (só os próprios ataques: nada de ninguém mais).
export function sorteRecente(feed, meuNome, limite = EVENTOS_DA_SORTE) {
    const meus = (Array.isArray(feed) ? feed : []).slice(-limite)
        .filter(e => e && typeof e === 'object' && e.nome === meuNome && typeof e.acertouAlvo === 'boolean');
    let errosSeguidos = 0;
    for (let i = meus.length - 1; i >= 0 && !meus[i].acertouAlvo; i--) errosSeguidos++;
    let acertosSeguidos = 0;
    for (let i = meus.length - 1; i >= 0 && meus[i].acertouAlvo; i--) acertosSeguidos++;
    return { ataques: meus.length, acertos: meus.filter(e => e.acertouAlvo).length, errosSeguidos, acertosSeguidos };
}

// Linhas do "clima da conversa" para o contexto do Gemini. `vidaPct`/`emCombate`/`vezDe` vêm do que quem fala já pode
// ver (a própria ficha e a ordem de turno da cena); `feed` só conta os ataques de quem fala.
// `persona` (core/personasIA.js): a BB tem os próprios tons (ela só fala com o Mestre; o Natsu não é o criador dela).
const TONS_BB = {
    criador: 'kouhai travessa do Senpai (é o Natsu, criador da sua Mestra Sexta-Feira: respeito com provocação carinhosa; confiança total)',
    mestre: 'kouhai travessa do Senpai (confiança total: entrega tudo, com provocação e charme)',
    jogador: 'kouhai travessa do Senpai (confiança total: entrega tudo, com provocação e charme)',
    perigo: 'modo perigo: estrategista afiada e precisa (Vida baixa), travessura no mínimo',
};
export function climaDaConversa({ meuNome, vidaPct = null, emCombate = false, vezDe = null, feed = [], agora = new Date(), isMestre = false, persona = 'sexta' } = {}) {
    const tom = tomDaSexta({ meuNome, vidaPct, isMestre });
    const rotuloTom = persona === 'bb' ? TONS_BB[tom] : {
        criador: 'Protocolo Chara (é o seu criador: cúmplice, pode zoar com carinho; confiança total)',
        mestre: 'parceira do Mestre (confiança total: direta, completa, ironia leve)',
        jogador: 'deboche (é um jogador comum: provoque mais e responda só o que foi perguntado, sem entregar análise extra)',
        perigo: 'modo perigo: fria e tática (Vida baixa)',
    }[tom];
    const linhas = [`Tom a usar agora: ${rotuloTom}.`];
    const periodo = periodoDoDia(agora instanceof Date ? agora.getHours() : null);
    if (periodo) linhas.push(`Agora é ${periodo} para quem fala.`);
    if (Number.isFinite(vidaPct)) linhas.push(`Vida de quem fala: ${Math.round(vidaPct)}%.`);
    // Só se a vez é ou não de quem fala: o nome de outro da ordem (pode ser um NPC escondido) não entra no contexto.
    if (emCombate) linhas.push(vezDe && vezDe === meuNome ? 'Em combate; é a vez de quem fala.' : 'Em combate; não é a vez de quem fala.');
    const sorte = sorteRecente(feed, meuNome);
    if (sorte.errosSeguidos >= 3) linhas.push(`Quem fala errou os últimos ${sorte.errosSeguidos} ataques seguidos.`);
    else if (sorte.acertosSeguidos >= 3) linhas.push(`Quem fala acertou os últimos ${sorte.acertosSeguidos} ataques seguidos.`);
    return { tom, texto: `Clima do momento (use para dar vida à resposta, sem recitar):\n- ${linhas.join('\n- ')}` };
}

// ---------- 🔔 falas dos avisos do 3D ----------
// {pct} vira a % de Vida. Perigo é sempre seco (é hora de sobreviver, não de piada).
const FRASES = {
    combate: {
        criador: ['⚔️ Combate, chefe. Eu cuido dos números, você cuida de não apanhar.', '⚔️ Começou. Tenta voltar inteiro dessa vez, chefe.'],
        mestre: ['⚔️ Combate iniciado, Mestre. Números prontos quando precisar.'],
        jogador: ['⚔️ Combate. Tente não morrer no primeiro turno, sim?', '⚔️ Começou a briga. Vou fingir que confio na sua estratégia.', '⚔️ Hora do combate. Faça o criador sentir orgulho… ou pelo menos curiosidade.'],
        perigo: ['⚔️ Combate iniciado. Vida baixa: jogue na defensiva.'],
    },
    vida: {
        criador: ['⚠️ Chefe, Vida em {pct}%. Dá pra parar de apanhar? Sério.', '⚠️ {pct}% de Vida, chefe. Relaxa, você aguenta. Mas não abusa.'],
        mestre: ['⚠️ Vida em {pct}%, Mestre.'],
        jogador: ['⚠️ {pct}% de Vida. Esquivar também é uma opção, sabia?', '⚠️ Vida em {pct}%. Interessante estratégia, a de apanhar.'],
        perigo: ['⚠️ Vida em {pct}%. Recue, cure ou proteja-se. Agora.', '⚠️ {pct}% de Vida. Prioridade: sobreviver a este turno.'],
    },
    zero: {
        criador: ['💀 Vida zerada, chefe. Tô aqui. Respira, que a gente sai dessa.'],
        mestre: ['💀 Vida zerada, Mestre.'],
        jogador: ['💀 Vida zerada. Vou registrar isto nos Registros como "aprendizado".'],
        perigo: ['💀 Vida zerada. Avise o Mestre e veja suas opções de resistência.'],
    },
    vez: {
        criador: ['🎯 Sua vez, chefe. Mostra pra eles como se faz.', '🎯 Sua vez. Opções calculadas, gênio. Só escolher.'],
        mestre: ['🎯 Sua vez, Mestre. A mesa é sua.'],
        jogador: ['🎯 Sua vez. Sem pressão… a mesa inteira só está olhando.', '🎯 É a sua vez. Surpreenda-me (positivamente, de preferência).'],
        perigo: ['🎯 Sua vez. Vida baixa: pense na defesa antes do ataque.'],
    },
    proximo: {
        criador: ['⏭️ Você é o próximo, chefe. Já tô separando as opções.'],
        mestre: ['⏭️ Você é o próximo, Mestre.'],
        jogador: ['⏭️ Você é o próximo. Comece a pensar agora, por favor.', '⏭️ Próximo: você. Vá aquecendo a estratégia (ou a esperança).'],
        perigo: ['⏭️ Você é o próximo. Planeje a defesa.'],
    },
};

// A fala de um aviso no tom de agora. `sorteio` em [0, 1) escolhe entre as variações.
export function fraseDoAviso(tipo, tom, { pct = null, sorteio = Math.random() } = {}) {
    const pctArredondado = Math.round(Number(pct) || 0);
    const chave = tipo === 'vida' && Number.isFinite(pct) && pctArredondado <= 0 ? 'zero' : tipo;
    const porTom = FRASES[chave];
    if (!porTom) return '';
    const opcoes = porTom[tom] || porTom.jogador;
    const i = Math.min(opcoes.length - 1, Math.max(0, Math.floor((Number(sorteio) || 0) * opcoes.length)));
    return opcoes[i].replace('{pct}', String(pctArredondado));
}
