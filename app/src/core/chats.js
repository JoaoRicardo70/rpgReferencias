// Lógica pura dos chats da mesa (party, privados e grupos). Sem Firebase, sem React.

export const CHAT_PARTY_ID = 'party';
export const LIMITE_TEXTO_MENSAGEM = 500;
export const LIMITE_NOME_GRUPO = 40;
export const LIMITE_MENSAGENS_CARREGADAS = 100;

// Chave segura para o Firebase (mesmas regras de sanitizarNome, sem depender da store).
function chaveSegura(nome) {
    return typeof nome === 'string' ? nome.replace(/[.#$[\]/]/g, '_').trim() : '';
}

export function limparTextoMensagem(texto) {
    if (typeof texto !== 'string') return '';
    return texto.replace(/\s+/g, ' ').trim().slice(0, LIMITE_TEXTO_MENSAGEM);
}

export function limparNomeGrupo(nome) {
    if (typeof nome !== 'string') return '';
    return nome.replace(/\s+/g, ' ').trim().slice(0, LIMITE_NOME_GRUPO);
}

// O mesmo par de pessoas sempre gera o mesmo id, independente de quem abriu a conversa.
export function idChatPrivado(a, b) {
    const [x, y] = [chaveSegura(a), chaveSegura(b)].sort((p, q) => p.localeCompare(q));
    return `dm__${x}__${y}`;
}

export function montarChatPrivado(eu, outro, agora = Date.now()) {
    const membros = [chaveSegura(eu), chaveSegura(outro)];
    if (!membros[0] || !membros[1] || membros[0] === membros[1]) return null;
    return { id: idChatPrivado(eu, outro), tipo: 'privado', nome: '', membros, criadoPor: membros[0], criadoEm: agora };
}

// Retorna null quando o grupo é inválido (sem nome ou com menos de 2 pessoas no total).
export function montarChatGrupo(eu, nome, outrosMembros, agora = Date.now(), sufixo = Math.random().toString(36).slice(2, 8)) {
    const nomeLimpo = limparNomeGrupo(nome);
    const criador = chaveSegura(eu);
    const membros = [...new Set([criador, ...(outrosMembros || []).map(chaveSegura)].filter(Boolean))];
    if (!nomeLimpo || !criador || membros.length < 2) return null;
    return { id: `grp__${agora.toString(36)}${sufixo}`, tipo: 'grupo', nome: nomeLimpo, membros, criadoPor: criador, criadoEm: agora };
}

export function chatPartyPadrao() {
    return { id: CHAT_PARTY_ID, tipo: 'party', nome: 'Party', membros: [], criadoPor: '', criadoEm: 0 };
}

export function nomeDoChat(chat, meuNome) {
    if (!chat) return '';
    if (chat.tipo === 'party') return 'Party';
    if (chat.tipo === 'privado') return (chat.membros || []).find(m => m !== chaveSegura(meuNome)) || 'Conversa';
    return chat.nome || 'Grupo';
}

export function iconeDoChat(chat) {
    if (!chat) return '💬';
    if (chat.tipo === 'party') return '🍻';
    if (chat.tipo === 'privado') return '👤';
    return '👥';
}

// Mensagens de outras pessoas posteriores ao último instante lido.
export function contarNaoLidas(mensagens, lidoEm, meuNome) {
    if (!Array.isArray(mensagens)) return 0;
    const eu = chaveSegura(meuNome);
    const marco = Number(lidoEm) || 0;
    return mensagens.filter(m => m && m.autor !== eu && (Number(m.ts) || 0) > marco).length;
}

// Party sempre primeiro; depois por atividade mais recente.
export function ordenarChats(chats, ultimaAtividade = {}) {
    return [...chats].sort((a, b) => {
        if (a.tipo === 'party') return -1;
        if (b.tipo === 'party') return 1;
        const ta = ultimaAtividade[a.id] || a.criadoEm || 0;
        const tb = ultimaAtividade[b.id] || b.criadoEm || 0;
        return tb - ta;
    });
}

// Converte o objeto salvo em chatsMembros/{eu} numa lista de chats válidos.
export function chatsDoIndice(indice) {
    if (!indice || typeof indice !== 'object') return [];
    return Object.entries(indice)
        .filter(([, v]) => v && typeof v === 'object' && ['privado', 'grupo'].includes(v.tipo))
        .map(([id, v]) => ({
            id,
            tipo: v.tipo,
            nome: typeof v.nome === 'string' ? v.nome : '',
            membros: Array.isArray(v.membros) ? v.membros : Object.values(v.membros || {}),
            criadoPor: v.criadoPor || '',
            criadoEm: Number(v.criadoEm) || 0,
        }));
}

// Caminhos (relativos a mesas/{mesaId}) gravados de uma vez ao criar uma conversa:
// cada membro recebe uma cópia do cadastro, e só lê as conversas do próprio índice.
export function caminhosDeCriacao(chat) {
    const cadastro = { tipo: chat.tipo, nome: chat.nome || '', membros: chat.membros, criadoPor: chat.criadoPor, criadoEm: chat.criadoEm };
    const updates = {};
    chat.membros.forEach(m => { updates[`chatsMembros/${m}/${chat.id}`] = cadastro; });
    return updates;
}

export function formatarHoraMensagem(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hour12: false });
}

// 📱💻 QUAL APARELHO está na call. A presença é por nome (tavernaAtivos), mas a mesma conta pode estar aberta no PC e
// no celular: `tavernaAparelhos[nome]` guarda o id do aparelho que entrou (services/aparelho.js), e só ELE liga o
// microfone e a voz. Sem registro (presença antiga, de antes disto) vale para qualquer aparelho, como antes.
// A chave segue a mesma regra de sanitizarNome (stores/useStore.js): caracteres que quebram caminhos do banco viram _.
export const chaveAparelhoTaverna = (nome) => String(nome || '').replace(/[.#$\[\]\/]/g, '_').trim();

export function aparelhoNaCall(cenario, nome) {
    const mapa = cenario && cenario.tavernaAparelhos;
    return mapa && typeof mapa === 'object' ? (mapa[chaveAparelhoTaverna(nome)] || '') : '';
}

// Está na call E é por este aparelho (ou não há registro de aparelho).
export function naCallNesteAparelho(cenario, nome, aparelho) {
    const lista = cenario && Array.isArray(cenario.tavernaAtivos) ? cenario.tavernaAtivos : [];
    if (!nome || !lista.includes(nome)) return false;
    const registrado = aparelhoNaCall(cenario, nome);
    return !registrado || !aparelho || registrado === aparelho;
}

// Está na call, mas por OUTRO aparelho da mesma conta.
export function naCallEmOutroAparelho(cenario, nome, aparelho) {
    const lista = cenario && Array.isArray(cenario.tavernaAtivos) ? cenario.tavernaAtivos : [];
    if (!nome || !aparelho || !lista.includes(nome)) return false;
    const registrado = aparelhoNaCall(cenario, nome);
    return !!registrado && registrado !== aparelho;
}

// Voz: alterna a presença de um jogador na Sala da Party (mesma regra usada no Mapa).
//  - fora da call → entra, por este aparelho;
//  - na call por este aparelho → sai;
//  - na call por OUTRO aparelho → a call passa para este (o outro desliga sozinho), sem sair e entrar de novo.
export function alternarPresencaNaTaverna(cenario, meuNome, aparelho) {
    const novo = JSON.parse(JSON.stringify(cenario || {}));
    if (!Array.isArray(novo.tavernaAtivos)) novo.tavernaAtivos = [];
    const mapa = novo.tavernaAparelhos && typeof novo.tavernaAparelhos === 'object' ? novo.tavernaAparelhos : {};
    const chave = chaveAparelhoTaverna(meuNome);
    if (novo.tavernaAtivos.includes(meuNome)) {
        if (aparelho && mapa[chave] && mapa[chave] !== aparelho) mapa[chave] = aparelho;
        else { novo.tavernaAtivos = novo.tavernaAtivos.filter(n => n !== meuNome); delete mapa[chave]; }
    } else {
        novo.tavernaAtivos.push(meuNome);
        if (aparelho) mapa[chave] = aparelho;
    }
    if (Object.keys(mapa).length) novo.tavernaAparelhos = mapa; else delete novo.tavernaAparelhos;
    return novo;
}

// Troca de personagem (ex.: o Mestre usando "Controlar"): quem estava na call com o nome antigo continua na call com o nome
// novo, em vez de ser derrubado. Se o nome novo já estava na call, só sai o antigo. Sem o antigo na call, nada muda.
export function transferirPresencaNaTaverna(cenario, anterior, novo) {
    const base = JSON.parse(JSON.stringify(cenario || {}));
    const lista = Array.isArray(base.tavernaAtivos) ? base.tavernaAtivos : [];
    if (!anterior || !novo || anterior === novo || !lista.includes(anterior)) return base;
    base.tavernaAtivos = lista.filter(n => n !== anterior);
    if (!base.tavernaAtivos.includes(novo)) base.tavernaAtivos.push(novo);
    // O aparelho que estava na call com o nome antigo continua sendo o da call com o nome novo.
    if (base.tavernaAparelhos && typeof base.tavernaAparelhos === 'object') {
        const ap = base.tavernaAparelhos[chaveAparelhoTaverna(anterior)];
        delete base.tavernaAparelhos[chaveAparelhoTaverna(anterior)];
        if (ap) base.tavernaAparelhos[chaveAparelhoTaverna(novo)] = ap;
    }
    if (base.tavernaMestres && typeof base.tavernaMestres === 'object') delete base.tavernaMestres[anterior];
    return base;
}

// Quem está na call como Mestre (destaque no cartão da Sala da Party): `tavernaMestres[nome] = true`. Em Modo Jogador o
// Mestre sai desse mapa e perde o destaque. Devolve o mesmo cenário se nada muda.
export function marcarMestreNaTaverna(cenario, nome, ehMestre, dono = true) {
    if (!nome) return cenario;
    const atual = cenario && cenario.tavernaMestres ? cenario.tavernaMestres[nome] : undefined;
    if (ehMestre ? atual === dono : !atual) return cenario;
    const novo = JSON.parse(JSON.stringify(cenario || {}));
    const mapa = novo.tavernaMestres && typeof novo.tavernaMestres === 'object' ? novo.tavernaMestres : {};
    if (ehMestre) mapa[nome] = dono; else delete mapa[nome];
    novo.tavernaMestres = mapa;
    return novo;
}

// Texto amigável para o motivo de uma falha do Firebase nos chats.
export function descreverErroChat(erro) {
    if (!erro) return 'Não foi possível enviar. Verifique a conexão.';
    const codigo = String(erro.codigo || '').toLowerCase();
    if (codigo.includes('permission')) {
        return 'O banco de dados recusou a gravação (permission_denied): as regras do Firebase ainda não liberam os chats desta mesa.';
    }
    if (codigo.includes('network') || codigo.includes('unavailable') || codigo.includes('disconnected')) {
        return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
    }
    return `Falha ao ${erro.operacao || 'enviar'}: ${erro.codigo}`;
}
