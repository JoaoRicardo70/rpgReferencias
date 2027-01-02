import { personaAtiva, dadosDaPersona } from '../../core/personasIA';
import { recadosNovos, recadosDepois, mensagemDoRecado } from '../../core/recadosSexta';
import { juntarConversas } from '../../core/conversaSexta';
import { enviarRecado, apagarRecados } from '../../services/recadosSexta';
import { notificar } from '../../services/notificacoes';
import { resumirParaNotificacao } from '../../core/notificacoes';

import React, { createContext, useContext, useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { ref, set, get } from 'firebase/database';
import { db, auth } from '../../services/firebase-config';
import useStore, { sanitizarNome, fichaPadrao } from '../../stores/useStore';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import {
    MODELO_GEMINI_PADRAO, montarHistoricoGemini,
    adicionarMensagemUsuario, selecionarLoreRelevante, montarInstrucaoSistema,
    listarAlvosMencao, descreverMencoes, normalizarCapitulos,
} from '../../core/sextaFeira';
import { pararVoz, comecarFalaGradual } from '../../services/falaSexta';
import { useDialogosSexta } from './DialogosSexta';
import usePedidosCriacao from '../../hooks/usePedidosCriacao';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { DECLARACOES_FERRAMENTAS, executarFerramenta, montarContextoInicial } from '../../core/sextaFeiraFerramentas';
import { DECLARACOES_CRIACAO, TIPOS_PEDIDO_JOGADOR } from '../../core/sextaFeiraCriacao';
import { progressoInicial, avancarProgresso } from '../../core/progressoSexta';
import { NIVEIS_RACIOCINIO, nivelDoPedido, configuracaoDePensamento, rodadasDoNivel, prazoPrimeiroTexto } from '../../core/raciocinioSexta';
import { entenderLocal, pareceCriacao, talvezNaReferencia, sugerirLocal } from '../../core/sextaLocal';
import { responderLocal, respostaSemIA, limparErro } from '../../core/sextaLocalRespostas';
import { comecarNpc, criacaoPendente, perguntaDoNpc, avancarNpc, lerNpcColado, ehNpcColado, ajusteDoNpc } from '../../core/npcGuiado';
import { comecarCriacao, perguntaDaCriacao, avancarCriacao, argsDaCriacao, lerCriacaoColada, ehCriacaoColada, lerAjuste, cartaoParaAjustar, itemCitado, ajustesRapidos, nomeDoTipo, FERRAMENTA as FERRAMENTA_DA_CRIACAO } from '../../core/criacaoGuiada';
import { pedidoDeTierList, ranksPorPoder } from '../../core/criacaoCombo';
import { AMEACAS_NPC } from '../../core/npcSexta';
import { normal } from '../../core/mecanicasTexto';
import { overridesDoCompendio } from '../../core/compendioBase';
import { precisaInsistir, mensagemInsistir, avisoSemCartao, textoDoErro, podeNaInsistencia, mexeNaMesa, prometeuCartao, terminaEmPergunta } from '../../core/cartaoPrometido';
import { acharPropostaAberta, diferencasProposta, semARegra } from '../../core/revisaoProposta';
import { destinoDoDestaque, DURACAO_DESTAQUE } from '../../core/destaqueSexta';
import { entenderComando, respostaDaConfirmacao, comandoPendente, DECLARACAO_COMANDAR } from '../../core/comandosSexta';
import { preverOrdens, executarOrdens, desfazerUltima } from '../../services/comandosSexta';
import { DECLARACOES_ACOES, NOMES_ACOES, ACOES_SO_MESTRE, executarAcaoMapa } from '../../core/sextaFeiraAcoes';
import { DECLARACOES_TELA, NOMES_TELA, DESTINOS_TELA, executarAcaoTela } from '../../core/telaSexta';
import { DECLARACAO_LER_ABA, executarLerAba } from '../../core/abasSexta';
import { planejarCriacaoNoSupremo, planejarEdicaoNoSupremo, podeApagarModeloCriado } from '../../core/supremoSexta';
import { salvarModelo, removerModelo } from '../../services/registro-sync';
import { lerItensDaMesa } from '../../services/itensMesa';
import { DECLARACAO_OLHAR_TELA, NOME_OLHAR_TELA, adicionarImagensAoPedido, nomeDaAba } from '../../core/visaoSexta';
import { capturarTela } from '../../services/capturaTela';
import { lerChamada } from '../../services/chamadaSexta';
import { nivelDeConfianca, podeAplicarDireto, propostasParaAutoAplicar } from '../../core/confiancaSexta';
import { montarFichaNpc } from '../../core/npcSexta';
import { criarRascunho, VALIDADE_ACAO_RASCUNHO_MS } from '../../core/rascunhoSexta';
import { climaDaConversa, tomDaSexta, sorteRecente, periodoDoDia } from '../../core/personalidadeSexta';
import { comentario } from '../../core/falasSexta';
import { pedeDeNovo, pedidoSobreIA, quandoVolta, textoDoUso } from '../../core/usoIA';
import { conferirCota, cotaVoltaEm, liberarCota, usoDeHoje } from '../../services/cotaIA';
import { salvarConfig } from '../../core/configuracoes';
import { fotoParaAvisos, porcentagemDeVida, pedidoDeAvisos, definirAvisosFalados } from '../../core/avisosSexta';
import {
    montarLinhasSessao, listarDestinosRegistros, montarPedidoResumo, extrairDestinoSugerido, montarTextoMemoria,
} from '../../core/sextaFeiraSessao';
import {
    carregarEventosFeedDesde, carregarTranscricoesDesde, memorizarFato, apagarFato,
    lerUltimoResumoEm, gravarUltimoResumoEm, carregarChat, salvarChat, LIMITE_MENSAGENS_CHAT_SALVAS,
    chaveVersaoArco, salvarVersaoArco, listarVersoesArco, guardarNaLixeira, listarLixeira, removerDaLixeira,
    enviarPendente, lerFichaReferencia, guardarFichaReferencia, apagarFichaReferencia, marcarAbasFichaReferencia,
    carregarMecanicasPedidas, registrarMecanicaPedida, apagarMecanicaPedida,
} from '../../services/sextaFeiraDados';
import { prepararFichaReferencia, normalizarAbas, VALIDADE_CACHE_REFERENCIA_MS } from '../../core/fichaReferencia';
import { organizarPaginasPdf } from '../../core/pdfAbas';
import { listaDePedidos, pedidoJaExiste, MAX_PEDIDOS_MECANICA } from '../../core/mecanicasPedidas';
import { lerDocx } from '../../core/docxTexto';
import { racaPrincipalVisivel, VIEWER_MESTRE, VIEWER_DONO_JOGADOR } from '../../core/racasVisibilidade';

import useConfigSextaFeira from './useConfigSextaFeira';
import { PERIODOS_RESUMO, INTERVALO_VERSAO_EDICAO_MS, inicioDoDia, PREFERENCIAS_CHAT_PADRAO, lerPreferenciasChat, salvarPreferenciasChat, chaveChatLocal, marcarPassagem, passagemRecente, marcarChatPendente, limparChatPendente, chatPendente, carregarPdfjs, baseRanks, extendedLetters, extendedRanks, TODOS_RANKS, lerNaoEntendi, anotarNaoEntendi } from './sextaFeiraChatLocal';
// Reexportados: quem importava daqui continua funcionando.
export { PERIODOS_RESUMO, PREFERENCIAS_CHAT_PADRAO, baseRanks, extendedLetters, extendedRanks, TODOS_RANKS };

const AIFormContext = createContext(null);
// O recado só sai do banco depois que a conversa salvou (a gravação espera 1,5 s).
const ESPERA_APAGAR_RECADO_MS = 4000;
const VALIDADE_PEDIDO_MS = 30000; // botão de um aviso: se a conversa demorar mais que isso para abrir, o momento passou
const MAX_CONFERENCIAS_RECADO = 15; // ~1 minuto conferindo se a conversa com o recado já foi salva

export function useAIForm() {
    const ctx = useContext(AIFormContext);
    if (!ctx) return null;
    return ctx;
}

// 🙈 Raça que vai à IA: a real, a menos que esteja oculta para quem fala (secreta) e ele não seja Mestre (core/racasVisibilidade.js).
function racaParaIA(cenario, ficha, isMestre) {
    const v = racaPrincipalVisivel(cenario, ficha, isMestre ? VIEWER_MESTRE : VIEWER_DONO_JOGADOR);
    return v.oculta ? (v.texto || 'N/A') : ((ficha && ficha.bio && ficha.bio.raca) || 'N/A');
}

// 📄 Cópias baixadas das fichas de referência, compartilhadas por todos os provedores da Sexta-Feira na página.
const cacheReferenciaModulo = new Map();
// Versão de cada ficha: guardar/apagar sobe a versão, e um download que começou antes não grava a cópia velha.
const versaoReferenciaModulo = new Map();
export function limparCacheReferencia() { cacheReferenciaModulo.clear(); versaoReferenciaModulo.clear(); }
const versaoReferencia = (chave) => versaoReferenciaModulo.get(chave) || 0;
const subirVersaoReferencia = (chave) => versaoReferenciaModulo.set(chave, versaoReferencia(chave) + 1);

// 📄 Tamanho máximo do anexo que vai para o Gemini (o resto é cortado). Um anexo maior pode ter as partes escolhidas
// (📑 seletor de blocos, core/blocosTexto.js) antes de ir.
export const MAX_CHARS_ANEXO = 15000;
export function cortarAnexo(texto) {
    const t = String(texto || '');
    return t.length > MAX_CHARS_ANEXO ? `${t.substring(0, MAX_CHARS_ANEXO)}\n...[TEXTO TRUNCADO]` : t;
}

// A última mensagem (fora recados) é um erro que o ↻ refaz?
const ultimaFalhou = (historico) => { const m = [...historico].reverse().find(x => x && x.tipo !== 'recado'); return !!m && m.role === 'erro' && m.tipo !== 'sem-chave'; };
// ⚡ A IA não atendeu (rede, demora ou sobrecarga): o app responde o que souber em vez de mostrar um erro técnico.
const iaNaoAtendeu = (err) => !!err && (!!err.rede || !!err.tempo || !!err.cortado || Number(err.status) >= 500);
// Por que ela não atendeu, em poucas palavras (entra no meio da frase de core/sextaLocalRespostas.js > respostaSemIA).
const motivoDaFalha = (err) => (err?.rede ? 'a sua conexão com ela caiu' : Number(err?.status) >= 500 ? 'os servidores do Google estão lotados agora' : err?.cortado ? 'a resposta dela se perdeu no caminho' : 'ela ficou muda agora');
// Nomes que quem fala pode citar num pedido direto (core/sextaLocal.js): as fichas da mesa e quem ele vê no Mapa.
const nomesConhecidos = () => {
    const s = useStore.getState();
    return [s.meuNome, ...Object.keys(s.personagens || {}), ...((s.mapaSexta && s.mapaSexta.tokens) || []).map(t => t && t.nome)].filter(Boolean);
};
// 🎮 O que é preciso para entender uma ordem ("liga a Fênix", "tomei 500 de dano": core/comandosSexta.js), lido na hora.
const contextoComando = (semIA) => {
    const s = useStore.getState();
    return { ficha: s.minhaFicha || null, personagens: s.personagens || {}, nomes: nomesConhecidos(), meuNome: s.meuNome, isMestre: !!s.isMestre, semIA };
};
const FALA_DA_ORDEM = { ligar: 'ordemLigar', equipar: 'ordemEquipar', dano: 'ordemDano', cura: 'ordemCura', energia: 'ordemEnergia', estado: 'ordemEstado', turno: 'ordemTurno' };
const semMarcas = (t) => String(t || '').replace(/\*\*/g, '').replace(/→/g, 'para');
// A IA pediu para mexer na ficha: as mesmas ordens, sempre com a caixa de confirmação (o modelo pode ter sido induzido por um texto).
async function comandarPelaIA(args, dialogos) {
    const pedidos = (Array.isArray(args && args.comandos) ? args.comandos : []).filter(c => typeof c === 'string').slice(0, 8);
    const lidos = pedidos.map(c => [c, entenderComando(c, contextoComando(true))]);
    const ruins = lidos.filter(([, r]) => !r || !r.ordens).map(([c, r]) => `"${c}": ${(r && r.aviso) || 'não entendi; use um dos formatos da ferramenta com o nome exato da ficha'}${r && r.opcoes ? ` (${r.opcoes.join(' | ')})` : ''}`);
    const ordens = lidos.flatMap(([, r]) => (r && r.ordens) || []);
    const previas = preverOrdens(ordens);
    const boas = previas.filter(p => !p.erro).map(p => p.ordem);
    const erros = [...ruins, ...previas.filter(p => p.erro).map(p => semMarcas(p.erro))];
    if (!boas.length) return { erro: erros.join(' ') || 'Nenhuma ordem.' };
    const quem = () => `${useStore.getState().mesaId}|${useStore.getState().meuNome}`;
    const antes = quem();
    const ok = await dialogos.confirmar({ titulo: '🎮 Posso fazer isto?', mensagem: previas.filter(p => p.texto).map(p => `• ${semMarcas(p.texto)}`).join('\n'), textoConfirmar: 'Fazer' });
    if (!ok) return { erro: 'A pessoa não confirmou: nada mudou.' };
    if (quem() !== antes) return { erro: 'A mesa ou o personagem mudou enquanto a pergunta estava aberta: nada mudou.' };
    const r = executarOrdens(boas);
    return { ok: r.linhas.length > 0, feito: r.linhas.map(semMarcas), ...(erros.length || r.erros.length ? { naoFeito: [...erros, ...r.erros.map(semMarcas)] } : {}), instrucao: 'Diga em uma frase o que foi feito (e o que não foi). Para voltar atrás, a pessoa escreve "desfazer".' };
}
// O que entenderLocal precisa saber da mesa (com "Dados da mesa" desligado: nada dela).
const contextoLocal = (mesa, isMestre, historico) => {
    const s = useStore.getState();
    const dela = [...(historico || [])].reverse().filter(m => m && m.tipo !== 'recado' && m.role !== 'user');
    const ultima = dela[0];
    // "legal" no meio não apaga o assunto: o que vem antes de uma conversa fiada continua valendo para "e a mana?" e "o que achou?".
    const assunto = dela.find(m => !(m.role === 'ai' && m.plano && m.plano.id === 'conversa'));
    const daIA = !!ultima && ultima.role === 'ai' && !ultima.local;
    return {
        ficha: mesa ? s.minhaFicha || null : null, nomes: mesa ? nomesConhecidos() : [], isMestre,
        anterior: (assunto && assunto.role === 'ai' && assunto.plano) || null,
        daVez: {
            dela: !!ultima && ultima.role === 'ai' && !!ultima.local, rolou: !!assunto && !!assunto.local && /^🎲 \d+d/.test(assunto.texto || ''),
            comOpcoes: !!ultima && Array.isArray(ultima.opcoes) && ultima.opcoes.length > 0,
            iaPerguntou: daIA && ((ultima.propostas || []).length > 0 || String(ultima.texto || '').slice(-300).includes('?')),
        },
        compendio: mesa ? overridesDoCompendio(s.personagens, s.minhaFicha) : null,
    };
};
// 🎭 As últimas respostas dela (para não repetir fala) e o que está acontecendo agora (core/falasSexta.js).
const RESPOSTAS_LEMBRADAS = 16;
const respostasRecentes = (historico) => (historico || []).filter(m => m && m.role === 'ai' && m.tipo !== 'recado' && typeof m.texto === 'string').slice(-RESPOSTAS_LEMBRADAS).map(m => m.texto);
function momentoLocal({ mesa, meuNome, foto }) {
    const agora = new Date();
    const base = { agora, periodo: periodoDoDia(agora.getHours()) };
    if (!mesa) return base;
    const s = useStore.getState();
    const { errosSeguidos, acertosSeguidos } = sorteRecente(s.feedCombate, meuNome);
    let fadigaPct = 0;
    try { fadigaPct = s.minhaFicha ? Number(calcularFadigaAtual(s.minhaFicha)) || 0 : 0; } catch (e) { /* ficha incompleta: sem comentário de cansaço */ }
    return { ...base, suaVez: !!(foto && foto.emCombate && foto.vezDe && foto.vezDe === meuNome), errosSeguidos, acertosSeguidos, fadigaPct };
}
const LIMITE_NPC_GUARDADO = 20000;
const TEXTO_NPC_COLADO = '📥 Ficha de NPC colada da outra IA';
const TEXTO_CRIACAO_COLADA = '📥 Criação colada da outra IA';
const COMO_AJUSTAR = {
    magia: 'Quer mudar algo? Toque num ajuste ou escreva do seu jeito ("alcance 10", "adiciona sangrando por 2 turnos", "muda o nome para ...").',
    item: 'Quer mudar algo? Toque num ajuste ou escreva do seu jeito ("raridade lendária", "acerto +3", "rouba 5% de vida", "muda o nome para ...").',
    combo: 'Quer mudar algo? Escreva do seu jeito ("adiciona Chute Final (acerto +2)", "tira o último golpe", "muda o nome para ...").',
    followup: 'Quer mudar o nome ou a descrição? É só escrever ("muda o nome para ...").',
};
// ✏️ "mais forte", "alcance 10": ajusta o cartão aberto (com a IA ligada, só o que ela mesma montou sem a IA) ou, sem a IA, algo da
// ficha citado pelo nome. { tipo, editar, nome, alvo?, args } | { aviso } | null.
function ajusteLocal(texto, { historico, semIA, ficha }) {
    const t = ` ${normal(texto).replace(/[^a-z0-9]+/g, ' ')} `;
    // "coloca sangrando no Bruno" é sobre o Bruno, não sobre a técnica.
    if (nomesConhecidos().some(n => n.length >= 3 && t.includes(` ${normal(n).replace(/[^a-z0-9]+/g, ' ').trim()} `)) && !/\bnome\b|\bdescricao\b/.test(t)) return null;
    const citado = itemCitado(texto, ficha);
    const lido = citado ? lerAjuste(citado.texto, citado.tipo, citado.item, { ficha }) : null;
    const aberto = cartaoParaAjustar(historico);
    // Citou algo da ficha ("deixa a Bola Ardente com alcance 12"): é dela que se fala, não do cartão aberto com outro nome.
    const daFicha = !!lido && !(aberto && normal(aberto.cartao.objeto.nome) === normal(citado.item.nome));
    if (aberto && !daFicha && (semIA || aberto.local)) {
        const { cartao } = aberto;
        const doCartao = lerAjuste(texto, cartao.tipo, cartao.objeto, { ficha });
        if (doCartao) return doCartao.aviso ? { ...doCartao, opcoes: ajustesRapidos(cartao.tipo, cartao.objeto) } : { tipo: cartao.tipo, editar: cartao.id, nome: cartao.objeto.nome, ...(cartao.alvo ? { alvo: cartao.alvo } : {}), args: doCartao.args };
    }
    if (!lido || !semIA) return null;
    return lido.aviso ? lido : { tipo: citado.tipo, editar: String(citado.item.id ?? citado.item.nome), nome: citado.item.nome, args: lido.args };
}
const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;

// Marca da mensagem que levou a foto da tela (o ↻ Tentar de novo tira uma foto nova).
const MARCA_TELA = '👁️ [Tela anexada]';

// 🔐 O nick da conta logada (a parte antes do @ do login), para a confiança do criador (core/confiancaSexta.js).
function nickDaConta() {
    try { return String(auth?.currentUser?.email || '').split('@')[0]; } catch (e) { return ''; }
}

// `local`: onde esta conversa está na tela — 'aba' (aba Oráculo, que sai de cena se a Sexta mudar de aba) ou 'gaveta'
// (a gaveta lateral, que fica por cima de qualquer aba).
export function AIFormProvider({ children, local = 'aba' }) {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome) || 'Desconhecido';
    const personagens = useStore(s => s.personagens) || {};
    const poderesGlobais = useStore(s => s.poderes) || {};
    const habilidadesGlobais = useStore(s => s.habilidades) || {};
    const formasGlobais = useStore(s => s.formas) || {};
    const inventarioGlobal = useStore(s => s.inventario) || {};
    const mesaId = useStore(s => s.mesaId);
    const isMestre = useStore(s => s.isMestre);
    const sextaFeiraConfig = useStore(s => s.sextaFeiraConfig);
    // A config da MESA (a chave do Mestre), para a tela de configuração; `sextaFeiraConfig` é a que vale para mim.
    const sextaFeiraConfigMesa = useStore(s => s.sextaFeiraConfigMesa);
    // 🎭 Persona que responde (core/personasIA.js): a BB só para o Mestre; o resto fala com a Sexta-Feira.
    const persona = useStore(s => personaAtiva({ isMestre: s.isMestre, escolhida: s.personaIAEscolhida }));
    const registrosCompartilhados = useStore(s => s.registrosCompartilhados);
    const sextaFeiraMemoria = useStore(s => s.sextaFeiraMemoria);
    const sextaFeiraPendentes = useStore(s => s.sextaFeiraPendentes);
    // 🪟 Modais no tema (components/ia/DialogosSexta.jsx); sem o provider, janelas do navegador.
    const dialogos = useDialogosSexta();

    // 🔒 Registros da mesa (hooks/useSextaFeiraMesa.js): só Mestre/Co-Mestre editam, e o Futuro
    // ("Ecos do Futuro") é só deles. Sem Registros na mesa, cada um edita os seus, como antes.
    const podeEditarRegistros = isMestre || !registrosCompartilhados;
    const podeVerFuturo = isMestre || !registrosCompartilhados;
    const iaConfigurada = !!(sextaFeiraConfig && sextaFeiraConfig.chaveGemini);

    const [subAba, setSubAba] = useState('chat');
    const [mensagem, setMensagem] = useState('');
    const [historico, setHistorico] = useState([]);
    const [carregando, setCarregando] = useState(false);
    // 🔇 Sair da aba/app não deixa a Sexta-Feira falando sozinha — menos na chamada 📞: ali a conversa só troca de lugar
    // (aba Oráculo → gaveta) e ela termina a frase; quem a cala é desligar ou interromper (services/chamadaSexta.js).
    useEffect(() => () => { if (!lerChamada().emChamada) pararVoz(); }, []);

    // Texto da resposta enquanto ela ainda está sendo escrita (streaming); null quando parada.
    const [respostaParcial, setRespostaParcial] = useState(null);
    // ✍️ Cartões que a Sexta-Feira já preparou nesta resposta, mostrados enquanto ela ainda escreve.
    const [propostasParciais, setPropostasParciais] = useState([]);
    const [arquivoTexto, setArquivoTexto] = useState('');
    const [nomeArquivo, setNomeArquivo] = useState('');
    // 📑 O anexo inteiro (antes do corte), para escolher só algumas partes: { nome, texto, escolha?: { escolhidos, total } }.
    const [anexoCompleto, setAnexoCompleto] = useState(null);
    // ⏳ O que a Sexta-Feira está fazendo agora (barra de progresso no chat, core/progressoSexta.js); null = parada.
    const [progressoSexta, setProgressoSexta] = useState(null);
    // 👁️ A próxima mensagem leva uma foto da tela (só na gaveta: na aba da Sexta-Feira a tela é o próprio chat).
    const [verTela, setVerTela] = useState(false);
    const podeVerTela = local === 'gaveta';
    const chatRef = useRef(null);
    const fileInputRef = useRef(null);

    const [loreFoco, setLoreFoco] = useState('presente');
    const [novoPersonagem, setNovoPersonagem] = useState('');
    const [novoAvatar, setNovoAvatar] = useState('');

    // 🔥 PONTE DEFINITIVA: capítulos/arcos vivem no Zustand (useStore.js), fonte única
    // compartilhada com o HUD MapaSextaFeira — nada de localStorage/CustomEvent aqui.
    const capitulosPresente = useStore(s => s.loreCapitulosPresente);
    const setCapitulosPresente = useStore(s => s.setLoreCapitulosPresente);
    const capituloAtivoId = useStore(s => s.loreCapituloAtivoId);
    const setCapituloAtivoId = useStore(s => s.setLoreCapituloAtivoId);
    const arcoAtivoIdPresente = useStore(s => s.loreArcoAtivoIdPresente);
    const setArcoAtivoIdPresente = useStore(s => s.setLoreArcoAtivoIdPresente);

    const capitulosFuturo = useStore(s => s.loreCapitulosFuturo);
    const setCapitulosFuturo = useStore(s => s.setLoreCapitulosFuturo);
    const capFuturoAtivoId = useStore(s => s.loreCapFuturoAtivoId);
    const setCapFuturoAtivoId = useStore(s => s.setLoreCapFuturoAtivoId);
    const arcoAtivoIdFuturo = useStore(s => s.loreArcoAtivoIdFuturo);
    const setArcoAtivoIdFuturo = useStore(s => s.setLoreArcoAtivoIdFuturo);

    useEffect(() => {
        const cap = capitulosPresente.find(c => c.id === capituloAtivoId);
        if (cap && cap.arcos.length > 0 && !cap.arcos.some(a => a.id === arcoAtivoIdPresente)) setArcoAtivoIdPresente(cap.arcos[0].id);
    }, [capituloAtivoId, capitulosPresente, arcoAtivoIdPresente]);

    useEffect(() => {
        const cap = capitulosFuturo.find(c => c.id === capFuturoAtivoId);
        if (cap && cap.arcos.length > 0 && !cap.arcos.some(a => a.id === arcoAtivoIdFuturo)) setArcoAtivoIdFuturo(cap.arcos[0].id);
    }, [capFuturoAtivoId, capitulosFuturo, arcoAtivoIdFuturo]);

    const capituloAtivoObj = useMemo(() => loreFoco === 'presente' ? capitulosPresente.find(cap => cap.id === capituloAtivoId) : capitulosFuturo.find(cap => cap.id === capFuturoAtivoId), [loreFoco, capitulosPresente, capituloAtivoId, capitulosFuturo, capFuturoAtivoId]);
    
    const arcoAtivoObj = useMemo(() => {
        const arcId = loreFoco === 'presente' ? arcoAtivoIdPresente : arcoAtivoIdFuturo;
        return capituloAtivoObj?.arcos?.find(a => a.id === arcId) || capituloAtivoObj?.arcos?.[0];
    }, [capituloAtivoObj, loreFoco, arcoAtivoIdPresente, arcoAtivoIdFuturo]);

    useEffect(() => {
        if (!podeVerFuturo && loreFoco !== 'presente') setLoreFoco('presente');
    }, [podeVerFuturo, loreFoco]);

    const textoAtivo = arcoAtivoObj?.texto || '';
    const tierListAtiva = capituloAtivoObj?.tierList || [];

    // 💾 CONVERSA: cópia local por mesa + jogador (localStorage) e cópia na mesa
    // (mesas/{mesaId}/sextaFeira/chats/{nome}), que aparece em qualquer aparelho.
    //  - Ao abrir (ou trocar de mesa/personagem): mostra a cópia local na hora e busca a da mesa.
    //    Se ninguém mexeu na conversa enquanto isso, a da mesa (quando existe) vence.
    //  - Se a pessoa mandou mensagens enquanto carregava, elas são somadas à da mesa; se limpou a
    //    conversa, a limpeza vale (e apaga a da mesa).
    //  - Só depois dessa primeira leitura as mudanças são gravadas na mesa (debounce), e nunca
    //    se forem iguais ao que já está lá.
    const historicoRef = useRef(historico);
    historicoRef.current = historico;
    const chatCarregadoRef = useRef(null);
    // Mesma marca de chatCarregadoRef, em estado: os recados (abaixo) só entram depois que a conversa carregou.
    const [chatPronto, setChatPronto] = useState('');
    const ultimoChatSalvoRef = useRef(null);
    // A conversa da mesa carregou de verdade (false = só a cópia deste navegador): só então um recado pode sair do banco.
    const bancoOkRef = useRef(false);
    // O último JSON que a mesa CONFIRMOU ter gravado (salvarChat terminou): é por ele que um recado sai do banco.
    const chatConfirmadoRef = useRef(null);
    // Conversa local recém-lida que ainda não chegou à tela: até ela chegar, o histórico em
    // memória é o da mesa/personagem anterior e não pode ser gravado na chave nova.
    const aguardandoLocalRef = useRef(null);
    useEffect(() => {
        chatCarregadoRef.current = null;
        bancoOkRef.current = false;
        chatConfirmadoRef.current = null;
        ultimoChatSalvoRef.current = null;
        if (!meuNome) return undefined;
        let local = [];
        // A cópia local foi lida de verdade (existe e é uma lista): só assim "vazia e pendente" quer dizer "foi limpa".
        let localLido = false;
        try {
            let salvo = localStorage.getItem(chaveChatLocal(mesaId, meuNome));
            if (salvo === null) {
                // Migração, uma vez só: a conversa antiga (sem mesa) vai pra esta mesa e a chave
                // antiga é apagada, pra não reaparecer nas outras mesas.
                const chaveAntiga = `rpgSextaFeira_chat_${meuNome}`;
                salvo = localStorage.getItem(chaveAntiga);
                if (salvo !== null && mesaId) { localStorage.setItem(chaveChatLocal(mesaId, meuNome), salvo); localStorage.removeItem(chaveAntiga); }
            }
            const lido = salvo ? JSON.parse(salvo) : [];
            local = Array.isArray(lido) ? lido : [];
            localLido = salvo !== null && Array.isArray(lido);
        } catch (e) { local = []; }
        aguardandoLocalRef.current = local;
        setHistorico(local);
        // Recém-chegada da aba Oráculo (a Sexta mudou de aba): a cópia local é a mais nova.
        const passou = passagemRecente(chaveChatLocal(mesaId, meuNome));
        // A cópia local tem mensagens que a mesa não chegou a gravar (o app foi fechado antes): ela não pode ser trocada pela da mesa.
        const pendente = chatPendente(chaveChatLocal(mesaId, meuNome));
        if (!mesaId) return undefined;
        let cancelado = false;
        carregarChat(mesaId, meuNome).then((remoto) => {
            if (cancelado) return;
            const temRemoto = Array.isArray(remoto) && remoto.length > 0;
            const atual = historicoRef.current;
            const mexeu = atual !== local;
            // Base: a da mesa; se a local tem mensagens não gravadas, as duas juntas (local vazia e pendente = foi limpa).
            const base = !temRemoto ? local : (!pendente ? remoto : (local.length ? juntarConversas(local, remoto) : (localLido ? local : remoto)));
            let final;
            if (passou) final = atual;
            else if (!mexeu) final = base;
            else if (local.every((m, i) => atual[i] === m)) final = [...base, ...atual.slice(local.length)];
            else final = atual; // limpou (ou trocou) a conversa enquanto carregava: vale o que está na tela
            ultimoChatSalvoRef.current = temRemoto ? JSON.stringify(remoto.slice(-LIMITE_MENSAGENS_CHAT_SALVAS)) : null;
            chatConfirmadoRef.current = ultimoChatSalvoRef.current;
            chatCarregadoRef.current = `${mesaId}|${meuNome}`;
            bancoOkRef.current = true;
            setChatPronto(`${mesaId}|${meuNome}`);
            if (final !== atual) setHistorico(final);
            const jsonFinal = JSON.stringify(final.slice(-LIMITE_MENSAGENS_CHAT_SALVAS));
            if (jsonFinal === ultimoChatSalvoRef.current || (!temRemoto && !final.length)) limparChatPendente(chaveChatLocal(mesaId, meuNome));
            else if (mexeu || passou || pendente) {
                ultimoChatSalvoRef.current = jsonFinal;
                Promise.resolve(salvarChat(mesaId, meuNome, final))
                    .then(() => {
                        if (!cancelado) chatConfirmadoRef.current = jsonFinal;
                        if (aindaEhAGravada(chaveChatLocal(mesaId, meuNome), jsonFinal)) limparChatPendente(chaveChatLocal(mesaId, meuNome));
                    })
                    .catch(() => { ultimoChatSalvoRef.current = null; });
            }
        }).catch(() => {
            // Sem acesso ao banco: a conversa fica só neste navegador (os recados aparecem, mas não saem do banco).
            if (cancelado) return;
            bancoOkRef.current = false;
            setChatPronto(`${mesaId}|${meuNome}`);
        });
        return () => { cancelado = true; };
    }, [mesaId, meuNome]);
    // A marca de "não gravada" só sai se a conversa deste navegador (a desta aba E a do localStorage, que a gaveta/aba
    // seguinte também escreve) ainda é a que a mesa acabou de confirmar.
    const aindaEhAGravada = (chaveLocal, json) => {
        if (JSON.stringify((historicoRef.current || []).slice(-LIMITE_MENSAGENS_CHAT_SALVAS)) !== json) return false;
        try {
            const noNavegador = JSON.parse(localStorage.getItem(chaveLocal) || '[]');
            return JSON.stringify((Array.isArray(noNavegador) ? noNavegador : []).slice(-LIMITE_MENSAGENS_CHAT_SALVAS)) === json;
        } catch (e) { return true; }
    };
    // Gravação na mesa que ainda está esperando o debounce: roda na hora se o app for para o fundo, a página fechar ou a conversa sair de cena.
    const gravacaoPendenteRef = useRef(null);
    useEffect(() => {
        if (!meuNome) return undefined;
        const chaveLocal = chaveChatLocal(mesaId, meuNome);
        let acabouDeChegar = false;
        if (aguardandoLocalRef.current) {
            if (historico !== aguardandoLocalRef.current) return undefined;
            aguardandoLocalRef.current = null;
            acabouDeChegar = true;
        }
        try { localStorage.setItem(chaveLocal, JSON.stringify(historico)); } catch (e) { /* sem localStorage */ }
        const json = JSON.stringify(historico.slice(-LIMITE_MENSAGENS_CHAT_SALVAS));
        // Mudou e a mesa ainda não tem: marca no navegador (a cópia recém-lida do próprio navegador não conta).
        if (!acabouDeChegar && json !== ultimoChatSalvoRef.current) marcarChatPendente(chaveLocal);
        gravacaoPendenteRef.current = null;
        if (!mesaId || chatCarregadoRef.current !== `${mesaId}|${meuNome}`) return undefined;
        if (json === ultimoChatSalvoRef.current) return undefined;
        const chave = `${mesaId}|${meuNome}`;
        const gravar = () => {
            if (gravacaoPendenteRef.current !== gravar) return;
            gravacaoPendenteRef.current = null;
            ultimoChatSalvoRef.current = json;
            Promise.resolve(salvarChat(mesaId, meuNome, historico))
                .then(() => {
                    if (chatCarregadoRef.current === chave) chatConfirmadoRef.current = json;
                    // Só tira a marca se nada mudou depois desta gravação.
                    if (aindaEhAGravada(chaveLocal, json)) limparChatPendente(chaveLocal);
                })
                .catch(() => { ultimoChatSalvoRef.current = null; });
        };
        gravacaoPendenteRef.current = gravar;
        // Resposta que chegou com o app já no fundo: não espera (o aviso de "foi para o fundo" já passou).
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') { gravar(); return undefined; }
        const timer = setTimeout(gravar, 1500);
        return () => clearTimeout(timer);
    }, [historico, mesaId, meuNome]);
    // 📱 App indo para o fundo / página fechando / gaveta ou aba desmontando: grava o que estava esperando, sem esperar o debounce.
    useEffect(() => {
        const gravarJa = () => { const g = gravacaoPendenteRef.current; if (g) g(); };
        const aoMudarVisibilidade = () => { if (document.visibilityState === 'hidden') gravarJa(); };
        document.addEventListener('visibilitychange', aoMudarVisibilidade);
        window.addEventListener('pagehide', gravarJa);
        return () => {
            document.removeEventListener('visibilitychange', aoMudarVisibilidade);
            window.removeEventListener('pagehide', gravarJa);
            gravarJa();
        };
    }, []);

    // 📨 Recados que a Sexta entregou para mim (hooks/useSextaFeiraMesa.js os escuta): entram na conversa só quando ela
    // está à vista (a gaveta fica montada escondida depois da 1ª abertura; até abrir, o recado espera no botão) e saem do
    // banco só depois que a conversa com eles foi salva na mesa. O id evita repetir (core/recadosSexta.js > recadosNovos).
    const recados = useStore(s => s.sextaRecados);
    const gavetaAberta = useStore(s => s.sextaGavetaAberta);
    const conversaAVista = local !== 'gaveta' || gavetaAberta;
    useEffect(() => {
        if (!mesaId || !meuNome || chatPronto !== `${mesaId}|${meuNome}` || !recados.length || !conversaAVista) return undefined;
        const novos = recadosNovos(recados, historicoRef.current);
        if (novos.length) setHistorico(prev => [...prev, ...recadosNovos(novos, prev).map(r => mensagemDoRecado(r, dadosDaPersona(r.persona).nome))]);
        return undefined;
    }, [recados, chatPronto, mesaId, meuNome, conversaAVista]);
    // Sai do banco (e do selo do botão) o recado que já está na conversa salva da mesa. Efeito separado: fechar a gaveta
    // logo depois de o recado aparecer não cancela a limpeza. Confere algumas vezes, porque o salvamento tem atraso.
    useEffect(() => {
        if (!mesaId || !meuNome || chatPronto !== `${mesaId}|${meuNome}` || !recados.length) return undefined;
        let tentativas = 0;
        let timer = null;
        const conferir = () => {
            tentativas += 1;
            const salvo = chatConfirmadoRef.current;
            const ids = bancoOkRef.current && salvo ? recados.map(r => r.id).filter(id => salvo.includes(`"recadoId":${JSON.stringify(id)}`)) : [];
            if (ids.length) Promise.resolve(apagarRecados(mesaId, meuNome, ids)).catch(() => {});
            if (ids.length < recados.length && tentativas < MAX_CONFERENCIAS_RECADO) timer = setTimeout(conferir, ESPERA_APAGAR_RECADO_MS);
        };
        timer = setTimeout(conferir, ESPERA_APAGAR_RECADO_MS);
        return () => clearTimeout(timer);
    }, [recados, chatPronto, mesaId, meuNome, conversaAVista]);

    useEffect(() => {
        // Cópia local dos Registros: sem try, uma cota cheia (ex.: árvore com imagens) derrubava o app.
        try {
            localStorage.setItem('rpgSextaFeira_capitulos', JSON.stringify(capitulosPresente));
            localStorage.setItem('rpgSextaFeira_capituloAtivo', capituloAtivoId);
            localStorage.setItem('rpgSextaFeira_arcoAtivoPresente', arcoAtivoIdPresente);
            localStorage.setItem('rpgSextaFeira_capitulosFuturo', JSON.stringify(capitulosFuturo));
            localStorage.setItem('rpgSextaFeira_capFuturoAtivo', capFuturoAtivoId);
            localStorage.setItem('rpgSextaFeira_arcoAtivoFuturo', arcoAtivoIdFuturo);
        } catch (e) { /* sem espaço/acesso ao localStorage */ }
    }, [capitulosPresente, capituloAtivoId, arcoAtivoIdPresente, capitulosFuturo, capFuturoAtivoId, arcoAtivoIdFuturo]);

    const limparChat = useCallback(async () => {
        const ok = await dialogos.confirmar({
            titulo: '🗑️ Limpar Memória da conversa',
            mensagem: 'A Sexta-Feira vai esquecer tudo o que vocês conversaram aqui (a memória da mesa continua).',
            textoConfirmar: 'Limpar', perigo: true,
        });
        if (ok) {
            setHistorico([]);
            useStore.getState().setRascunhoSexta?.(null);
            try { localStorage.removeItem(chaveChatLocal(mesaId, meuNome)); localStorage.removeItem(`rpgSextaFeira_chat_${meuNome}`); } catch (e) { /* sem localStorage */ }
        }
    }, [meuNome, mesaId, dialogos]);

    // 📌 Memória permanente da mesa (só Mestre grava/apaga).
    const memorizarTexto = useCallback(async (texto, soMestre = false) => {
        if (!isMestre || !mesaId) return false;
        await memorizarFato(mesaId, { texto, soMestre, autor: meuNome });
        return true;
    }, [isMestre, mesaId, meuNome]);
    // 📄 Ficha de referência: cada um guarda a do próprio personagem; o Mestre guarda/apaga de qualquer um.
    const podeMexerNaReferencia = useCallback((nome) => !!mesaId && !!nome && (isMestre || sanitizarNome(nome) === sanitizarNome(meuNome || '')), [mesaId, isMestre, meuNome]);
    // Cópia da ficha baixada (uma ficha grande não é baixada a cada leitura da Sexta-Feira). Vale por
    // VALIDADE_CACHE_REFERENCIA_MS; guardar/apagar por aqui atualiza na hora.
    // Uma cópia só para a aba Oráculo e a gaveta (os dois provedores): trocar a ficha num lado vale no outro.
    const cacheReferenciaRef = useRef(cacheReferenciaModulo);
    const chaveCacheReferencia = useCallback((nome) => `${mesaId}:${sanitizarNome(nome || '')}`, [mesaId]);
    const referenciaComCache = useCallback(async (nome) => {
        const chave = chaveCacheReferencia(nome);
        const guardado = cacheReferenciaRef.current.get(chave);
        if (guardado && Date.now() - guardado.em < VALIDADE_CACHE_REFERENCIA_MS) return guardado.registro;
        const versao = versaoReferencia(chave);
        const registro = await lerFichaReferencia(mesaId, nome);
        // Guardaram/apagaram/marcaram abas enquanto baixava: a cópia certa já está no cache; sem cópia, devolve o que baixou
        // desta vez (sem guardar: pode ser velha), em vez de dizer que não há ficha.
        if (versaoReferencia(chave) !== versao) {
            const atual = cacheReferenciaRef.current.get(chave);
            return atual ? atual.registro : registro;
        }
        if (registro) cacheReferenciaRef.current.set(chave, { registro, em: Date.now() });
        return registro;
    }, [mesaId, chaveCacheReferencia]);
    const carregarReferencia = useCallback(async (nome) => {
        if (!podeMexerNaReferencia(nome)) return null;
        // A tela de Config sempre busca a versão atual (e atualiza a cópia).
        try {
            const chave = chaveCacheReferencia(nome);
            const versao = versaoReferencia(chave);
            const registro = await lerFichaReferencia(mesaId, nome);
            if (versaoReferencia(chave) === versao) {
                if (registro) cacheReferenciaRef.current.set(chave, { registro, em: Date.now() });
                else cacheReferenciaRef.current.delete(chave);
            }
            return registro;
        } catch (e) { return null; }
    }, [mesaId, podeMexerNaReferencia, chaveCacheReferencia]);
    const guardarReferencia = useCallback(async (nome, textoBruto, opcoes = {}) => {
        if (!podeMexerNaReferencia(nome)) return { ok: false, erro: 'Você só pode guardar a ficha do seu personagem.' };
        const { texto, cortado, tamanhoOriginal } = prepararFichaReferencia(textoBruto);
        if (!texto) return { ok: false, erro: 'O texto está vazio.' };
        try {
            const chave = chaveCacheReferencia(nome);
            // As abas 📂 marcadas continuam no banco (o serviço usa update): a cópia guardada também fica com elas.
            await guardarFichaReferencia(mesaId, nome, { texto, autor: meuNome });
            // Lida depois de salvar: pega as abas marcadas enquanto salvava.
            const anterior = cacheReferenciaRef.current.get(chave);
            subirVersaoReferencia(chave);
            // Sem cópia antes, não sabemos as abas guardadas no banco: a próxima leitura busca tudo de novo.
            if (anterior && anterior.registro) {
                const abas = anterior.registro.abas;
                cacheReferenciaRef.current.set(chave, { registro: { texto, autor: meuNome, em: Date.now(), ...(abas ? { abas } : {}) }, em: Date.now() });
            } else cacheReferenciaRef.current.delete(chave);
            // 📂 Abas achadas no PDF do Docs (core/pdfAbas.js): marcadas sozinhas, no lugar das marcadas antes.
            const abasDoArquivo = normalizarAbas(opcoes && opcoes.abas);
            let abasMarcadas = 0;
            let abasFalharam = false;
            if (abasDoArquivo.length) {
                try {
                    await marcarAbasFichaReferencia(mesaId, nome, abasDoArquivo);
                    subirVersaoReferencia(chave);
                    const atual = cacheReferenciaRef.current.get(chave);
                    if (atual && atual.registro) cacheReferenciaRef.current.set(chave, { registro: { ...atual.registro, abas: abasDoArquivo }, em: atual.em });
                    abasMarcadas = abasDoArquivo.length;
                } catch (e) { abasFalharam = true; /* a ficha foi guardada; as abas dá para marcar à mão */ }
            }
            return { ok: true, cortado, tamanho: texto.length, tamanhoOriginal, abasMarcadas, abasFalharam };
        } catch (e) {
            return { ok: false, erro: 'Não consegui guardar (sem conexão ou sem permissão).' };
        }
    }, [mesaId, meuNome, podeMexerNaReferencia, chaveCacheReferencia]);
    // 📂 Marcar quais seções são abas do Google Docs (cada aba vira uma parte separada para a Sexta).
    const marcarAbasReferencia = useCallback(async (nome, abas) => {
        if (!podeMexerNaReferencia(nome)) return false;
        const lista = normalizarAbas(abas);
        try {
            await marcarAbasFichaReferencia(mesaId, nome, lista);
            const chave = chaveCacheReferencia(nome);
            const atual = cacheReferenciaRef.current.get(chave);
            // Um download em andamento (com as abas antigas) não entra na cópia guardada.
            subirVersaoReferencia(chave);
            if (atual && atual.registro) cacheReferenciaRef.current.set(chave, { registro: { ...atual.registro, abas: lista }, em: atual.em });
            return true;
        } catch (e) { return false; }
    }, [mesaId, podeMexerNaReferencia, chaveCacheReferencia]);
    // 📝 Mecânicas pedidas (⚙️ Config): todos veem; o Mestre ou quem pediu apaga.
    const carregarMecanicas = useCallback(async () => {
        if (!mesaId) return [];
        try { return listaDePedidos(await carregarMecanicasPedidas(mesaId)); } catch (e) { return []; }
    }, [mesaId]);
    const apagarMecanica = useCallback(async (pedido) => {
        if (!mesaId || !pedido || !pedido.id) return false;
        if (!isMestre && sanitizarNome(pedido.autor || '') !== sanitizarNome(meuNome || '')) return false;
        try { await apagarMecanicaPedida(mesaId, pedido.id); return true; } catch (e) { return false; }
    }, [mesaId, isMestre, meuNome]);
    const removerReferencia = useCallback(async (nome) => {
        if (!podeMexerNaReferencia(nome)) return false;
        try {
            await apagarFichaReferencia(mesaId, nome);
            subirVersaoReferencia(chaveCacheReferencia(nome));
            cacheReferenciaRef.current.delete(chaveCacheReferencia(nome));
            return true;
        } catch (e) { return false; }
    }, [mesaId, podeMexerNaReferencia, chaveCacheReferencia]);
    const esquecerFato = useCallback(async (id) => {
        if (!isMestre || !mesaId) return false;
        await apagarFato(mesaId, id);
        return true;
    }, [isMestre, mesaId]);

    const poolPersonagens = useMemo(() => {
        const avataresDoServidor = [];
        const nomesJaAdicionados = new Set();
        const extrairUrl = (img) => {
            if (!img) return '';
            if (typeof img === 'string') return img.trim();
            if (typeof img === 'object') {
                const url = img.base || img.downloadURL || img.downloadUrl || img.url || img.link || img.src || img.imagem || img.img || img.foto || img.icon || img.uri || img.capa || Object.values(img).find(v => typeof v === 'string' && (v.startsWith('http') || v.startsWith('data:'))) || '';
                return typeof url === 'string' ? url.trim() : '';
            }
            return '';
        };

        const varrerGaveta = (gaveta, nomeDono) => {
            if (!gaveta) return;
            const itens = Array.isArray(gaveta) ? gaveta : Object.values(gaveta);
            itens.forEach(item => {
                if (!item || typeof item !== 'object') return;
                const nomeObj = item.nome || item.titulo || item.name;
                const imgObj = item.imagemUrl || item.imagem || item.icone || item.avatar || item.url || item.img || item.foto || item.icon || item.token || item.capa;
                if (nomeObj && typeof nomeObj === 'string' && imgObj) {
                    const url = extrairUrl(imgObj);
                    if (url) {
                        const jaTemNome = nomeDono && nomeObj.toLowerCase().includes(nomeDono.toLowerCase().split(' ')[0]);
                        const nomeCombo = (nomeDono && !jaTemNome) ? `${nomeDono} (${nomeObj})` : nomeObj;
                        if (!nomesJaAdicionados.has(nomeCombo)) {
                            avataresDoServidor.push({ nome: nomeCombo, avatar: url });
                            nomesJaAdicionados.add(nomeCombo);
                        }
                    }
                }
                Object.values(item).forEach(sub => {
                    if (sub && typeof sub === 'object') {
                        if (sub.$$typeof) return;
                        varrerGaveta(Array.isArray(sub) ? sub : [sub], nomeDono);
                    }
                });
            });
        };

        if (minhaFicha) {
            const urlBase = extrairUrl(minhaFicha.avatar || minhaFicha.bio?.avatar || minhaFicha.token || minhaFicha.imagem || minhaFicha.img);
            if (urlBase && !nomesJaAdicionados.has(meuNome)) { avataresDoServidor.push({ nome: meuNome, avatar: urlBase }); nomesJaAdicionados.add(meuNome); }
            varrerGaveta(minhaFicha, meuNome);
        }

        Object.entries(personagens).forEach(([nomeFicha, ficha]) => {
            const urlBase = extrairUrl(ficha.avatar || ficha.bio?.avatar || ficha.token || ficha.imagem || ficha.img);
            if (urlBase && !nomesJaAdicionados.has(nomeFicha)) { avataresDoServidor.push({ nome: nomeFicha, avatar: urlBase }); nomesJaAdicionados.add(nomeFicha); }
            varrerGaveta(ficha, nomeFicha);
        });

        varrerGaveta(poderesGlobais, meuNome); varrerGaveta(habilidadesGlobais, meuNome); varrerGaveta(formasGlobais, meuNome); varrerGaveta(inventarioGlobal, meuNome);
        return avataresDoServidor.filter(srvPers => srvPers.avatar !== '').filter(srvPers => !tierListAtiva.some(tPers => tPers.nome === srvPers.nome));
    }, [minhaFicha, meuNome, personagens, poderesGlobais, habilidadesGlobais, formasGlobais, inventarioGlobal, tierListAtiva]);

    const moverPersonagem = useCallback((personagem, novoRank) => {
        if (!podeEditarRegistros) return;
        const isPresente = loreFoco === 'presente';
        const setCapitulos = isPresente ? setCapitulosPresente : setCapitulosFuturo;
        const ativoId = isPresente ? capituloAtivoId : capFuturoAtivoId;
        setCapitulos(prev => prev.map(cap => {
            if (cap.id !== ativoId) return cap;
            let novaTierList = cap.tierList.filter(p => p.nome !== personagem.nome);
            if (novoRank !== 'pool') novaTierList.push({ ...personagem, rank: novoRank });
            return { ...cap, tierList: novaTierList };
        }));
    }, [loreFoco, capituloAtivoId, capFuturoAtivoId, podeEditarRegistros]);

    const handleDragStart = useCallback((e, personagem) => { e.dataTransfer.setData('personagem', JSON.stringify(personagem)); e.dataTransfer.effectAllowed = 'move'; }, []);
    const handleDragOver = useCallback((e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }, []);
    const handleDrop = useCallback((e, novoRank) => { e.preventDefault(); const data = e.dataTransfer.getData('personagem'); if (data) moverPersonagem(JSON.parse(data), novoRank); }, [moverPersonagem]);

    const adicionarCustomizado = useCallback(() => {
        if (!novoPersonagem.trim()) return;
        moverPersonagem({ nome: novoPersonagem.trim(), avatar: novoAvatar.trim() }, 'C');
        setNovoPersonagem(''); setNovoAvatar('');
    }, [novoPersonagem, novoAvatar, moverPersonagem]);

    // 🕘 VERSÕES E LIXEIRA (só com Registros da mesa e só Mestre/Co-Mestre, que são quem edita):
    // antes de mudanças grandes o texto anterior do arco vira uma versão restaurável, e capítulos/
    // arcos apagados vão pra Lixeira (services/sextaFeiraDados.js).
    const historicoDisponivel = registrosCompartilhados && isMestre && !!mesaId;
    // Quando cada arco ganhou a última versão (memória + localStorage, pra recarregar a página não
    // gerar uma versão nova a cada vez). Durante uma edição longa, uma versão a cada intervalo.
    const versaoEmRef = useRef({});
    const ultimaVersaoEm = useCallback((chave) => {
        if (versaoEmRef.current[chave] !== undefined) return versaoEmRef.current[chave];
        try { return Number(localStorage.getItem(`rpgSextaFeira_versaoEm_${mesaId}_${chave}`)) || 0; } catch (e) { return 0; }
    }, [mesaId]);
    const marcarVersaoEm = useCallback((chave, ms) => {
        versaoEmRef.current[chave] = ms;
        try { localStorage.setItem(`rpgSextaFeira_versaoEm_${mesaId}_${chave}`, String(ms)); } catch (e) { /* sem localStorage */ }
    }, [mesaId]);
    const guardarVersao = useCallback((foco, capId, arcId, texto, titulo, motivo) => {
        if (!historicoDisponivel || typeof texto !== 'string' || !texto.trim()) return;
        const chave = chaveVersaoArco(foco, capId, arcId);
        const anterior = ultimaVersaoEm(chave);
        marcarVersaoEm(chave, Date.now());
        Promise.resolve(salvarVersaoArco(mesaId, chave, { texto, titulo, autor: meuNome, motivo }))
            .catch((err) => {
                // Falhou: a próxima edição tenta de novo.
                marcarVersaoEm(chave, anterior);
                console.error('[Sexta-Feira] Falha ao guardar versão do arco:', err);
            });
    }, [historicoDisponivel, mesaId, meuNome, ultimaVersaoEm, marcarVersaoEm]);
    // Espera a cópia chegar na Lixeira antes de apagar. Se falhar, pergunta se apaga mesmo assim
    // (sem cópia). Retorna true quando pode seguir com a exclusão.
    const mandarParaLixeira = useCallback(async (item) => {
        if (!historicoDisponivel) return true;
        try {
            await guardarNaLixeira(mesaId, { ...item, autor: meuNome });
            return true;
        } catch (err) {
            console.error('[Sexta-Feira] Falha ao mandar para a Lixeira:', err);
            return dialogos.confirmar({
                titulo: '⚠️ Lixeira indisponível',
                mensagem: 'Não consegui guardar uma cópia na Lixeira. Apagar mesmo assim, SEM poder restaurar depois?',
                textoConfirmar: 'Apagar sem cópia', perigo: true,
            });
        }
    }, [historicoDisponivel, mesaId, meuNome, dialogos]);

    const adicionarCapitulo = useCallback(async () => {
        if (!podeEditarRegistros) return;
        const valores = await dialogos.pedirTextos({
            titulo: `📖 Novo Capítulo (${loreFoco === 'presente' ? 'Presente' : 'Futuro'})`,
            campos: [{ rotulo: 'Nome do Capítulo' }, { rotulo: 'Nome do primeiro Arco', valorInicial: 'Arco 1' }],
        });
        if (!valores) return;
        const [tituloCap, tituloArco] = valores.map(v => String(v || '').trim());
        if (!tituloCap || !tituloArco) return;

        const novoCapId = Date.now();
        const novoArcoId = Date.now() + 1;
        const novoCap = { id: novoCapId, titulo: tituloCap, tierList: [], arcos: [{ id: novoArcoId, titulo: tituloArco, texto: '' }] };

        if (loreFoco === 'presente') { setCapitulosPresente(prev => [...prev, novoCap]); setCapituloAtivoId(novoCapId); setArcoAtivoIdPresente(novoArcoId); }
        else { setCapitulosFuturo(prev => [...prev, novoCap]); setCapFuturoAtivoId(novoCapId); setArcoAtivoIdFuturo(novoArcoId); }
    }, [loreFoco, podeEditarRegistros, dialogos]);

    const editarTituloCapitulo = useCallback(async () => {
        if (!podeEditarRegistros) return;
        const novoTitulo = await dialogos.pedirTexto({ titulo: '✏️ Renomear Capítulo', rotulo: 'Nome do Capítulo', valorInicial: capituloAtivoObj?.titulo });
        if (!novoTitulo || novoTitulo.trim() === '') return;
        const idAtivo = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;
        if (loreFoco === 'presente') setCapitulosPresente(prev => prev.map(cap => cap.id === idAtivo ? { ...cap, titulo: novoTitulo } : cap));
        else setCapitulosFuturo(prev => prev.map(cap => cap.id === idAtivo ? { ...cap, titulo: novoTitulo } : cap));
    }, [loreFoco, capituloAtivoObj, capituloAtivoId, capFuturoAtivoId, podeEditarRegistros, dialogos]);

    const apagarCapitulo = useCallback(async () => {
        if (!podeEditarRegistros) return;
        const lista = loreFoco === 'presente' ? capitulosPresente : capitulosFuturo;
        if (lista.length <= 1) { dialogos.avisar('Não dá para apagar o único Capítulo existente.', 'erro'); return; }
        const idAtivo = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;
        const capitulo = lista.find(cap => cap.id === idAtivo);
        const ok = await dialogos.confirmar({
            titulo: '🗑️ Apagar Capítulo',
            mensagem: `Apagar o Capítulo "${capitulo?.titulo || ''}" INTEIRO, com todos os seus Arcos?${historicoDisponivel ? ' Ele fica na ♻️ Lixeira e pode ser restaurado.' : ''}`,
            textoConfirmar: 'Apagar', perigo: true,
        });
        if (!ok) return;
        if (capitulo && !(await mandarParaLixeira({ tipo: 'capitulo', foco: loreFoco, capituloId: capitulo.id, dados: capitulo }))) return;
        // Lê a lista de novo: enquanto o modal/Lixeira esperavam, os Registros podem ter mudado.
        const loja = useStore.getState();
        if (loreFoco === 'presente') {
            const nova = loja.loreCapitulosPresente.filter(cap => cap.id !== idAtivo);
            if (nova.length === 0) return;
            setCapitulosPresente(nova); setCapituloAtivoId(nova[0].id); setArcoAtivoIdPresente(nova[0].arcos[0].id);
        } else {
            const nova = loja.loreCapitulosFuturo.filter(cap => cap.id !== idAtivo);
            if (nova.length === 0) return;
            setCapitulosFuturo(nova); setCapFuturoAtivoId(nova[0].id); setArcoAtivoIdFuturo(nova[0].arcos[0].id);
        }
    }, [loreFoco, capitulosPresente, capitulosFuturo, capituloAtivoId, capFuturoAtivoId, podeEditarRegistros, dialogos, historicoDisponivel, mandarParaLixeira]);

    const adicionarArco = useCallback(async () => {
        if (!podeEditarRegistros) return;
        const titulo = await dialogos.pedirTexto({ titulo: '📂 Novo Arco', rotulo: 'Nome do Arco' });
        if (!titulo || titulo.trim() === '') return;
        const novoId = Date.now();
        const idAtivo = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;

        const setCaps = loreFoco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        setCaps(prev => prev.map(c => {
            if (c.id === idAtivo) return { ...c, arcos: [...c.arcos, { id: novoId, titulo, texto: '' }] };
            return c;
        }));
        if (loreFoco === 'presente') setArcoAtivoIdPresente(novoId); else setArcoAtivoIdFuturo(novoId);
    }, [loreFoco, capituloAtivoId, capFuturoAtivoId, podeEditarRegistros, dialogos]);

    const editarTituloArco = useCallback(async () => {
        if (!podeEditarRegistros) return;
        const novoTitulo = await dialogos.pedirTexto({ titulo: '✏️ Renomear Arco', rotulo: 'Nome do Arco', valorInicial: arcoAtivoObj?.titulo });
        if (!novoTitulo || novoTitulo.trim() === '') return;
        const capId = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;
        const arcId = loreFoco === 'presente' ? arcoAtivoIdPresente : arcoAtivoIdFuturo;
        const setCaps = loreFoco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;

        setCaps(prev => prev.map(c => {
            if (c.id === capId) return { ...c, arcos: c.arcos.map(a => a.id === arcId ? { ...a, titulo: novoTitulo } : a) };
            return c;
        }));
    }, [loreFoco, arcoAtivoObj, capituloAtivoId, capFuturoAtivoId, arcoAtivoIdPresente, arcoAtivoIdFuturo, podeEditarRegistros, dialogos]);

    const apagarArco = useCallback(async () => {
        if (!podeEditarRegistros) return;
        if (capituloAtivoObj?.arcos.length <= 1) { dialogos.avisar('Um Capítulo precisa ter pelo menos um Arco.', 'erro'); return; }
        const ok = await dialogos.confirmar({
            titulo: '🗑️ Apagar Arco',
            mensagem: `Apagar o Arco "${arcoAtivoObj?.titulo || ''}"?${historicoDisponivel ? ' Ele fica na ♻️ Lixeira e pode ser restaurado.' : ''}`,
            textoConfirmar: 'Apagar', perigo: true,
        });
        if (!ok) return;
        const capId = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;
        const arcId = loreFoco === 'presente' ? arcoAtivoIdPresente : arcoAtivoIdFuturo;
        const setCaps = loreFoco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        const arco = capituloAtivoObj?.arcos.find(a => a.id === arcId);
        if (arco && !(await mandarParaLixeira({ tipo: 'arco', foco: loreFoco, capituloId: capId, dados: arco }))) return;

        // Relê a lista (os Registros podem ter mudado durante as esperas) e nunca deixa o capítulo sem arco.
        const listaAgora = loreFoco === 'presente' ? useStore.getState().loreCapitulosPresente : useStore.getState().loreCapitulosFuturo;
        const novosArcos = (listaAgora.find(c => c.id === capId)?.arcos || []).filter(a => a.id !== arcId);
        if (novosArcos.length === 0) return;
        setCaps(prev => prev.map(c => (c.id === capId ? { ...c, arcos: c.arcos.filter(a => a.id !== arcId) } : c)));
        if (loreFoco === 'presente') setArcoAtivoIdPresente(novosArcos[0].id); else setArcoAtivoIdFuturo(novosArcos[0].id);
    }, [loreFoco, capituloAtivoObj, arcoAtivoObj, capituloAtivoId, capFuturoAtivoId, arcoAtivoIdPresente, arcoAtivoIdFuturo, podeEditarRegistros, dialogos, historicoDisponivel, mandarParaLixeira]);

    const atualizarTexto = useCallback((novoTexto) => {
        if (!podeEditarRegistros) return;
        const capId = loreFoco === 'presente' ? capituloAtivoId : capFuturoAtivoId;
        const arcId = loreFoco === 'presente' ? arcoAtivoIdPresente : arcoAtivoIdFuturo;
        const setCaps = loreFoco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        // Guarda o texto de antes como versão, no máximo uma vez a cada INTERVALO_VERSAO_EDICAO_MS por arco.
        if (historicoDisponivel && arcoAtivoObj?.texto !== novoTexto
            && Date.now() - ultimaVersaoEm(chaveVersaoArco(loreFoco, capId, arcId)) > INTERVALO_VERSAO_EDICAO_MS) {
            guardarVersao(loreFoco, capId, arcId, arcoAtivoObj?.texto || '', arcoAtivoObj?.titulo, 'antes de uma edição');
        }
        setCaps(prev => prev.map(c => {
            if (c.id === capId) return { ...c, arcos: c.arcos.map(a => a.id === arcId ? { ...a, texto: novoTexto } : a) };
            return c;
        }));
    }, [loreFoco, capituloAtivoId, capFuturoAtivoId, arcoAtivoIdPresente, arcoAtivoIdFuturo, podeEditarRegistros, arcoAtivoObj, guardarVersao, historicoDisponivel, ultimaVersaoEm]);

    const salvarNoRegistro = useCallback(async (texto, tituloRegistro, destinoVal, foco = 'presente') => {
        if (!podeEditarRegistros) return false;
        const timestamp = new Date().toLocaleTimeString('pt-BR');
        const separador = `\n\n================================\n[${tituloRegistro} - ${timestamp}]\n================================\n\n`;

        const setCaps = foco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        const setCapAtivo = foco === 'presente' ? setCapituloAtivoId : setCapFuturoAtivoId;
        const setArcAtivo = foco === 'presente' ? setArcoAtivoIdPresente : setArcoAtivoIdFuturo;

        if (destinoVal === 'novo_capitulo') {
            const valores = await dialogos.pedirTextos({
                titulo: '📖 Novo Capítulo para este texto',
                campos: [{ rotulo: 'Nome do Capítulo' }, { rotulo: 'Nome do primeiro Arco', valorInicial: 'Arco 1' }],
            });
            if (!valores) return false;
            const [nomeCap, nomeArco] = valores.map(v => String(v || '').trim());
            if (!nomeCap || !nomeArco) return false;
            const newCapId = Date.now();
            const newArcId = Date.now() + 1;
            setCaps(prev => [...prev, { id: newCapId, titulo: nomeCap, tierList: [], arcos: [{ id: newArcId, titulo: nomeArco, texto: texto }] }]);
            setCapAtivo(newCapId); setArcAtivo(newArcId); setLoreFoco(foco);
        } else if (destinoVal.startsWith('novo_arco_')) {
            const capId = Number(destinoVal.replace('novo_arco_', ''));
            const nomeArco = await dialogos.pedirTexto({ titulo: '📂 Novo Arco para este texto', rotulo: 'Nome do Arco' });
            if (!nomeArco || !nomeArco.trim()) return false;
            const newArcId = Date.now();
            setCaps(prev => prev.map(c => {
                if (c.id === capId) return { ...c, arcos: [...c.arcos, { id: newArcId, titulo: nomeArco, texto: texto }] };
                return c;
            }));
            setCapAtivo(capId); setArcAtivo(newArcId); setLoreFoco(foco);
        } else {
            const [capIdStr, arcIdStr] = destinoVal.split('_');
            const capId = Number(capIdStr); const arcId = Number(arcIdStr);
            const listaAtual = foco === 'presente' ? capitulosPresente : capitulosFuturo;
            const arcoAntes = listaAtual.find(c => c.id === capId)?.arcos.find(a => a.id === arcId);
            if (arcoAntes) guardarVersao(foco, capId, arcId, arcoAntes.texto, arcoAntes.titulo, `antes de acrescentar: ${tituloRegistro}`);
            setCaps(prev => prev.map(c => {
                if (c.id === capId) {
                    return { ...c, arcos: c.arcos.map(a => {
                        if (a.id === arcId) {
                            const newTexto = a.texto.trim() ? a.texto + separador + texto : texto;
                            return { ...a, texto: newTexto };
                        }
                        return a;
                    })};
                }
                return c;
            }));
            setCapAtivo(capId); setArcAtivo(arcId); setLoreFoco(foco);
        }
        return true;
    }, [podeEditarRegistros, setCapitulosPresente, setCapituloAtivoId, setArcoAtivoIdPresente, setCapitulosFuturo, setCapFuturoAtivoId, setArcoAtivoIdFuturo, setLoreFoco, dialogos, capitulosPresente, capitulosFuturo, guardarVersao]);

    // 🕘 Versões do arco aberto (mais nova primeiro) e restauração (o texto atual vira versão antes).
    // Depende só dos ids: sincronizar o texto do arco não recarrega a lista aberta na janela.
    const capituloAtivoIdAtual = capituloAtivoObj?.id;
    const arcoAtivoIdAtual = arcoAtivoObj?.id;
    const listarVersoesDoArcoAtivo = useCallback(async () => {
        if (!historicoDisponivel || capituloAtivoIdAtual === undefined || arcoAtivoIdAtual === undefined) return [];
        return listarVersoesArco(mesaId, chaveVersaoArco(loreFoco, capituloAtivoIdAtual, arcoAtivoIdAtual));
    }, [historicoDisponivel, mesaId, loreFoco, capituloAtivoIdAtual, arcoAtivoIdAtual]);

    const restaurarVersao = useCallback((versao) => {
        if (!podeEditarRegistros || !capituloAtivoObj || !arcoAtivoObj || typeof versao?.texto !== 'string') return false;
        const capId = capituloAtivoObj.id; const arcId = arcoAtivoObj.id;
        guardarVersao(loreFoco, capId, arcId, arcoAtivoObj.texto, arcoAtivoObj.titulo, 'antes de restaurar uma versão');
        const setCaps = loreFoco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        setCaps(prev => prev.map(c => (c.id === capId ? { ...c, arcos: c.arcos.map(a => (a.id === arcId ? { ...a, texto: versao.texto } : a)) } : c)));
        return true;
    }, [podeEditarRegistros, capituloAtivoObj, arcoAtivoObj, loreFoco, guardarVersao, setCapitulosPresente, setCapitulosFuturo]);

    // ♻️ Lixeira: capítulo volta pro fim da lista certa; arco volta pro capítulo de origem (ou pro
    // capítulo aberto, se o de origem não existir mais). Ids repetidos ganham um id novo.
    const carregarLixeira = useCallback(async () => (historicoDisponivel ? listarLixeira(mesaId) : []), [historicoDisponivel, mesaId]);

    const restaurarDaLixeira = useCallback(async (item) => {
        if (!historicoDisponivel || !item?.dados) return false;
        const foco = item.foco === 'futuro' ? 'futuro' : 'presente';
        const setCaps = foco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
        const lista = foco === 'presente' ? capitulosPresente : capitulosFuturo;
        // Valida tudo ANTES de mexer na Lixeira; tira da Lixeira primeiro (se isso falhar, nada muda)
        // e só então devolve aos Registros — assim nunca some sem voltar, nem volta duas vezes.
        if (item.tipo === 'capitulo') {
            const [cap] = normalizarCapitulos([item.dados]);
            if (!cap) return false;
            await removerDaLixeira(mesaId, item.id);
            setCaps(prev => [...prev, prev.some(c => c.id === cap.id) ? { ...cap, id: Date.now() } : cap]);
        } else {
            const arco = { id: item.dados.id ?? Date.now(), titulo: item.dados.titulo || 'Arco restaurado', texto: typeof item.dados.texto === 'string' ? item.dados.texto : '' };
            const destinoId = lista.some(c => c.id === item.capituloId) ? item.capituloId : (capituloAtivoObj?.id ?? lista[0]?.id);
            if (destinoId === undefined || destinoId === null || !lista.some(c => c.id === destinoId)) return false;
            await removerDaLixeira(mesaId, item.id);
            setCaps(prev => {
                // Se o capítulo de destino sumiu nesse meio tempo, vai pro primeiro que existir.
                const alvo = prev.some(c => c.id === destinoId) ? destinoId : prev[0]?.id;
                return prev.map(c => {
                    if (c.id !== alvo) return c;
                    const arcoFinal = c.arcos.some(a => a.id === arco.id) ? { ...arco, id: Date.now() } : arco;
                    return { ...c, arcos: [...c.arcos, arcoFinal] };
                });
            });
        }
        return true;
    }, [historicoDisponivel, mesaId, capitulosPresente, capitulosFuturo, capituloAtivoObj, setCapitulosPresente, setCapitulosFuturo]);

    useEffect(() => { if (subAba === 'chat' && chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight; }, [historico, subAba, respostaParcial, propostasParciais, carregando]);

    // O texto de cada página do PDF, separado (o 📂 das abas do Docs precisa saber onde cada página começa).
    const extrairPaginasPDF = useCallback(async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        const pdfjsLib = await carregarPdfjs();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const paginas = [];
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            // Mantém as quebras de linha do PDF (hasEOL): os títulos das seções continuam em linhas próprias (📑 seletor de blocos).
            const pagina = content.items.map(item => `${item.str}${item.hasEOL ? '\n' : ' '}`).join('');
            paginas.push(pagina.replace(/[ \t]+\n/g, '\n').replace(/[ \t\n]+$/, ''));
        }
        return paginas;
    }, []);
    const extrairTextoPDF = useCallback(async (file) => (await extrairPaginasPDF(file)).map(p => `${p}\n`).join(''), [extrairPaginasPDF]);
    // PDF do Google Docs com "Todas as abas" (core/pdfAbas.js): sem o nome repetido no topo das páginas, e as abas achadas.
    // Sem abas achadas (um PDF comum), o texto continua exatamente como antes.
    const lerPdfComAbas = useCallback(async (file) => {
        const paginas = await extrairPaginasPDF(file);
        const organizado = organizarPaginasPdf(paginas);
        return organizado.abas.length ? organizado : { texto: paginas.map(p => `${p}\n`).join(''), abas: [] };
    }, [extrairPaginasPDF]);
    // 📄 Word (.docx, core/docxTexto.js): as páginas e os títulos vêm do próprio arquivo, sem o ruído do PDF. Abas pelas
    // páginas (como no PDF) ou, sem isso, pelos parágrafos no estilo "Título" (pelo menos 2).
    const lerDocxComAbas = useCallback(async (file) => {
        const { paginas, titulos } = await lerDocx(await file.arrayBuffer());
        // Nomes no estilo "Título" (pelo menos 2) valem primeiro: são marcados de propósito no Word; senão, as páginas
        // de título (uma capa e um divisor soltos não ganham dos títulos).
        const abasDeTitulo = normalizarAbas(titulos);
        if (abasDeTitulo.length >= 2) return { texto: paginas.join('\n\n'), abas: abasDeTitulo };
        const organizado = organizarPaginasPdf(paginas, { soTitulos: true });
        if (organizado.abas.length) return organizado;
        return { texto: paginas.join('\n\n'), abas: [] };
    }, []);

    const handleArquivoSelecionado = useCallback(async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
            let texto = '';
            let abas = [];
            if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) ({ texto, abas } = await lerPdfComAbas(file));
            else if (file.name.toLowerCase().endsWith('.docx')) ({ texto, abas } = await lerDocxComAbas(file));
            else if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) texto = await file.text();
            else { dialogos.avisar('Formato não suportado. Use PDF, DOCX, TXT ou MD.', 'erro'); return; }
            
            setAnexoCompleto({ nome: file.name, texto, ...(abas.length ? { abas } : {}) });
            setArquivoTexto(cortarAnexo(texto)); setNomeArquivo(file.name);
        } catch (err) { dialogos.avisar('Erro ao ler o arquivo.', 'erro'); } 
        finally { e.target.value = ''; }
    }, [lerPdfComAbas, lerDocxComAbas, dialogos]);

    // 📑 Só as partes marcadas do anexo vão para a Sexta-Feira (ainda cortadas em MAX_CHARS_ANEXO).
    const escolherPartesDoAnexo = useCallback((textoEscolhido, escolha) => {
        setArquivoTexto(cortarAnexo(textoEscolhido));
        setAnexoCompleto(a => (a ? { ...a, escolha: escolha || null } : a));
    }, []);

    const montarContextoFicha = useCallback(() => {
        if (!minhaFicha) return { nome: meuNome };
        const bio = minhaFicha.bio || {};
        
        const formatarItem = (i) => {
            const raridade = i.raridade || 'Comum';
            const tipo = i.armaTipo || i.tipo || 'Item';
            const dano = (i.dadosQtd && i.dadosQtd > 0) ? `${i.dadosQtd}d${i.dadosFaces||20}` : 'SemDados';
            return `${i.nome}[${raridade}/${tipo}/Dano:${dano}]`;
        };

        const inventarioDeArmas = (minhaFicha.inventario || []).filter(i => i.tipo === 'arma');
        const armasEquipadas = inventarioDeArmas.filter(i => i.equipado).map(formatarItem);
        const armasGuardadas = inventarioDeArmas.filter(i => !i.equipado).map(formatarItem);

        const magiasPreparadas = (minhaFicha.ataquesElementais || []).filter(m => m.equipado).map(m => `${m.nome}[${m.elemento||'Neutro'}]`);
        const poderesAtivos = (minhaFicha.poderes || []).filter(p => p.ativa).map(p => `${p.nome}[${p.vertente||'Padrão'}]`);

        return {
            // 🙈 Raça oculta para o dono (secreta) não vai à IA; o Mestre vê a real (core/racasVisibilidade.js).
            dadosPersonagem: { nome: meuNome, raca: racaParaIA(useStore.getState().cenario, minhaFicha, isMestre), classe: bio.classe || 'N/A' },
            statusVitais: { hp: (minhaFicha.vida?.atual||0) / FATOR_EXIBICAO_VITAIS, mana: (minhaFicha.mana?.atual||0) / FATOR_EXIBICAO_VITAIS, aura: (minhaFicha.aura?.atual||0) / FATOR_EXIBICAO_VITAIS },
            combate: {
                armasEquipadas: armasEquipadas.length > 0 ? armasEquipadas : ['Desarmado'],
                armasGuardadas: armasGuardadas.length > 0 ? armasGuardadas : ['Vazio'],
                magiasPreparadas: magiasPreparadas.length > 0 ? magiasPreparadas : ['Nenhuma'],
                poderesAtivos: poderesAtivos.length > 0 ? poderesAtivos : ['Nenhum']
            }
        };
    }, [minhaFicha, meuNome, isMestre]);

    // 🎚️ PREFERÊNCIAS DO CHAT (de cada pessoa, neste navegador): quais fontes a Sexta-Feira usa e
    // se lê as respostas em voz alta.
    const [preferencias, setPreferencias] = useState(lerPreferenciasChat);
    const alternarPreferencia = useCallback((chave) => {
        setPreferencias((atual) => {
            const nova = { ...atual, [chave]: !atual[chave] };
            salvarPreferenciasChat(nova);
            if (chave === 'voz' && !nova.voz) pararVoz();
            return nova;
        });
    }, []);
    // 🧠 Nível de raciocínio (core/raciocinioSexta.js): uma escolha, não liga/desliga.
    const definirRaciocinio = useCallback((nivel) => {
        if (!NIVEIS_RACIOCINIO.includes(nivel)) return;
        setPreferencias((atual) => {
            const nova = { ...atual, raciocinio: nivel };
            salvarPreferenciasChat(nova);
            return nova;
        });
    }, []);

    const refazerPedidoRef = useRef(() => undefined); // enviarMensagem vem antes de refazerPedido
    const ordensFeitasRef = useRef(new Set()); // ordens já executadas (pela hora da prévia)
    const ultimoPedidoRef = useRef(null);
    // ⚡ Cartões da última resposta que o Protocolo total vai aplicar sozinho.
    const autoAplicarRef = useRef(new Set());

    // 🖥️ A SEXTA-FEIRA MEXE NA TELA (core/telaSexta.js): abre a aba/página e, se for o caso, destaca um item.
    // Na gaveta lateral acontece na hora (a conversa fica por cima da aba nova). Na aba Oráculo, sair da aba no meio da
    // resposta a cortaria: a mudança espera a resposta terminar; aí a conversa é gravada, passa para a gaveta e a tela muda.
    const [navegacaoPendente, setNavegacaoPendente] = useState(null);
    const navegarAgora = useCallback((destino) => {
        const loja = useStore.getState();
        if (destino.destaque) {
            const marca = { ...destino.destaque, em: Date.now() };
            loja.setDestaqueSexta?.(marca);
            setTimeout(() => {
                const atual = useStore.getState();
                const d = atual.destaqueSexta;
                if (d && String(d.id) === String(marca.id) && d.em === marca.em) atual.setDestaqueSexta?.(null);
            }, DURACAO_DESTAQUE);
        }
        if (destino.paginaFicha) loja.abrirFichaNaPagina?.(destino.paginaFicha, destino.capituloFicha || null);
        else {
            loja.setAbaAtiva?.(destino.aba);
            if (destino.paginaGrimorio) loja.pedirPaginaGrimorio?.(destino.paginaGrimorio);
            if (destino.secaoCompendio) loja.pedirSecaoCompendio?.(destino.secaoCompendio);
        }
    }, []);
    const navegarPelaSexta = useCallback((destino) => {
        if (!destino || !destino.aba) return false;
        if (local === 'gaveta') { navegarAgora(destino); return 'agora'; }
        setNavegacaoPendente(destino);
        return 'depois';
    }, [local, navegarAgora]);
    useEffect(() => {
        if (!navegacaoPendente || carregando) return;
        const destino = navegacaoPendente;
        setNavegacaoPendente(null);
        // A conversa desta aba vai para a gaveta: grava a cópia local AGORA (a desta aba some com ela) e marca a passagem.
        if (meuNome && !aguardandoLocalRef.current) {
            const chave = chaveChatLocal(mesaId, meuNome);
            try { localStorage.setItem(chave, JSON.stringify(historico)); } catch (e) { /* sem localStorage */ }
            marcarPassagem(chave);
        }
        const loja = useStore.getState();
        // O rascunho que pediu esta mudança "aparece" agora (a categoria/capítulo dele abre logo que a tela muda).
        const r = loja.rascunhoSexta;
        if (destino.rascunho && r && r.id === destino.rascunho) loja.setRascunhoSexta?.({ ...r, em: Date.now() });
        loja.setSextaGavetaAberta?.(true);
        navegarAgora(destino);
    }, [navegacaoPendente, carregando, historico, mesaId, meuNome, navegarAgora]);

    // O rascunho na ficha sai de cena quando o cartão dele é montado, enviado ou descartado (core/rascunhoSexta.js).
    useEffect(() => {
        if (carregando) return;
        // Conversa ainda carregando do navegador: espera ela chegar.
        if (aguardandoLocalRef.current) return;
        const loja = useStore.getState();
        const abertos = Array.isArray(loja.rascunhosSexta) && loja.rascunhosSexta.length ? loja.rascunhosSexta : (loja.rascunhoSexta ? [loja.rascunhoSexta] : []);
        const estadoDe = (id) => {
            for (const m of historico) {
                const p = Array.isArray(m.propostas) ? m.propostas.find(x => x && x.id === id) : null;
                if (p) return p.estado || 'nova';
            }
            return null; // O cartão sumiu da conversa (↻ Tentar de novo, mensagem refeita): o rascunho vai junto.
        };
        abertos.forEach((r) => {
            if (!r || sanitizarNome(r.dono || '') !== sanitizarNome(meuNome || '')) return;
            if (estadoDe(r.id) === 'nova') return;
            if (typeof loja.removerRascunhoSexta === 'function') loja.removerRascunhoSexta(r.id);
            else loja.setRascunhoSexta?.(null);
        });
    }, [historico, carregando, meuNome]);

    // Nomes/arcos que dá pra mencionar com @ no chat.
    const personagensStore = useStore(s => s.personagens);
    const alvosMencao = useMemo(() => listarAlvosMencao({
        meuNome, personagens: personagensStore, capitulosPresente, capitulosFuturo, podeVerFuturo,
    }), [meuNome, personagensStore, capitulosPresente, capitulosFuturo, podeVerFuturo]);

    // 📚 Registro da mesa (Grimório Supremo: modelos, liberações e pedidos), lido só quando a Sexta precisa e guardado por
    // alguns segundos (várias ferramentas na mesma resposta não leem de novo). `fresco` força a leitura (antes de gravar).
    const registroCacheRef = useRef({ em: 0, valor: null, mesa: null });
    const carregarRegistroMesa = useCallback(async ({ fresco = false } = {}) => {
        const cache = registroCacheRef.current;
        if (!fresco && cache.valor && cache.mesa === mesaId && Date.now() - cache.em < 30000) return cache.valor;
        if (!db || !mesaId) throw new Error('Sem conexão com a mesa.');
        const snap = await get(ref(db, `mesas/${mesaId}/registro`));
        const v = (snap && snap.val()) || {};
        const valor = { modelos: v.modelos || {}, liberacoes: v.liberacoes || {}, pedidos: v.pedidos || {} };
        registroCacheRef.current = { em: Date.now(), valor, mesa: mesaId };
        return valor;
    }, [mesaId]);

    // A chave fica guardada só no aparelho (navegador) onde foi colada: a do PC não vale no celular, e no iPhone o app
    // instalado não enxerga a do Safari. O aviso diz isso e traz um botão que leva direto para onde colar (core/chavesSexta.js).
    const avisarSemChave = useCallback(() => {
        setHistorico(prev => [...prev, { role: 'erro', tipo: 'sem-chave', texto: isMestre
            ? 'Este aparelho ainda não tem a chave do Gemini. Cada aparelho guarda a sua (a do PC não vale aqui). Toque em 🔑 Pôr a chave neste aparelho.'
            : 'Este aparelho ainda não tem a sua chave do Gemini. A chave fica guardada só no aparelho onde foi colada (a do PC não vale aqui; no iPhone, o app instalado não vê a do Safari). Toque em 🔑 Pôr a chave neste aparelho, ou peça ao Mestre para emprestar a da mesa.' }]);
    }, [isMestre]);

    // Monta o pedido (contexto, lore, memória, ferramentas) e fala com o Gemini. A mensagem do
    // usuário já deve estar no histórico; `historicoBase` é a conversa ANTES dela.
    const processarEnvio = useCallback(async ({ msgUsuario, textoAnexo, nomeAnexo, historicoBase, falarResposta = false, comTela = false, forcarIA = false }) => {
        setCarregando(true);
        const soLocal = preferencias.soLocal || !iaConfigurada;
        // ⚡ Última tentativa quando a IA não atende (preenchida abaixo, com as ferramentas desta mensagem).
        let socorroLocal = null;
        let jaMexeu = false; // alguma ferramenta desta resposta já mudou algo (mapa, recado, clima...)
        // 🧠 Quanto ela pensa nesta resposta: pouco numa conversa simples, a fundo em criações, contas e análises.
        const nivelRaciocinio = nivelDoPedido(msgUsuario, { preferencia: preferencias.raciocinio, comAnexo: !!textoAnexo, comTela });
        setProgressoSexta({ ...progressoInicial('conversa'), profundo: nivelRaciocinio === 'profundo' });
        let falaGradual = null;
        const rascunhosDoTurno = new Set();
        try {
            // Jogadores não recebem trechos do Futuro (spoilers) quando os Registros são da mesa.
            const capitulosParaIA = podeVerFuturo ? [...capitulosPresente, ...capitulosFuturo] : capitulosPresente;
            const textoArcoParaIA = (loreFoco === 'futuro' && !podeVerFuturo) ? '' : (arcoAtivoObj?.texto || '');
            const lore = preferencias.lore ? selecionarLoreRelevante(capitulosParaIA, msgUsuario, textoArcoParaIA) : '';
            // 🛠️ Estado da mesa no momento do envio: as ferramentas (core/sextaFeiraFerramentas.js)
            // leem daqui, já filtrando pelo papel de quem pergunta.
            const loja = useStore.getState();
            const estadoMesa = {
                meuNome, isMestre, podeVerFuturo,
                minhaFicha: loja.minhaFicha, personagens: loja.personagens,
                resumoTurnoMapa: loja.resumoTurnoMapa, cenario: loja.cenario, feedCombate: loja.feedCombate,
                divisorPoderMesa: loja.divisorPoderMesa,
                // 👹 Modelo de ficha do app: base dos números de um NPC quando não há jogadores para comparar.
                fichaPadrao,
                capitulosPresente, capitulosFuturo: podeVerFuturo ? capitulosFuturo : [],
                // 👑 Fila de pedidos dos jogadores (ler_aba "mestre"): só o Mestre lê.
                sextaFeiraPendentes: isMestre ? loja.sextaFeiraPendentes : null,
            };
            const carregarArvore = async () => {
                try {
                    if (db && mesaId) { const snap = await get(ref(db, `mesas/${mesaId}/arvore`)); if (snap.exists()) return snap.val(); }
                } catch (e) { /* sem acesso ao banco: tenta a cópia local */ }
                try { return JSON.parse(localStorage.getItem('rpgSextaFeira_arvore') || 'null'); } catch (e) { return null; }
            };
            // Propostas de criação feitas nesta resposta (viram cartões na mensagem da Sexta-Feira).
            const propostasDoTurno = [];
            // ✏️ Ajustes (core/revisaoProposta.js): cartões abertos de respostas anteriores que esta resposta substitui.
            const substituidas = new Set();
            let seqProposta = 0; // id único mesmo quando um ajuste troca um cartão desta resposta no lugar
            // ✍️ Cada cartão novo aparece na hora no chat; o que vai para a MINHA ficha vira um rascunho escrito lá.
            const aoRegistrar = (prop) => {
                setPropostasParciais([...propostasDoTurno]);
                if (sanitizarNome(prop.alvo || meuNome || '') !== sanitizarNome(meuNome || '')) return;
                const rascunho = criarRascunho(prop);
                if (!rascunho) return;
                rascunhosDoTurno.add(rascunho.id);
                // ✏️ Ajuste (v2) tem id novo: o rascunho da versão anterior sai na hora, para não aparecerem os dois.
                if (prop.substitui) useStore.getState().removerRascunhoSexta?.(prop.substitui);
                useStore.getState().setRascunhoSexta?.({ ...rascunho, dono: meuNome });
                const destino = destinoDoDestaque(rascunho.campo);
                // ✏️ Edição: o item que vai mudar também pisca.
                if (destino) navegarPelaSexta({ ...destino, rascunho: rascunho.id, ...(prop.edicao ? { destaque: { campo: rascunho.campo, id: prop.edicao.id } } : {}) });
            };
            const opcoesFerramentas = {
                registrarProposta: async ({ substitui, ...p }) => {
                    const id = `prop_${Date.now()}_${seqProposta++}_${Math.random().toString(36).slice(2, 6)}`;
                    const extras = {};
                    // Tier List: fica presa ao capítulo aberto AGORA; NPC: à cena publicada agora.
                    if (p.tipo === 'tierlist') { extras.foco = loreFoco; extras.capituloId = capituloAtivoObj?.id; extras.capituloTitulo = capituloAtivoObj?.titulo || ''; }
                    // Ajuste de um cartão aberto (desta resposta ou de uma anterior), para o mesmo alvo: vira a versão seguinte.
                    // Um cartão antigo já ajustado nesta resposta: o novo ajuste encadeia na versão nova (não cria duas v2).
                    const idxNoTurno = substitui ? propostasDoTurno.findIndex(x => (x.id === substitui || x.substitui === substitui || x.raiz === substitui) && x.tipo === p.tipo) : -1;
                    const anterior = idxNoTurno >= 0 ? propostasDoTurno[idxNoTurno] : acharPropostaAberta(historicoBase, substitui, p.tipo);
                    const mesmaFicha = anterior && (anterior.alvo || '') === (p.alvo || '');
                    if (anterior && mesmaFicha) {
                        const versao = (anterior.versao || 1) + 1;
                        const mudancas = diferencasProposta(anterior.objeto, p.objeto);
                        // `raiz`: o cartão original da cadeia (v1), para quantos ajustes vierem na mesma resposta caírem no mesmo cartão.
                        const nova = { id, ...p, ...extras, estado: 'nova', versao, mudancas, substitui: anterior.id, raiz: anterior.raiz || anterior.id };
                        if (idxNoTurno >= 0) propostasDoTurno.splice(idxNoTurno, 1, nova);
                        else { substituidas.add(anterior.id); propostasDoTurno.push(nova); }
                        aoRegistrar(nova);
                        return { id, versao, mudancas };
                    }
                    const nova = { id, ...p, ...extras, estado: 'nova' };
                    propostasDoTurno.push(nova);
                    aoRegistrar(nova);
                    return id;
                },
                // ✏️ Cartões da conversa (os de respostas anteriores + os desta), para ela editar o rascunho que escreveu.
                cartoesDaConversa: () => [
                    ...(historicoBase || []).flatMap(m => (Array.isArray(m?.propostas) ? m.propostas : [])),
                    ...propostasDoTurno,
                ],
                carregarArvore,
                // 📚 Grimório Supremo (ver/criar/editar modelos e ler_aba "supremo"/"mestre").
                carregarRegistro: () => carregarRegistroMesa(),
                carregarTranscricoes: (desde) => carregarTranscricoesDesde(mesaId, desde),
                // 📄 Ficha de referência guardada (core/fichaReferencia.js): só é lida quando ela pede.
                carregarFichaReferencia: (nome) => referenciaComCache(nome),
                // Gravar na memória permanente (vai no prompt de todos) pede o OK do Mestre: o modelo pode ter sido induzido por texto de jogador.
                memorizar: async ({ texto, soMestre }) => {
                    const ok = await dialogos.confirmar({ titulo: '📌 Memorizar este fato?', mensagem: `A ${dadosDaPersona(persona).nome} quer gravar na memória da mesa${soMestre ? ' (🔒 só o Mestre vê)' : ' (👥 todos da mesa poderão ver)'}:

${texto}`, textoConfirmar: 'Memorizar' });
                    if (!ok) return false;
                    await memorizarFato(mesaId, { texto, soMestre, autor: meuNome });
                    return true;
                },
                // 📨 Recado para outra pessoa da mesa (core/recadosSexta.js): chega no chat dela e como notificação.
                mandarRecado: async ({ para, texto }) => {
                    try { return await enviarRecado(mesaId, { de: meuNome, para, texto, persona }); } catch (e) { return { erro: 'Não consegui entregar o recado (sem conexão?).' }; }
                },
                // 📝 Mecânica que falta (core/mecanicasPedidas.js): vira pedido na mesa, sem duplicar o mesmo título.
                registrarMecanica: async (pedido) => {
                    try {
                        const atuais = listaDePedidos(await carregarMecanicasPedidas(mesaId));
                        if (pedidoJaExiste(atuais, pedido)) return { ok: true, jaExistia: true };
                        if (atuais.length >= MAX_PEDIDOS_MECANICA) return { erro: `A lista já tem ${MAX_PEDIDOS_MECANICA} pedidos: peça para limparem os resolvidos em ⚙️ Config → 📝 Mecânicas pedidas.` };
                        await registrarMecanicaPedida(mesaId, pedido);
                        return { ok: true };
                    } catch (e) { return { erro: 'Não consegui gravar o pedido (sem conexão?).' }; }
                },
            };
            const memoria = preferencias.memoria ? montarTextoMemoria(loja.sextaFeiraMemoria, isMestre) : '';
            // Sem "Dados da mesa": nem a ficha, nem as ferramentas — só quem fala e o papel.
            // 🎭 Clima do momento (core/personalidadeSexta.js): o tom certo e o que está acontecendo, para ela reagir.
            // Sem "Dados da mesa", só o tom (que depende de quem fala) e a hora.
            const foto = preferencias.mesa ? fotoParaAvisos({ minhaFicha: loja.minhaFicha, meuNome, resumoTurno: loja.resumoTurnoMapa }) : null;
            const clima = climaDaConversa({
                meuNome,
                vidaPct: foto && foto.vida ? foto.vida.pct : null,
                emCombate: !!(foto && foto.emCombate),
                vezDe: foto ? foto.vezDe : null,
                feed: preferencias.mesa ? loja.feedCombate : [],
                isMestre,
                persona,
            });
            const contextoFicha = `${preferencias.mesa
                ? montarContextoInicial(estadoMesa)
                : `Quem fala: ${meuNome || 'Desconhecido'}\nPapel: ${isMestre ? 'Mestre' : 'Jogador'}\n(Quem fala desligou o acesso aos dados da mesa nesta conversa.)`}\n${clima.texto}`;
            const systemInstruction = montarInstrucaoSistema({ contextoFicha, lore, memoria, semFerramentas: !preferencias.mesa, persona });
            // 👁️ Ferramenta olhar_a_tela: ela mesma pede a foto quando a pergunta depende do que aparece.
            const olharTela = async () => {
                if (!podeVerTela) return { erro: 'Aqui a tela de quem fala é o próprio chat (aba da Sexta-Feira). Peça para te chamarem pela gaveta (botão da Sexta-Feira) em outra aba.' };
                const r = await capturarTela();
                if (!r.imagens.length) return { erro: r.erro || 'Não consegui tirar a foto da tela.' };
                return {
                    ok: true, aba: nomeDaAba(useStore.getState().abaAtiva, DESTINOS_TELA), fotos: r.imagens.map(i => i.rotulo),
                    instrucao: 'As fotos vêm junto desta resposta. Descreva só o que ajuda na pergunta; não invente o que não dá para ver.',
                    __imagens: r.imagens,
                };
            };
            const declaracoesVisao = podeVerTela ? [DECLARACAO_OLHAR_TELA] : [];
            // Fontes desligadas também tiram as ferramentas correspondentes.
            // Jogadores não recebem as ferramentas só-Mestre (Tier List, poder do grupo).
            const soMestre = ['propor_tier_list', 'propor_npc', 'poder_do_grupo', ...ACOES_SO_MESTRE];
            const declaracoes = [...DECLARACOES_FERRAMENTAS, DECLARACAO_LER_ABA, ...DECLARACOES_CRIACAO, ...DECLARACOES_ACOES, DECLARACAO_COMANDAR, ...DECLARACOES_TELA, ...declaracoesVisao].filter(d => !(
                (!preferencias.lore && d.name === 'buscar_lore') || (!preferencias.memoria && d.name === 'memorizar_fato')
                || (!isMestre && soMestre.includes(d.name))
            ));

            // Só as propor_* (poder_do_grupo também mora em DECLARACOES_CRIACAO, mas lê as fichas do grupo).
            const declaracoesCriacao = declaracoes.filter(d => d.name.startsWith('propor_') && DECLARACOES_CRIACAO.some(c => c.name === d.name));
            // Ficha de referência e pedido de mecânica que falta: não leem os dados da mesa, valem nos dois modos.
            const declaracoesReferencia = declaracoes.filter(d => d.name === 'ler_ficha_referencia' || d.name === 'registrar_mecanica_faltando' || d.name === 'consultar_regras');
            // 🖥️ Mexer na tela de quem fala vale sempre (sem "Dados da mesa", só abas e páginas: não procura itens da ficha).
            const executarTela = (nome, args, comFicha) => executarAcaoTela(nome, args, { isMestre, minhaFicha: comFicha ? useStore.getState().minhaFicha : null }, { navegar: navegarPelaSexta });

            let textoPedido = msgUsuario || 'Faça um resumo do arquivo anexado.';
            const dicaMencoes = descreverMencoes(msgUsuario, alvosMencao, { comFerramentas: preferencias.mesa });
            if (dicaMencoes) textoPedido += `\n\n(${dicaMencoes})`;
            if (textoAnexo) textoPedido += `\n\n--- CONTEÚDO DO ARQUIVO ANEXADO (${nomeAnexo}) ---\n${textoAnexo}\n--- FIM DO ARQUIVO ---`;
            // 👁️ Foto da tela junto com a mensagem (botão 👁️): tirada agora, sem a gaveta por cima (services/capturaTela.js).
            const abaDaFoto = nomeDaAba(useStore.getState().abaAtiva, DESTINOS_TELA);
            const fotoDaTela = comTela && podeVerTela ? await capturarTela() : null;
            if (fotoDaTela && !fotoDaTela.imagens.length) textoPedido += `\n\n(A pessoa tentou te mostrar a tela, mas a foto falhou: ${fotoDaTela.erro || 'erro desconhecido'}.)`;
            const contents = adicionarImagensAoPedido(adicionarMensagemUsuario(montarHistoricoGemini(historicoBase), textoPedido), fotoDaTela ? fotoDaTela.imagens : [], abaDaFoto);

            // Pergunta feita pelo 🎤 é respondida em voz alta mesmo com a leitura automática desligada; a fala começa
            // na primeira frase pronta, sem esperar a resposta inteira (como numa call).
            falaGradual = (preferencias.voz || falarResposta) ? comecarFalaGradual() : null;
            const ferramentasBase = preferencias.mesa ? {
                    declaracoes,
                    // Pedido de uma ferramenta de fonte desligada é recusado.
                    executar: (nome, args) => (nome === NOME_OLHAR_TELA ? olharTela() : NOMES_TELA.includes(nome) ? executarTela(nome, args, true)
                        // 📖 Qualquer aba (core/abasSexta.js): lê a ficha NA HORA (o que mudou durante a resposta já aparece).
                        : nome === DECLARACAO_LER_ABA.name ? executarLerAba(args, { ...estadoMesa, minhaFicha: useStore.getState().minhaFicha, personagens: useStore.getState().personagens }, { carregarRegistro: opcoesFerramentas.carregarRegistro, carregarItens: lerItensDaMesa })
                        : nome === DECLARACAO_COMANDAR.name ? comandarPelaIA(args, dialogos)
                        : NOMES_ACOES.includes(nome)
                        // 🤖 Mapa (core/sextaFeiraAcoes.js): lê a visão do Mapa NA HORA do pedido; o clima pede o OK do Mestre.
                        ? executarAcaoMapa(nome, args, { ...estadoMesa, mapa: useStore.getState().mapaSexta }, {
                            ...(useStore.getState().acoesSextaMapa || {}),
                            confirmar: (opcoes) => dialogos.confirmar(opcoes),
                        })
                        : ((declaracoes.some(d => d.name === nome) || !DECLARACOES_FERRAMENTAS.some(d => d.name === nome))
                            ? executarFerramenta(nome, args, estadoMesa, opcoesFerramentas)
                            : { erro: 'Essa fonte está desligada nesta conversa.' })),
                } : {
                    // Sem "Dados da mesa": só as ferramentas de criação (não leem a mesa), para ela nunca despejar JSON no texto.
                    // 📄 A ficha de referência de quem fala também vale (é texto que a pessoa guardou, não os dados da mesa).
                    declaracoes: [...declaracoesCriacao, ...declaracoesReferencia, ...DECLARACOES_TELA, ...declaracoesVisao],
                    // A resposta volta enxuta: sem avaliação de equilíbrio (lida da ficha) nem dicas de ferramentas desligadas.
                    executar: async (nome, args) => {
                        if (nome === NOME_OLHAR_TELA) return olharTela();
                        if (NOMES_TELA.includes(nome)) return executarTela(nome, args, false);
                        if (!declaracoesCriacao.some(d => d.name === nome) && !declaracoesReferencia.some(d => d.name === nome)) return { erro: 'Os dados da mesa estão desligados nesta conversa.' };
                        const r = await executarFerramenta(nome, args, estadoMesa, opcoesFerramentas);
                        if (!r || r.erro) return r && r.erro ? { erro: String(r.erro).replace(/\s*Use listar_personagens\.?/g, '') } : r;
                        const { equilibrio, ...enxuto } = r;
                        // 📦 Lote: cada cartão também volta sem a avaliação lida da ficha nem a dica de ferramenta desligada.
                        if (Array.isArray(enxuto.cartoes)) {
                            enxuto.cartoes = enxuto.cartoes.map(({ equilibrio: _e, ...c }) => (c.erro ? { ...c, erro: String(c.erro).replace(/\s*Use listar_personagens\.?/, '') } : c));
                        }
                        return enxuto;
                    },
                };
            // ⚡ SEXTA LOCAL (core/sextaLocal.js): pedido direto (Vida, vez, regra, item, mapa, abrir tela...) é respondido na hora pelo
            // próprio app, com as mesmas ferramentas e permissões, sem chamar a IA. Anexo e foto da tela são sempre da IA.
            const podeLocal = !textoAnexo && !comTela;
            // 👹 NPC sem a IA (core/npcGuiado.js): perguntas ou a ficha colada de outra IA; sai o mesmo cartão da IA (só Mestre).
            const montarNpc = async (args, criacao = null, substitui = null) => {
                const r = await ferramentasBase.executar('propor_npc', { ...args, ...(substitui ? { substitui } : {}) });
                if (!r || r.erro) return { texto: `Não consegui montar a ficha: ${[limparErro(r && r.erro), ...((r && r.avisos) || [])].join(' ')}`, acao: true, ...(criacao ? { criacao } : {}) };
                const ajustes = (r.ajustes || []).slice(0, 5).map(a => `- ${a}`).join('\n');
                const ameaca = (AMEACAS_NPC.find(x => x.id === args.ameaca) || {}).rotulo;
                // Guardado com a mensagem para o "mais forte" refazer a mesma ficha em outro nível (core/npcGuiado.js > ajusteDoNpc).
                const guardar = ameaca && JSON.stringify(args).length <= LIMITE_NPC_GUARDADO ? { npcArgs: args, opcoes: ['Mais forte', 'Mais fraco'] } : {};
                return { ...guardar, texto: `👹 **${args.nome}** ${substitui ? `agora é ameaça ${ameaca}` : 'está pronto'} para você conferir. Os números saíram da ameaça e da média do grupo; nada entra na mesa até você criar pelo cartão abaixo.${substitui ? ' Vida, atributos e energias acompanharam; técnicas e arma ficaram com os mesmos dados.' : ''}${ajustes ? `\n\n${ajustes}` : ''}`, fala: `${args.nome} está pronto. Confira o cartão.`, acao: true };
            };
            const perguntarNpc = (criacao, antes = '') => {
                if (criacao.etapa === 'colar') {
                    return {
                        texto: [antes, '📋 Toque em **Copiar instrução**, cole em qualquer IA (ChatGPT, Gemini, Claude...) e depois cole aqui no chat a resposta inteira dela. Eu monto a ficha.'].filter(Boolean).join('\n\n'),
                        fala: antes || 'Copie a instrução, leve para a outra IA e cole a resposta aqui.', acao: true, criacao, opcoes: ['Perguntas', 'Cancelar'], copiar: 'npc',
                    };
                }
                const p = perguntaDoNpc(criacao);
                return { texto: [antes, p.texto].filter(Boolean).join('\n\n'), fala: p.fala || p.texto, acao: true, criacao, opcoes: [...p.opcoes, 'Cancelar'] };
            };
            // 🛠️ Técnica, poder, Forma, item, Combo e Follow Up sem a IA (core/criacaoGuiada.js): qualquer um, para a própria ficha (o Mestre, para qualquer uma).
            const fichaDe = (alvo) => (!preferencias.mesa ? null : alvo && sanitizarNome(alvo) !== sanitizarNome(meuNome || '') ? (isMestre && (loja.personagens || {})[alvo]) || null : loja.minhaFicha || null);
            const avisosDoCartao = (r, antes = []) => [...new Set([...antes, ...((r && r.ajustes) || []), ...((r && r.equilibrio) || [])])].slice(0, 6).map(a => `- ${a}`).join('\n');
            // "🎲 4d10: de 4 a 40, média 22 · ⛽ 8% da energia"
            const numerosDoCartao = () => {
                const { tipo, objeto: o } = propostasDoTurno[propostasDoTurno.length - 1] || {};
                if (!o) return '';
                const [qtd, faces, custo] = (tipo === 'magia' ? [o.dadosExtraQtd, o.dadosExtraFaces, o.custoValor] : [o.dadosQtd, o.dadosFaces, o.custoPercentual]).map(Number);
                return [qtd > 0 ? `🎲 ${qtd}d${faces}: de ${qtd} a ${qtd * faces}, média ${Math.round(qtd * (faces + 1) / 2)}` : '', !o.suporte && custo > 0 ? `⛽ ${custo}% da energia` : ''].filter(Boolean).join(' · ');
            };
            const ajustesDoCartao = () => { const p = propostasDoTurno[propostasDoTurno.length - 1]; return p ? ajustesRapidos(p.tipo, p.objeto) : []; };
            const montarCriacao = async (criacao) => {
                const { ferramenta, args, avisos } = argsDaCriacao(criacao, { ficha: fichaDe(criacao.dados.alvo) });
                const r = await ferramentasBase.executar(ferramenta, args);
                if (!r || r.erro) return { texto: `Não consegui montar: ${[limparErro(r && r.erro), ...((r && r.avisos) || [])].join(' ')}`, acao: true };
                const lista = avisosDoCartao(r, avisos);
                return {
                    texto: [`✨ **${args.nome}** está no cartão abaixo para você conferir. Nada entrou na ficha ainda.`, numerosDoCartao(), lista, COMO_AJUSTAR[criacao.tipo] || COMO_AJUSTAR.magia].filter(Boolean).join('\n\n'),
                    fala: `${args.nome} está no cartão. Confira, e me diga se quer mudar algo.`, acao: true, opcoes: ajustesDoCartao(),
                };
            };
            const montarColadas = async ({ tipo, itens, deixados }, criacao = null) => {
                const alvo = criacao && criacao.dados && criacao.dados.alvo;
                const feitas = []; const falhas = [];
                for (const item of itens) {
                    const r = await ferramentasBase.executar(FERRAMENTA_DA_CRIACAO[tipo], { ...item, ...(alvo ? { alvo } : {}) });
                    if (r && !r.erro) feitas.push(`**${item.nome}**${(r.ajustes || []).length ? `: ${r.ajustes.slice(0, 3).join(' ')}` : ''}`);
                    else falhas.push(`${item.nome}: ${[limparErro(r && r.erro), ...((r && r.avisos) || [])].join(' ')}`);
                }
                if (!feitas.length) return { texto: `Não consegui montar: ${falhas.join(' ')}`, acao: true, ...(criacao ? { criacao } : {}) };
                return {
                    texto: [`✨ ${feitas.length === 1 ? 'Um cartão pronto' : `${feitas.length} cartões prontos`} para você conferir. Nada entrou na ficha ainda.`, feitas.map(f => `- ${f}`).join('\n'), falhas.length ? `⚠️ Ficou de fora: ${falhas.join(' ')}` : '', deixados > 0 ? `⚠️ Passou do limite por vez: ${deixados} não entraram.` : ''].filter(Boolean).join('\n\n'),
                    fala: 'Os cartões estão prontos. Confira antes de aplicar.', acao: true, ...(feitas.length === 1 ? { opcoes: ajustesDoCartao() } : {}),
                };
            };
            // 🏆 Tier List sem a IA (core/criacaoCombo.js, só Mestre): os ranks ditos, ou o Poder de cada um comparado ao do mais forte.
            const montarTierList = async (pedido) => {
                let { ranks } = pedido;
                if (pedido.porPoder) {
                    const grupo = await ferramentasBase.executar('poder_do_grupo', {});
                    ranks = grupo && !grupo.erro ? ranksPorPoder(grupo.jogadores).filter(x => !(pedido.fora || []).includes(x.nome)) : [];
                }
                const r = ranks && ranks.length ? await ferramentasBase.executar('propor_tier_list', { ranks }) : null;
                if (!r || r.erro) return { texto: `Não consegui montar a Tier List: ${r ? limparErro(r.erro) : 'não achei ninguém com Poder na mesa.'}`, acao: true };
                return {
                    texto: [`🏆 Tier List pronta no cartão abaixo. Nada mudou ainda.`, ranks.map(x => `- **${x.rank}** ${x.nome}`).join('\n'), pedido.porPoder ? 'A régua foi só o Poder Calculado de cada um, comparado ao mais forte. Para decidir você, diga os ranks: "tier list: Fulano em S, Beltrano em A+".' : '', avisosDoCartao(r)].filter(Boolean).join('\n\n'),
                    fala: 'A Tier List está no cartão. Confira antes de aplicar.', acao: true,
                };
            };
            const ajustar = async (ajuste) => {
                if (ajuste.aviso) return { texto: ajuste.aviso, acao: true, ...(ajuste.opcoes ? { opcoes: ajuste.opcoes } : {}) };
                const r = await ferramentasBase.executar(FERRAMENTA_DA_CRIACAO[ajuste.tipo], { ...ajuste.args, editar: ajuste.editar, ...(ajuste.alvo ? { alvo: ajuste.alvo } : {}) });
                if (!r || r.erro) return { texto: `Não deu para mudar: ${[limparErro(r && r.erro), ...((r && r.avisos) || [])].join(' ')}`, acao: true };
                const mudou = (r.mudou || r.mudancas || []).filter(x => typeof x === 'string').slice(0, 6).map(x => `- ${x}`).join('\n');
                return { texto: [`✏️ Ajustei **${ajuste.args.nome || ajuste.nome}**. Confira o cartão abaixo.`, mudou, numerosDoCartao(), avisosDoCartao({ ...r, ajustes: (r.ajustes || []).filter(x => !/^Custo ajustado ao padrão/.test(x)) })].filter(Boolean).join('\n\n'), fala: 'Ajustei. Confira o cartão.', acao: true, opcoes: ajustesDoCartao() };
            };
            const perguntarCriacao = (criacao, antes = '', { semResumo = false } = {}) => {
                if (criacao.tipo === 'npc') return perguntarNpc(criacao, antes);
                if (criacao.etapa === 'colar') {
                    return {
                        texto: [antes, `📋 Toque em **Copiar instrução**, cole em qualquer IA (ChatGPT, Gemini, Claude...) e depois cole aqui no chat a resposta inteira dela. Eu monto o cartão com as mecânicas daqui.`].filter(Boolean).join('\n\n'),
                        fala: antes || 'Copie a instrução, leve para a outra IA e cole a resposta aqui.', acao: true, criacao, opcoes: ['Perguntas', 'Cancelar'], copiar: 'criacao',
                    };
                }
                const p = perguntaDaCriacao(criacao, { semResumo, ficha: fichaDe(criacao.dados.alvo) });
                return { texto: [antes, p.texto].filter(Boolean).join('\n\n'), fala: p.fala, acao: true, criacao, opcoes: [...p.opcoes, 'Cancelar'] };
            };
            const passoDaCriacao = async (semIA, soConsulta) => {
                if (isMestre && ehNpcColado(msgUsuario)) { const lida = lerNpcColado(msgUsuario); return lida.ok ? montarNpc(lida.args) : { texto: lida.erro, acao: true }; }
                const andando = criacaoPendente(historicoBase);
                const pendente = andando && andando.tipo === 'npc' && !isMestre ? null : andando;
                if (ehCriacaoColada(msgUsuario)) { const lida = lerCriacaoColada(msgUsuario); return lida.ok ? montarColadas(lida, pendente && pendente.tipo === lida.tipo ? pendente : null) : { texto: lida.erro, acao: true }; }
                if (!pendente) {
                    const tier = isMestre && (semIA || /\bsem (?:a )?ia\b/i.test(msgUsuario)) ? pedidoDeTierList(msgUsuario, preferencias.mesa ? nomesConhecidos() : []) : null;
                    if (tier) return montarTierList(tier);
                    const criacao = comecarCriacao(msgUsuario, { semIA, nomes: preferencias.mesa ? nomesConhecidos() : [], ficha: fichaDe('') });
                    if (criacao && criacao.dados.alvo && !isMestre && sanitizarNome(criacao.dados.alvo) !== sanitizarNome(meuNome || '')) return { texto: 'Você só cria para o próprio personagem: para outra pessoa, só o Mestre.', acao: true };
                    if (criacao) return criacao.etapa === 'pronto' ? montarCriacao(criacao) : perguntarCriacao(criacao);
                    const npc = isMestre ? ajusteDoNpc(msgUsuario, historicoBase) : null;
                    if (npc) return npc.aviso ? { texto: npc.aviso, acao: true } : montarNpc(npc.args, null, npc.substitui);
                    const nova = isMestre ? comecarNpc(msgUsuario, { semIA }) : null;
                    if (nova) return perguntarNpc(nova);
                    const ajuste = ajusteLocal(msgUsuario, { historico: historicoBase, semIA, ficha: fichaDe('') });
                    return ajuste ? ajustar(ajuste) : null;
                }
                const ehNpc = pendente.tipo === 'npc';
                // Outra pergunta ("de quem é a vez?") ou comando ("abre o mapa") no meio da criação: atende e volta para onde estava.
                const perguntou = /\?\s*$/.test(msgUsuario);
                const plano = entenderLocal(msgUsuario, { ...contextoLocal(preferencias.mesa, isMestre, historicoBase), semIA });
                // ❤️ Pode ser sobre a pessoa: responde só isso, a sério, e a criação fica esperando. (Na história do NPC é do personagem.)
                if (plano && plano.id === 'cuidado' && !['historia', 'descricao', 'colar'].includes(pendente.etapa)) return { ...await responderLocal(plano, { executar: ferramentasBase.executar, ...voz }), criacao: pendente };
                // Um nome ou uma história que lembre esses pedidos ("D20", "memoriza: ...") é resposta da criação.
                const daCriacao = plano && ['rolar', 'sortear', 'memorizar', 'cuidado'].includes(plano.id);
                if (plano && !daCriacao && (perguntou || plano.acao) && !(soConsulta && plano.acao)) {
                    const r = await responderLocal(plano, { estado: estadoLocal, executar: ferramentasBase.executar, ...voz, semIA: true });
                    if (r) { const volta = perguntarCriacao(pendente, '', { semResumo: true }); const onde = ehNpc ? 'Voltando ao NPC' : 'Voltando à criação'; return { ...volta, texto: `${r.texto}\n\n${ehNpc ? '👹' : '🛠️'} ${onde}: ${volta.texto}`, fala: `${r.fala || r.texto} ${onde}. ${volta.fala}` }; }
                }
                // Pergunta que o sistema não sabe: não perde o que já foi respondido. (Uma história pode terminar em "?".)
                if (perguntou && !(['historia', 'descricao'].includes(pendente.etapa) && msgUsuario.length > 40) && !(pendente.etapa === 'colar' && msgUsuario.includes('{'))) return perguntarCriacao(pendente, `Essa eu não respondo no meio da criação: termine ${ehNpc ? 'o NPC' : 'o que começou'} ou toque em Cancelar.`);
                if (!ehNpc) {
                    const passo = avancarCriacao(pendente, msgUsuario, { ficha: fichaDe(pendente.dados.alvo) });
                    if (passo.cancelado) return { texto: `Criação cancelada (${nomeDoTipo(pendente.tipo)}). Nada foi gravado.`, acao: true };
                    if (passo.colado) return montarColadas(passo.colado, pendente);
                    return passo.pronto ? montarCriacao(passo.criacao) : perguntarCriacao(passo.criacao, passo.aviso);
                }
                const passo = avancarNpc(pendente, msgUsuario);
                if (passo.cancelado) return { texto: 'Criação do NPC cancelada. Nada foi gravado.', acao: true };
                if (passo.pronto) return montarNpc(passo.pronto, pendente.etapa === 'colar' ? pendente : null);
                return perguntarNpc(passo.criacao, passo.aviso);
            };
            // 🎮 Ordens: "liga a Fênix", "gasta 10% de mana", "passa o turno" (core/comandosSexta.js). Mostra o que vai mudar e espera o "sim"
            // (a fonte "✅ Confirmar ações" desliga a pergunta); "desfazer" devolve a última.
            const vozDepois = () => ({ ...voz, tom: tomDaSexta({ meuNome, isMestre, vidaPct: porcentagemDeVida(useStore.getState().minhaFicha) }) }); // a ordem pode ter deixado a Vida no perigo
            const fazerOrdens = (ordens, antes = []) => {
                const r = executarOrdens(ordens);
                const texto = [...r.linhas, ...[...antes, ...r.erros].map(e => `⚠️ ${e}`)].join('\n');
                const fala = r.linhas.length ? comentario(ordens[0].op === 'energia' && ordens[0].sinal > 0 ? 'ordemRecarga' : FALA_DA_ORDEM[ordens[0].op], vozDepois()) : '';
                return { texto: [texto || 'Nada mudou.', fala].filter(Boolean).join('\n\n'), fala: [semMarcas(r.linhas.join(' ')) || 'Não deu.', fala].filter(Boolean).join(' '), acao: true, ...(r.podeDesfazer ? { opcoes: ['↩️ Desfazer'] } : {}) };
            };
            const passoDoComando = (semIA) => {
                // 🧠 "para de usar a IA", "volta a usar a IA", "quanto de IA eu gastei?" (core/usoIA.js).
                const sobreIA = criacaoPendente(historicoBase) ? null : pedidoSobreIA(msgUsuario);
                if (sobreIA && sobreIA.uso) return { texto: textoDoUso(usoDeHoje(), cotaVoltaEm(sextaFeiraConfig?.chaveGemini), { soLocal: preferencias.soLocal }), fala: 'Coloquei o uso da IA na tela.', acao: true };
                if (sobreIA) {
                    if (!sobreIA.soLocal) liberarCota(sextaFeiraConfig?.chaveGemini); // a pessoa sabe de algo que eu não sei (mudou o plano, a chave): tenta de novo
                    if (!!preferencias.soLocal !== sobreIA.soLocal) alternarPreferencia('soLocal');
                    return { texto: sobreIA.soLocal ? '⚡ Só local ligado: a conversa não gasta mais a IA. Diga "volta a usar a IA" quando quiser.' : '🧠 Voltei a usar a IA para o que eu não souber sozinha.', acao: true };
                }
                // 🔔 "só avisa o importante", "para de me avisar", "fala os avisos" (core/avisosSexta.js).
                const avisos = pedidoDeAvisos(msgUsuario);
                if (avisos && avisos.voz !== undefined) { definirAvisosFalados(avisos.voz); return { texto: avisos.voz ? '🔊 Combinado: agora eu também falo os avisos.' : '🔈 Certo: os avisos ficam só na tela.', acao: true }; }
                if (avisos) {
                    salvarConfig({ avisosSexta: avisos.nivel });
                    return { texto: { nada: '🔕 Parei de avisar. Se sentir falta, diga "volta a me avisar".', essencial: '🔔 Só o importante, então: Vida, a sua vez, escudo e Poder que vai apagar.', tudo: '🔔 Voltei a avisar tudo.' }[avisos.nivel], acao: true };
                }
                if (!preferencias.mesa) return null;
                const pendente = comandoPendente(historicoBase);
                const resposta = pendente ? respostaDaConfirmacao(msgUsuario) : null;
                if (resposta === false) return { texto: ['Certo, não mexi em nada.', comentario('desistiu', voz)].filter(Boolean).join(' '), acao: true };
                if (resposta) {
                    // "↻ tentar de novo" e o toque duplo não repetem uma ordem já feita; e ela só vale na mesa e na conta em que foi dada.
                    if (ordensFeitasRef.current.has(pendente.em)) return { texto: 'Essa ordem eu já cumpri.', acao: true };
                    if (pendente.mesa !== (mesaId || '') || pendente.eu !== meuNome) return { texto: 'Essa ordem era de outra mesa ou de outro personagem. Peça de novo.', acao: true };
                    ordensFeitasRef.current.add(pendente.em);
                    return fazerOrdens(pendente.ordens);
                }
                if (criacaoPendente(historicoBase)) return null;
                const lido = entenderComando(msgUsuario, contextoComando(semIA));
                if (!lido) return null;
                if (lido.aviso) return { texto: lido.aviso, acao: true, ...(lido.opcoes ? { opcoes: lido.opcoes } : {}) };
                if (lido.meta === 'desfazer') { const r = desfazerUltima(); const fala = r.texto ? comentario('desfeito', vozDepois()) : ''; return { texto: [r.texto || r.erro, fala].filter(Boolean).join('\n\n'), fala: r.texto ? `Desfeito. ${fala}`.trim() : r.erro, acao: true }; }
                if (lido.meta) {
                    const ligar = lido.meta === 'confirmarOn';
                    if (preferencias.confirmarAcoes !== ligar) alternarPreferencia('confirmarAcoes');
                    return { texto: ligar ? '✅ Volto a perguntar antes de mexer na ficha.' : '⚡ Combinado: faço na hora, sem perguntar. Se errar, diga "desfazer".', acao: true };
                }
                const previas = preverOrdens(lido.ordens);
                const boas = previas.filter(p => !p.erro).map(p => p.ordem);
                const erros = previas.filter(p => p.erro).map(p => p.erro);
                if (!boas.length) return { texto: erros.map(e => `⚠️ ${e}`).join('\n'), fala: semMarcas(erros[0]), acao: true };
                if (preferencias.confirmarAcoes === false && !lido.duvida) return fazerOrdens(boas, erros);
                const linhas = previas.filter(p => p.texto).map(p => p.texto);
                return {
                    texto: [...linhas.map(l => (linhas.length > 1 ? `- ${l}` : l)), ...erros.map(e => `⚠️ ${e}`), '', 'Confirma?'].join('\n'), fala: `${semMarcas(linhas.join('. '))}. Confirma?`,
                    acao: true, comando: { ordens: boas, em: Date.now(), mesa: mesaId || '', eu: meuNome }, opcoes: ['✅ Confirmar', 'Cancelar'],
                };
            };
            const estadoLocal = { ...(preferencias.mesa ? estadoMesa : { meuNome, isMestre }), nickLogin: nickDaConta(), naoEntendi: lerNaoEntendi(), memoria: preferencias.memoria ? loja.sextaFeiraMemoria || {} : null };
            const voz = { tom: clima.tom, persona, recentes: respostasRecentes(historicoBase), momento: momentoLocal({ mesa: preferencias.mesa, meuNome, foto }) };
            const tentarLocal = async (semIA, { soConsulta = false } = {}) => {
                if (!podeLocal) return null;
                const comando = soConsulta ? null : passoDoComando(semIA);
                if (comando) return comando;
                const criada = await passoDaCriacao(semIA, soConsulta);
                if (criada) return criada;
                const plano = entenderLocal(msgUsuario, { ...contextoLocal(preferencias.mesa, isMestre, historicoBase), semIA }) || (semIA ? talvezNaReferencia(msgUsuario) : null);
                if (soConsulta && plano && plano.acao) return null; // nunca repete marcar, abrir, recado ou clima
                if (!plano || (!preferencias.lore && ['lore', 'quem'].includes(plano.id) && !semIA)) return null;
                const r = await responderLocal(plano, { estado: estadoLocal, executar: ferramentasBase.executar, ...voz, semIA });
                return r && !r.acao && !r.erro ? { ...r, plano: { id: plano.id, args: r.args || plano.args } } : r;
            };
            const mensagemLocal = (r) => ({
                role: 'ai', texto: r.texto, persona, local: r.acao ? 'acao' : 'consulta',
                ...(r.plano ? { plano: r.plano } : {}), ...(r.criacao ? { criacao: r.criacao } : {}), ...(r.opcoes && r.opcoes.length ? { opcoes: r.opcoes } : {}), ...(r.copiar ? { copiar: r.copiar } : {}), ...(r.npcArgs ? { npcArgs: r.npcArgs } : {}), ...(r.comando ? { comando: r.comando } : {}),
                ...(propostasDoTurno.length ? { propostas: propostasDoTurno } : {}),
            });
            // O cartão antigo de um ajuste sai de cena (fica no histórico como "substituído pela v2").
            const semOsSubstituidos = (prev) => (substituidas.size ? prev.map(m => (!Array.isArray(m.propostas) || !m.propostas.some(x => substituidas.has(x.id)) ? m : {
                ...m, propostas: m.propostas.map(x => (substituidas.has(x.id) && x.estado === 'nova' ? { ...x, estado: 'substituida' } : x)),
            })) : prev);
            const publicarLocal = (r) => {
                setHistorico(prev => [...semOsSubstituidos(prev), mensagemLocal(r)]);
                falaGradual?.terminar(r.fala || r.texto);
                return true;
            };
            if (!forcarIA || soLocal) {
                const r = await tentarLocal(soLocal);
                if (r) return publicarLocal(r);
                if (soLocal) {
                    // Sem chave neste aparelho: o aviso com o botão 🔑 (a pessoa pode querer a IA). Com "Só local" ligado, ela diz o que sabe.
                    if (!preferencias.soLocal) { falaGradual?.terminar(''); avisarSemChave(); return false; }
                    if (!pareceCriacao(msgUsuario)) anotarNaoEntendi(msgUsuario);
                    // 💡 "Era alguma destas?": botões com o que ela sabe responder e lembra o que foi escrito.
                    const criacao = pareceCriacao(msgUsuario);
                    const sugestoes = criacao ? [] : sugerirLocal(msgUsuario, contextoLocal(preferencias.mesa, isMestre, historicoBase));
                    return publicarLocal({
                        texto: respostaSemIA({ motivo: 'soLocal', criacao, ...voz, sugestoes: sugestoes.length > 0 }), opcoes: sugestoes,
                        fala: sugestoes.length ? `Isso eu não achei. Você quis dizer: ${sugestoes[0]}` : 'Isso não está no sistema.',
                    });
                }
            }
            socorroLocal = async () => {
                propostasDoTurno.length = 0; // os cartões da resposta que falhou não vêm junto
                substituidas.clear();
                const r = await tentarLocal(true, { soConsulta: true });
                return r && !r.erro ? { ...r, mensagem: mensagemLocal(r), limparHistorico: semOsSubstituidos } : null;
            };
            conferirCota(sextaFeiraConfig.chaveGemini); // ⏳ sem cota até tal hora: nem pede
            if (semInternet()) { const e = new Error('Sem internet.'); e.rede = true; throw e; }
            // 🛠️ Erros das propor_* deste turno (core/cartaoPrometido.js): viram aviso se nenhum cartão sair.
            const errosCriacao = [];
            const ferramentasTurno = {
                declaracoes: ferramentasBase.declaracoes,
                executar: async (nome, args) => {
                    const r = await ferramentasBase.executar(nome, args);
                    if (mexeNaMesa(nome) && !(r && r.erro)) jaMexeu = true;
                    if (String(nome).startsWith('propor_') && r && r.erro) errosCriacao.push(textoDoErro(r));
                    return r;
                },
            };
            // `antes`: texto já mostrado (a nova tentativa continua embaixo dele); a fala só acompanha a primeira.
            const modeloTurno = sextaFeiraConfig.modelo || MODELO_GEMINI_PADRAO;
            const pensamento = configuracaoDePensamento(modeloTurno, nivelRaciocinio);
            const pedir = (conversa, { comFala = false, antes = '', ferramentas = ferramentasTurno } = {}) => chamarGemini({
                chave: sextaFeiraConfig.chaveGemini,
                modelo: modeloTurno,
                systemInstruction,
                contents: conversa,
                ferramentas,
                ...(pensamento ? { configuracaoGeracao: pensamento } : {}),
                maxRodadas: rodadasDoNivel(nivelRaciocinio),
                // ⏱️ Modelo lento ou sobrecarregado: passa logo para outro da chave, em vez de insistir nele.
                prazoPrimeiroTextoMs: prazoPrimeiroTexto(nivelRaciocinio),
                maxTentativasInstavel: 1,
                // 🛟 Os dois primeiros lotados: os seguintes são os leves, que quase nunca lotam, pensando pouco.
                maxModelos: 4,
                reservaLeve: (modelo) => configuracaoDePensamento(modelo, 'rapido'),
                aoReceberTexto: (parcial) => { setRespostaParcial(antes ? `${antes}\n\n${parcial}` : parcial); if (comFala) falaGradual?.acrescentar(parcial); },
                aoProgresso: (evento) => setProgressoSexta(p => avancarProgresso(p, evento)),
            });
            let resposta = await pedir(contents, { comFala: true });
            // 🛠️ Ela disse que preparou um cartão mas nenhum saiu (ou a propor_* falhou): pede uma vez que crie de verdade.
            const temCriacao = ferramentasTurno.declaracoes.some(d => String(d.name).startsWith('propor_'));
            if (precisaInsistir({ propostas: propostasDoTurno.length, resposta, temCriacao, errosCriacao })) {
                const primeira = resposta;
                // Só criação e leitura: o que já mexeu na mesa (Mapa, tela, memória, clima) não roda de novo.
                const soCriacao = {
                    declaracoes: ferramentasTurno.declaracoes.filter(d => podeNaInsistencia(d.name)),
                    executar: (nome, args) => (podeNaInsistencia(nome) ? ferramentasTurno.executar(nome, args) : { erro: 'Agora só a criação do cartão.' }),
                };
                let insistencia = '';
                try {
                    insistencia = await pedir([...contents, { role: 'model', parts: [{ text: primeira }] }, { role: 'user', parts: [{ text: mensagemInsistir(errosCriacao) }] }], { antes: primeira, ferramentas: soCriacao });
                } catch (e) { /* a primeira resposta continua valendo, com o aviso abaixo */ }
                resposta = insistencia ? `${primeira}\n\n${insistencia}` : primeira;
                // Ainda sem cartão e ela não explicou o porquê com uma pergunta: aviso honesto.
                if (!propostasDoTurno.length && (!insistencia || prometeuCartao(insistencia) || !terminaEmPergunta(insistencia))) {
                    resposta = `${resposta}\n\n${avisoSemCartao(errosCriacao)}`;
                }
            } else if (!propostasDoTurno.length && temCriacao && prometeuCartao(resposta)) {
                // Uma propor_* recusou de propósito (permissão, já enviado…) e ela ainda falou como se o cartão existisse.
                resposta = `${resposta}\n\n${avisoSemCartao(errosCriacao)}`;
            }
            setHistorico(prev => [
                ...semOsSubstituidos(prev),
                { role: 'ai', texto: resposta, persona, ...(propostasDoTurno.length ? { propostas: propostasDoTurno } : {}) },
            ]);
            // ⚡ Protocolo total: o que quem fala pode aplicar entra sozinho (o efeito abaixo aplica quando o histórico atualizar).
            propostasParaAutoAplicar(propostasDoTurno, { meuNome, isMestre, nickLogin: nickDaConta(), protocoloTotal: preferencias.protocoloTotal })
                .forEach(id => autoAplicarRef.current.add(id));
            falaGradual?.terminar(resposta);
            // 🔔 Com o app em segundo plano (outra aba, outro app no celular), avisa que a resposta chegou.
            notificar({ titulo: `${dadosDaPersona(persona).icone} ${dadosDaPersona(persona).nome} respondeu`, corpo: resumirParaNotificacao(resposta), tag: 'sexta-resposta', preferencia: 'notificarSexta' });
            return true;
        } catch (err) {
            // ⚡ A IA não atendeu e nada apareceu ainda: o app responde com o que sabe, sem erro técnico (core/sextaLocalRespostas.js).
            const semCota = Number(err?.status) === 429;
            const pausa = cotaVoltaEm(sextaFeiraConfig?.chaveGemini);
            const semResposta = (iaNaoAtendeu(err) || semCota) && !String(err?.textoParcial || '').trim();
            const socorro = semResposta && socorroLocal && !(semCota && jaMexeu) ? await socorroLocal().catch(() => null) : null;
            // O que já foi falado fica; fecha a fala para o modo conversa saber que acabou.
            falaGradual?.terminar(socorro ? (socorro.fala || socorro.texto) : '');
            // A resposta falhou: o rascunho que ela começou a escrever na ficha sai junto.
            const loja = useStore.getState();
            [...rascunhosDoTurno].forEach((id) => {
                if (typeof loja.removerRascunhoSexta === 'function') loja.removerRascunhoSexta(id);
                else if (loja.rascunhoSexta && loja.rascunhoSexta.id === id) loja.setRascunhoSexta?.(null);
            });
            console.error('[Sexta-Feira]', err);
            // ✂️ A conexão caiu com parte da resposta na tela (services/sextaFeiraIA.js já tentou retomar): o que chegou fica na
            // conversa, marcado como cortado, e o ↻ Tentar de novo do erro logo abaixo refaz a resposta inteira.
            const parcial = String(err?.textoParcial || '').trim();
            if (socorro) {
                setHistorico(prev => [...socorro.limparHistorico(prev), socorro.mensagem]);
                return true;
            }
            if (semResposta) {
                const tom = tomDaSexta({ meuNome, isMestre });
                // 💡 Não soube responder sozinha: guarda a frase (para aprender depois) e oferece o que lembra o que foi escrito.
                const criacao = pareceCriacao(msgUsuario);
                if (!criacao) anotarNaoEntendi(msgUsuario);
                const opcoes = criacao ? [] : sugerirLocal(msgUsuario, contextoLocal(preferencias.mesa, isMestre, historicoBase));
                setHistorico(prev => [...prev, { role: 'erro', tipo: 'sem-resposta', texto: respostaSemIA({ motivo: semCota ? 'cota' : 'semResposta', volta: pausa ? quandoVolta(pausa) : '', motivoDaFalha: motivoDaFalha(err), jaMexeu, criacao, tom, persona, sugestoes: opcoes.length > 0 }), ...(opcoes.length ? { opcoes } : {}) }]);
                return false;
            }
            setHistorico(prev => [
                ...prev,
                ...(parcial ? [{ role: 'ai', texto: `${parcial}\n\n✂️ (A conexão caiu e a resposta parou aqui.)`, persona, cortada: true }] : []),
                { role: 'erro', texto: jaMexeu ? `${semCota ? 'A cota gratuita do Gemini acabou' : 'A IA parou'} no meio da resposta. Eu já tinha mexido em algo na mesa: confira antes de tocar em ↻, para não repetir.` : `${err?.message || 'Erro ao contactar a IA.'}${parcial ? ' O que chegou ficou acima; ↻ Tentar de novo refaz a resposta inteira.' : ''}` },
            ]);
            return false;
        } finally {
            setRespostaParcial(null);
            setPropostasParciais([]);
            setProgressoSexta(null);
            setCarregando(false);
        }
    }, [podeVerFuturo, capitulosPresente, capitulosFuturo, loreFoco, arcoAtivoObj, capituloAtivoObj, preferencias, meuNome, isMestre, mesaId, alvosMencao, sextaFeiraConfig, dialogos, navegarPelaSexta, podeVerTela, referenciaComCache, persona, carregarRegistroMesa, iaConfigurada, avisarSemChave, alternarPreferencia]);

    // 🔑 Leva até a ⚙️ Config da Sexta: nesta aba é só trocar a sub-aba; na gaveta, abre a aba Oráculo já na Config.
    const sextaSubAbaPedida = useStore(s => s.sextaSubAbaPedida);
    const pedirSubAbaSexta = useStore(s => s.pedirSubAbaSexta);
    const setAbaAtivaSexta = useStore(s => s.setAbaAtiva);
    const setGavetaSexta = useStore(s => s.setSextaGavetaAberta);
    const abrirConfigDaChave = useCallback(() => {
        if (local !== 'gaveta') { setSubAba('config'); return; }
        pedirSubAbaSexta('config');
        setGavetaSexta(false);
        setAbaAtivaSexta('aba-oraculo');
    }, [local, pedirSubAbaSexta, setGavetaSexta, setAbaAtivaSexta]);
    useEffect(() => {
        if (local === 'gaveta' || !sextaSubAbaPedida) return;
        setSubAba(sextaSubAbaPedida);
        pedirSubAbaSexta(null);
    }, [local, sextaSubAbaPedida, pedirSubAbaSexta]);

    // ⚡ O app sabe responder isto sem a IA? (sem chave: decide entre responder e mostrar o aviso da 🔑; services/chamadaSexta.js usa na voz)
    const respondeSemIA = useCallback((texto) => {
        if (preferencias.soLocal) return !!String(texto || '').trim();
        if (pedidoDeAvisos(texto) || pedidoSobreIA(texto)) return true;
        if (preferencias.mesa && ((comandoPendente(historico) && respostaDaConfirmacao(texto) !== null) || entenderComando(texto, contextoComando(true)))) return true;
        const pendente = criacaoPendente(historico);
        if (pendente && (isMestre || pendente.tipo !== 'npc')) return true;
        if (ehCriacaoColada(texto) || comecarCriacao(texto, { semIA: true, ficha: preferencias.mesa ? useStore.getState().minhaFicha : null })) return true;
        if (isMestre && pedidoDeTierList(texto)) return true;
        if (isMestre && (ajusteDoNpc(texto, historico) || ehNpcColado(texto) || comecarNpc(texto, { semIA: true }))) return true;
        if (ajusteLocal(texto, { historico, semIA: true, ficha: preferencias.mesa ? useStore.getState().minhaFicha : null })) return true;
        const plano = entenderLocal(texto, { ...contextoLocal(preferencias.mesa, isMestre, historico), semIA: true });
        return !!plano && (plano.id !== 'conversa' || !!plano.naHora);
    }, [preferencias.soLocal, preferencias.mesa, isMestre, historico]);

    // Envia o que está digitado (com anexo), ou `textoDireto` (atalhos, 🎤) sem mexer no campo.
    // `opcoes.porVoz`: a pergunta veio do microfone, então a resposta também é falada.
    const enviarMensagem = useCallback(async (textoDireto, opcoes) => {
        const direto = typeof textoDireto === 'string';
        const textoDigitado = (direto ? textoDireto : mensagem).trim();
        const textoAnexo = direto ? '' : arquivoTexto;
        const nomeAnexo = direto ? '' : nomeArquivo;
        // 👁️ A foto vale para a próxima mensagem, digitada ou falada pelo 🎤.
        const comTela = podeVerTela && verTela;
        if ((!textoDigitado && !textoAnexo && !comTela) || carregando) return;
        // ↻ "tente novamente" depois de uma resposta que falhou é o botão, não uma pergunta nova.
        if (!textoAnexo && !comTela && pedeDeNovo(textoDigitado) && ultimaFalhou(historico)) {
            if (!direto) setMensagem('');
            return refazerPedidoRef.current({ porVoz: !!opcoes?.porVoz });
        }
        // Sem chave, ⚡ o que é do sistema ainda é respondido (processarEnvio); o resto (anexo, foto, conversa) precisa da IA.
        if (!iaConfigurada && (textoAnexo || comTela || !respondeSemIA(textoDigitado))) { avisarSemChave(); return; }
        // ⚡ Só local: anexo e foto da tela são com a IA. O anexo fica no campo, para a pessoa decidir.
        if (preferencias.soLocal && (textoAnexo || comTela)) {
            setHistorico(prev => [...prev, ...(direto ? [{ role: 'user', texto: textoDigitado }] : []), { role: 'ai', persona, local: 'acao', texto: 'Ler anexo e olhar a tela é com a IA. Desligue o **⚡ Só local** nas Fontes e mande de novo.' }]);
            return;
        }
        const msgUsuario = textoDigitado || (comTela && !textoAnexo ? 'O que você vê na minha tela?' : '');

        if (!direto) { setMensagem(''); setArquivoTexto(''); setNomeArquivo(''); }
        if (comTela) setVerTela(false);

        // A ficha colada é grande: na conversa fica só um aviso (o texto inteiro segue em msgUsuario).
        const colando = textoAnexo ? null : criacaoPendente(historico)?.etapa === 'colar' && msgUsuario.length > 400 && msgUsuario.includes('{') ? criacaoPendente(historico).tipo : null;
        const colado = textoAnexo ? '' : isMestre && (ehNpcColado(msgUsuario) || colando === 'npc') ? TEXTO_NPC_COLADO : ehCriacaoColada(msgUsuario) || (colando && colando !== 'npc') ? TEXTO_CRIACAO_COLADA : '';
        const comArquivo = colado || (nomeAnexo ? `${msgUsuario || 'Analise o documento anexado.'}\n📄 [Arquivo: ${nomeAnexo}]` : msgUsuario);
        const displayMsg = comTela ? `${comArquivo}\n${MARCA_TELA}` : comArquivo;
        ultimoPedidoRef.current = { displayMsg, msgUsuario, textoAnexo, nomeAnexo, comTela };
        // Histórico ANTES desta mensagem: vai junto pro Gemini como memória da conversa.
        const historicoBase = historico;
        setHistorico(prev => [...prev, { role: 'user', texto: displayMsg }]);
        // Devolve se a Sexta-Feira respondeu (a chamada 📞 desliga quando a IA falha: services/chamadaSexta.js).
        return processarEnvio({ msgUsuario, textoAnexo, nomeAnexo, historicoBase, falarResposta: !!opcoes?.porVoz, comTela });
    }, [mensagem, arquivoTexto, nomeArquivo, carregando, iaConfigurada, avisarSemChave, historico, processarEnvio, podeVerTela, verTela, respondeSemIA, preferencias.soLocal, persona, isMestre]);

    // 📝 RESUMO DE SESSÃO (só Mestre): junta o feed de combate e as falas transcritas do período,
    // pede à Sexta-Feira uma crônica e sugere onde guardar nos Registros (o Mestre confirma no
    // seletor "Destino" da própria resposta).
    const resumirSessao = useCallback(async (periodo = 'hoje') => {
        if (!isMestre || carregando) return;
        if (!iaConfigurada) {
            avisarSemChave();
            return;
        }
        if (preferencias.soLocal) {
            setHistorico(prev => [...prev, { role: 'ai', persona, local: 'acao', texto: 'O resumo da sessão é escrito pela IA. Desligue o **⚡ Só local** nas Fontes para eu resumir.' }]);
            return;
        }
        const rotulo = PERIODOS_RESUMO[periodo] || PERIODOS_RESUMO.hoje;
        setHistorico(prev => [...prev, { role: 'user', tipo: 'pedidoResumo', periodo, texto: `📝 Resumir a sessão ${rotulo}` }]);
        setCarregando(true);
        setProgressoSexta(progressoInicial('resumo'));
        try {
            let desde = periodo === '6h' ? Date.now() - 6 * 3600000 : inicioDoDia();
            if (periodo === 'ultimo') desde = (await lerUltimoResumoEm(mesaId)) || inicioDoDia();
            const [eventosFeed, transcricoes] = await Promise.all([
                carregarEventosFeedDesde(mesaId, desde),
                carregarTranscricoesDesde(mesaId, desde),
            ]);
            const sessao = montarLinhasSessao({ eventosFeed, transcricoes });
            if (sessao.total === 0) {
                setHistorico(prev => [...prev, { role: 'erro', texto: 'Não há eventos de combate nem falas transcritas nesse período para resumir.' }]);
                return;
            }
            conferirCota(sextaFeiraConfig.chaveGemini);
            const destinos = listarDestinosRegistros(capitulosPresente);
            const desdeTexto = `desde ${new Date(desde).toLocaleString('pt-BR')}, ${sessao.total} registro(s)`;
            const resposta = await chamarGemini({
                chave: sextaFeiraConfig.chaveGemini,
                modelo: sextaFeiraConfig.modelo || MODELO_GEMINI_PADRAO,
                systemInstruction: montarInstrucaoSistema({ contextoFicha: `Quem pede: ${meuNome} (Mestre)`, lore: '', memoria: montarTextoMemoria(sextaFeiraMemoria, true), persona }),
                contents: [{ role: 'user', parts: [{ text: montarPedidoResumo({ linhasSessao: sessao.texto, destinos, desdeTexto }) }] }],
            });
            const { texto, destino } = extrairDestinoSugerido(resposta, destinos);
            setHistorico(prev => [...prev, { role: 'ai', tipo: 'resumo', texto, persona, ...(destino ? { destinoSugerido: destino } : {}) }]);
            Promise.resolve(gravarUltimoResumoEm(mesaId, Date.now())).catch(() => {});
        } catch (err) {
            console.error('[Sexta-Feira] resumo de sessão', err);
            setHistorico(prev => [...prev, { role: 'erro', texto: err?.message || 'Não foi possível resumir a sessão.' }]);
        } finally {
            setProgressoSexta(null);
            setCarregando(false);
        }
    }, [isMestre, carregando, iaConfigurada, mesaId, capitulosPresente, sextaFeiraConfig, meuNome, sextaFeiraMemoria, persona, avisarSemChave, preferencias.soLocal]);

    // 💬 O botão de um aviso (components/ia/AvisosSextaLista.jsx) abre esta conversa e manda o texto por ela. Pedido velho não é enviado.
    const pedidoDoAviso = useStore(s => s.sextaPedido);
    const naAbaDaSexta = useStore(s => s.abaAtiva === 'aba-oraculo');
    const limparPedidoSexta = useStore(s => s.limparPedidoSexta);
    useEffect(() => {
        const aVista = local === 'gaveta' ? gavetaAberta : naAbaDaSexta;
        if (!pedidoDoAviso || !aVista || carregando || chatPronto !== `${mesaId}|${meuNome}`) return;
        // No meio de uma criação guiada uma ordem viraria resposta dela: espera terminar (e vence, se demorar). Pergunta ela sabe separar.
        if (!pedidoDoAviso.texto.endsWith('?') && criacaoPendente(historico) && Date.now() - pedidoDoAviso.em < VALIDADE_PEDIDO_MS) return;
        limparPedidoSexta();
        if (Date.now() - pedidoDoAviso.em < VALIDADE_PEDIDO_MS) enviarMensagem(pedidoDoAviso.texto);
    }, [pedidoDoAviso, naAbaDaSexta, gavetaAberta, local, carregando, chatPronto, mesaId, meuNome, historico, limparPedidoSexta, enviarMensagem]);

    // ↻ TENTAR DE NOVO: refaz o último pedido (depois de um erro), sem repetir a mensagem na conversa.
    // `opcoes.forcarIA`: a pessoa quer a IA no lugar da resposta local (🧠 Perguntar à IA).
    const refazerPedido = useCallback(async ({ forcarIA = false, porVoz = false } = {}) => {
        if (carregando) return;
        if (!iaConfigurada) { avisarSemChave(); return; }
        let idx = historico.length - 1;
        // Um "tente novamente" que virou mensagem logo depois de um erro não é o pedido: volta até a pergunta de verdade. Se a resposta antes dele
        // deu certo, ele é uma pergunta normal: refazer a anterior repetiria o que já foi feito.
        const depoisDeErro = (i) => { let j = i - 1; while (j >= 0 && historico[j].tipo === 'recado') j--; return j >= 0 && historico[j].role === 'erro'; };
        while (idx >= 0 && (historico[idx].role !== 'user' || (pedeDeNovo(historico[idx].texto) && depoisDeErro(idx)))) idx--;
        if (idx < 0) return;
        const pedidoMsg = historico[idx];
        if (pedidoMsg.tipo === 'pedidoResumo') {
            // resumirSessao adiciona o próprio pedido de novo.
            setHistorico([...historico.slice(0, idx), ...recadosDepois(historico, idx)]);
            await resumirSessao(pedidoMsg.periodo);
            return;
        }
        const ultimo = ultimoPedidoRef.current;
        const pedido = ultimo && ultimo.displayMsg === pedidoMsg.texto
            ? ultimo
            : {
                msgUsuario: String(pedidoMsg.texto).replace(`\n${MARCA_TELA}`, '').replace(/\n📄 \[Arquivo: [^\]]*\]$/, ''),
                textoAnexo: '', nomeAnexo: '', comTela: String(pedidoMsg.texto).endsWith(MARCA_TELA),
            };
        const recadosGuardados = recadosDepois(historico, idx);
        setHistorico([...historico.slice(0, idx), ...recadosGuardados, pedidoMsg]);
        return processarEnvio({ ...pedido, forcarIA, falarResposta: porVoz, historicoBase: [...historico.slice(0, idx), ...recadosGuardados] });
    }, [carregando, iaConfigurada, avisarSemChave, historico, resumirSessao, processarEnvio]);
    refazerPedidoRef.current = refazerPedido;
    const tentarDeNovo = useCallback(() => refazerPedido(), [refazerPedido]);
    const perguntarAIA = useCallback(() => {
        // A resposta local não serviu: a frase também entra na lista do que ela precisa aprender.
        const pergunta = [...historico].reverse().find(m => m && m.role === 'user');
        if (pergunta) anotarNaoEntendi(pergunta.texto);
        // Sem cota: a resposta que já está na tela fica, e ela diz quando dá.
        const ate = cotaVoltaEm(sextaFeiraConfig?.chaveGemini);
        if (ate) { setHistorico(prev => [...prev, { role: 'ai', persona, local: 'acao', texto: `⏳ A cota grátis da IA acabou. Volta **${quandoVolta(ate)}**. Até lá fica a minha resposta aí em cima.` }]); return undefined; }
        return refazerPedido({ forcarIA: true });
    }, [refazerPedido, historico, sextaFeiraConfig, persona]);

    // 🛠️ CRIAÇÃO COM CONFIRMAÇÃO (core/sextaFeiraCriacao.js): as propostas ficam na própria resposta
    // (msg.propostas) com um estado: nova -> aplicada (Mestre) | enviada (jogador, aguarda o Mestre)
    // | descartada. O Mestre aprova/recusa os pedidos dos jogadores pela fila `sextaFeiraPendentes`.
    const atualizarProposta = useCallback((msgIdx, propostaId, patch) => {
        setHistorico(prev => prev.map((m, i) => (i !== msgIdx || !Array.isArray(m.propostas) ? m : {
            ...m, propostas: m.propostas.map(p => (p.id === propostaId ? { ...p, ...patch } : p)),
        })));
    }, []);

    // Pedidos de jogadores (gravar, validar, aprovar, recusar): hooks/usePedidosCriacao.js, o mesmo
    // usado pelas notificações da aba do Mestre.
    const { gravarNaFicha, editarNaFicha, removerDaFichaGravada, aprovarPendente, recusarPendente } = usePedidosCriacao(dialogos);

    // Grava de fato uma criação já validada (usado pelo Mestre, direto ou ao aprovar um pedido).
    const gravarCriacao = useCallback(async ({ tipo, objeto, alvo, quantidade, cenaId: cenaProposta, foco: focoProposta, capituloId: capituloProposta }) => {
        if (tipo === 'poder' || tipo === 'magia' || tipo === 'item' || tipo === 'combo' || tipo === 'followup') {
            return gravarNaFicha({ tipo, objeto, alvo });
        }
        // 👹 NPC (core/npcSexta.js): a ficha inteira entra na mesa (só o Mestre). Nome repetido pergunta antes de sobrescrever.
        if (tipo === 'npc') {
            if (!isMestre) throw new Error('Só o Mestre cria NPCs na mesa.');
            if (!db || !mesaId) throw new Error('Sem conexão com a mesa.');
            const chave = sanitizarNome(objeto?.nome || '');
            if (!chave) throw new Error('O NPC está sem nome.');
            if ((useStore.getState().personagens || {})[chave]) {
                const sobrescrever = await dialogos.confirmar({
                    titulo: '⚠️ Personagem já existe',
                    mensagem: `Já existe "${chave}" na mesa. Sobrescrever a ficha dele com a do NPC da Sexta-Feira?`,
                    textoConfirmar: 'Sobrescrever', perigo: true,
                });
                if (!sobrescrever) throw new Error('criação cancelada');
            }
            const agora = Date.now();
            await set(ref(db, `mesas/${mesaId}/personagens/${chave}`), montarFichaNpc(objeto, fichaPadrao, agora));
            return { npc: chave, dataCriacao: agora };
        }
        if (tipo === 'tierlist') {
            const foco = focoProposta || loreFoco;
            const setCaps = foco === 'presente' ? setCapitulosPresente : setCapitulosFuturo;
            const capId = capituloProposta ?? (foco === 'presente' ? capituloAtivoId : capFuturoAtivoId);
            const listaCaps = foco === 'presente' ? useStore.getState().loreCapitulosPresente : useStore.getState().loreCapitulosFuturo;
            if (!listaCaps.some(c => c.id === capId)) throw new Error('O capítulo desta Tier List não existe mais.');
            const avatarDe = (nome) => poolPersonagens.find(p => p.nome === nome)?.avatar || '';
            setCaps(prev => prev.map((c) => {
                if (c.id !== capId) return c;
                let tier = Array.isArray(c.tierList) ? [...c.tierList] : [];
                (objeto.ranks || []).forEach(({ nome, rank }) => {
                    const existente = tier.find(t => t.nome === nome);
                    tier = tier.filter(t => t.nome !== nome);
                    tier.push({ ...(existente || {}), nome, avatar: existente?.avatar || avatarDe(nome), rank });
                });
                return { ...c, tierList: tier };
            }));
            return;
        }
        throw new Error('Tipo de criação desconhecido.');
    }, [gravarNaFicha, loreFoco, capituloAtivoId, capFuturoAtivoId, poolPersonagens, isMestre, mesaId, dialogos]);

    // 📚 Cartão do Grimório Supremo (core/supremoSexta.js): cria ou edita um modelo, lendo o Registro de novo na hora.
    // Devolve o `gravado` do cartão ({ supremo, modeloId, criadoEm? , edicao? }) ou false (o modelo editado sumiu).
    const gravarNoSupremo = useCallback(async (proposta, { desfazer = false } = {}) => {
        if (!isMestre) throw new Error('só o Mestre mexe no Grimório Supremo');
        const { modelos } = await carregarRegistroMesa({ fresco: true });
        if (proposta.edicao) {
            const r = planejarEdicaoNoSupremo({ campo: proposta.edicao.campo, id: proposta.edicao.id, valores: desfazer ? proposta.edicao.antes : proposta.edicao.depois, chaves: proposta.edicao.chaves, modelos });
            if (!r) return false;
            if (!r.ok) throw new Error(r.erro);
            if (!(await salvarModelo(r.modelo))) throw new Error('o servidor recusou gravar o modelo');
            registroCacheRef.current.em = 0;
            return { supremo: true, edicao: true, modeloId: r.modelo.id };
        }
        const r = planejarCriacaoNoSupremo({ tipo: proposta.tipo, objeto: proposta.objeto, modelos });
        if (!r.ok) throw new Error(r.erro);
        if (!(await salvarModelo(r.modelo))) throw new Error('o servidor recusou gravar o modelo');
        registroCacheRef.current.em = 0;
        return { supremo: true, modeloId: r.modelo.id, criadoEm: r.modelo.criadoEm };
    }, [isMestre, carregarRegistroMesa]);

    // Propostas sendo aplicadas agora: impede gravar duas vezes (duplo clique / chamadas paralelas),
    // já que o estado 'aplicada' só chega ao histórico depois da gravação.
    const aplicandoRef = useRef(new Set());
    // 📦 "Aprovar todos" rodando (aprovarTodasPropostas) e o último lugar da ficha para ir quando terminar.
    const aprovandoTodasRef = useRef(false);
    const ultimoDestinoRef = useRef(null);
    const aplicarProposta = useCallback(async (msgIdx, propostaId) => {
        // Lê o histórico ATUAL (o clique pode ter sido há 1,4 s, durante a animação de montagem): cartão já ajustado/descartado não grava.
        const proposta = historicoRef.current[msgIdx]?.propostas?.find(p => p.id === propostaId);
        if (!podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin: nickDaConta() }) || proposta.estado !== 'nova' || aplicandoRef.current.has(propostaId)) return false;
        aplicandoRef.current.add(propostaId);
        try {
            // ✏️ Edição de algo que já existe (core/edicaoSexta.js): só os campos que mudam, por cima do item atual.
            const noSupremo = proposta.destino === 'supremo';
            const gravado = noSupremo
                ? await gravarNoSupremo(proposta)
                : proposta.edicao
                ? await editarNaFicha({ campo: proposta.edicao.campo, id: proposta.edicao.id, alvo: proposta.alvo, valores: proposta.edicao.depois, chaves: proposta.edicao.chaves, filhas: proposta.edicao.filhas || null })
                : await gravarCriacao(proposta);
            if (proposta.edicao && !gravado) throw new Error(`"${proposta.edicao.nome || 'o item'}" não está mais ${noSupremo ? 'no Grimório Supremo' : 'na ficha'}`);
            // 🛠️ Na ficha: guarda onde ficou, para o ↩️ Desfazer do cartão.
            atualizarProposta(msgIdx, propostaId, { estado: 'aplicada', ...(gravado && (gravado.campo || gravado.npc || gravado.supremo) ? { gravado } : {}) });
            // 🛠️ Na MINHA ficha: o app vai sozinho até onde ficou e o item pisca (core/destaqueSexta.js).
            // Na aba Oráculo a conversa passa para a gaveta (navegarPelaSexta), para o cartão montado não se perder.
            const destino = gravado && gravado.propria ? destinoDoDestaque(gravado.campo) : null;
            // Durante o "Aprovar todos" a ida até a ficha fica para o fim (na aba Oráculo ela troca a conversa de lugar).
            if (destino && aprovandoTodasRef.current) ultimoDestinoRef.current = { ...destino, destaque: { campo: gravado.campo, id: gravado.id } };
            else if (destino) navegarPelaSexta({ ...destino, destaque: { campo: gravado.campo, id: gravado.id } });
            dialogos.avisar(gravado && gravado.supremo
                ? `📚 ${proposta.objeto?.nome || 'Modelo'} ${proposta.edicao ? 'editado' : 'gravado'} no Grimório Supremo (Lore do Mundo).`
                : gravado && gravado.npc
                ? `👹 ${proposta.objeto?.nome || 'NPC'} criado na mesa (Visor de Entidades e Gaveta de Tokens).`
                : proposta.edicao
                ? `✏️ ${proposta.objeto?.nome || 'Item'} editado na ficha${proposta.alvo ? ` de ${proposta.alvo}` : ''}.`
                : `✅ ${proposta.objeto?.nome || 'Tier List'} ${gravado && gravado.campo ? `montado na ficha${Array.isArray(gravado.ids) && gravado.ids.length > 1 ? ` com ${gravado.ids.length - 1} habilidade(s) de dentro (dentro do cartão dele, na seção 🧩 Habilidades)` : ''}` : 'aplicado'}${proposta.alvo ? ` de ${proposta.alvo}` : ''}.`);
            return true;
        } catch (err) {
            dialogos.avisar(`Não foi possível aplicar: ${err?.message || 'erro desconhecido'}.`, 'erro');
            return false;
        } finally {
            aplicandoRef.current.delete(propostaId);
        }
    }, [isMestre, meuNome, gravarCriacao, editarNaFicha, atualizarProposta, dialogos, navegarPelaSexta, gravarNoSupremo]);

    // ⚡ Protocolo total: aplica os cartões marcados na resposta que acabou de chegar (um de cada vez, na ordem).
    useEffect(() => {
        if (!autoAplicarRef.current.size) return;
        // Só tira da fila o cartão que já está no histórico (se o histórico ainda não chegou, tenta na próxima mudança).
        const prontos = [...autoAplicarRef.current].map(id => ({ id, msgIdx: historicoRef.current.findIndex(m => Array.isArray(m?.propostas) && m.propostas.some(p => p.id === id)) }))
            .filter(x => x.msgIdx >= 0);
        if (!prontos.length) return;
        prontos.forEach(x => autoAplicarRef.current.delete(x.id));
        // 🗑️ Um Descartar pedido pelo rascunho (store.acaoRascunhoSexta) vale mais que o Protocolo total.
        const descartePendente = (id) => { const a = useStore.getState().acaoRascunhoSexta; return !!(a && a.id === id && a.acao === 'descartar'); };
        (async () => {
            // Vários cartões (lote): a ida até a ficha fica para o fim, como no "Aprovar todos".
            const emLote = prontos.length > 1 && !aprovandoTodasRef.current;
            if (emLote) { aprovandoTodasRef.current = true; ultimoDestinoRef.current = null; }
            try {
                for (const { id, msgIdx } of prontos) { if (!descartePendente(id)) await aplicarProposta(msgIdx, id); }
            } finally {
                if (emLote) {
                    aprovandoTodasRef.current = false;
                    const destino = ultimoDestinoRef.current;
                    ultimoDestinoRef.current = null;
                    if (destino) navegarPelaSexta(destino);
                }
            }
        })();
    }, [historico, aplicarProposta, navegarPelaSexta]);

    // Pedidos sendo enviados agora: o botão do cartão e o do rascunho não mandam o mesmo pedido duas vezes.
    const enviandoRef = useRef(new Set());
    const enviarPropostaParaAprovacao = useCallback(async (msgIdx, propostaId) => {
        const proposta = historicoRef.current[msgIdx]?.propostas?.find(p => p.id === propostaId);
        if (!proposta || proposta.estado !== 'nova' || !mesaId || enviandoRef.current.has(propostaId)) return false;
        if (!TIPOS_PEDIDO_JOGADOR.includes(proposta.tipo)) return false;
        // 📚 Cartão do Grimório Supremo não vira pedido de ficha (só o Mestre aplica direto).
        if (proposta.destino === 'supremo') return false;
        enviandoRef.current.add(propostaId);
        try {
            await enviarPendente(mesaId, { tipo: proposta.tipo, alvo: proposta.alvo, objeto: proposta.objeto, avisos: proposta.avisos, solicitante: meuNome, edicao: proposta.edicao || null });
            atualizarProposta(msgIdx, propostaId, { estado: 'enviada' });
            dialogos.avisar('📨 Enviado para o Mestre aprovar.');
            return true;
        } catch (err) {
            dialogos.avisar(`Não foi possível enviar: ${err?.message || 'erro desconhecido'}.`, 'erro');
            return false;
        } finally {
            enviandoRef.current.delete(propostaId);
        }
    }, [mesaId, meuNome, atualizarProposta, dialogos]);

    // ↩️ Desfaz uma criação montada na ficha: tira o item (pelo id) e o cartão volta a ficar aberto, para ajustar e montar de novo.
    const desfazerProposta = useCallback(async (msgIdx, propostaId) => {
        const proposta = historicoRef.current[msgIdx]?.propostas?.find(p => p.id === propostaId);
        if (!podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin: nickDaConta() }) || proposta.estado !== 'aplicada' || !proposta.gravado) return false;
        const ehEdicao = !!(proposta.gravado.edicao && proposta.edicao);
        // 📚 Grimório Supremo: a edição volta ao "antes"; a criação apaga o modelo, se ainda for o que este cartão gravou.
        if (proposta.gravado.supremo) {
            const nomeModelo = proposta.edicao?.nome || proposta.objeto?.nome || 'o modelo';
            const confirmou = await dialogos.confirmar({
                titulo: '↩️ Desfazer no Grimório Supremo?',
                mensagem: ehEdicao
                    ? `Devolve "${nomeModelo}" no Grimório Supremo ao que era antes da edição, nos campos que a edição mudou.`
                    : `Tira o modelo "${nomeModelo}" do Grimório Supremo (quem já recebeu uma cópia continua com a dela).`,
                textoConfirmar: 'Desfazer', perigo: !ehEdicao,
            });
            if (!confirmou) return false;
            try {
                if (ehEdicao) {
                    const voltou = await gravarNoSupremo(proposta, { desfazer: true });
                    atualizarProposta(msgIdx, propostaId, { estado: 'nova', gravado: null });
                    dialogos.avisar(voltou ? `↩️ ${nomeModelo} voltou a ser como era no Grimório Supremo.` : `"${nomeModelo}" já não estava no Grimório Supremo: o cartão voltou a ficar aberto.`);
                    return true;
                }
                const { modelos } = await carregarRegistroMesa({ fresco: true });
                const aindaEle = podeApagarModeloCriado(modelos, proposta.gravado);
                if (aindaEle && !(await removerModelo(proposta.gravado.modeloId))) throw new Error('o servidor recusou apagar o modelo');
                registroCacheRef.current.em = 0;
                atualizarProposta(msgIdx, propostaId, { estado: 'nova', gravado: null });
                dialogos.avisar(aindaEle ? `↩️ ${nomeModelo} saiu do Grimório Supremo.` : `"${nomeModelo}" já não era o modelo gravado por este cartão: nada foi apagado e o cartão voltou a ficar aberto.`);
                return true;
            } catch (err) {
                dialogos.avisar(`Não foi possível desfazer: ${err?.message || 'erro desconhecido'}.`, 'erro');
                return false;
            }
        }
        // 👹 NPC: apaga a ficha da mesa, mas só se ainda for a que este cartão criou (mesmo carimbo de criação).
        if (proposta.gravado.npc) {
            const chave = proposta.gravado.npc;
            const confirmou = await dialogos.confirmar({
                titulo: '↩️ Apagar o NPC da mesa?',
                mensagem: `Apaga a ficha de "${chave}" da mesa, inclusive o que tiver sido mexido nela depois de criada.`,
                textoConfirmar: 'Apagar', perigo: true,
            });
            if (!confirmou) return false;
            try {
                const caminho = ref(db, `mesas/${mesaId}/personagens/${chave}`);
                const atual = await get(caminho);
                const aindaEla = atual.exists() && Number(atual.val()?.dataCriacao) === Number(proposta.gravado.dataCriacao);
                if (aindaEla) await set(caminho, null);
                atualizarProposta(msgIdx, propostaId, { estado: 'nova', gravado: null });
                dialogos.avisar(aindaEla ? `↩️ ${chave} apagado da mesa.` : `"${chave}" já não era a ficha criada por este cartão: nada foi apagado e o cartão voltou a ficar aberto.`);
                return true;
            } catch (err) {
                dialogos.avisar(`Não foi possível desfazer: ${err?.message || 'erro desconhecido'}.`, 'erro');
                return false;
            }
        }
        const ok = await dialogos.confirmar({
            titulo: '↩️ Desfazer na ficha?',
            mensagem: ehEdicao
                ? `Devolve "${proposta.edicao.nome || 'o item'}" ao que era antes da edição${proposta.alvo ? ` (ficha de ${proposta.alvo})` : ''}, nos campos que a edição mudou${proposta.edicao.filhas ? ', e as habilidades de dentro dele voltam como estavam' : ''}.`
                : `Tira "${proposta.objeto?.nome || 'a criação'}"${Array.isArray(proposta.gravado.ids) && proposta.gravado.ids.length > 1 ? ` e as ${proposta.gravado.ids.length - 1} habilidade(s) que nasceram dele` : ''} da ficha${proposta.alvo ? ` de ${proposta.alvo}` : ''}, inclusive o que tiver sido mexido nela depois de montada.`,
            textoConfirmar: 'Desfazer',
        });
        if (!ok) return false;
        try {
            const removido = ehEdicao
                ? await editarNaFicha({ campo: proposta.edicao.campo, id: proposta.edicao.id, alvo: proposta.alvo, valores: proposta.edicao.antes, chaves: proposta.edicao.chaves, filhas: proposta.edicao.filhas || null, desfazer: true })
                : await removerDaFichaGravada(proposta.gravado);
            if (removido === false) {
                atualizarProposta(msgIdx, propostaId, { estado: 'nova', gravado: null });
                dialogos.avisar(`"${proposta.objeto?.nome || 'A criação'}" já não estava na ficha: o cartão voltou a ficar aberto.`);
                return true;
            }
            atualizarProposta(msgIdx, propostaId, { estado: 'nova', gravado: null });
            dialogos.avisar(`↩️ ${proposta.objeto?.nome || 'Criação'} desfeito: a ficha voltou a ser como era.`);
            return true;
        } catch (err) {
            dialogos.avisar(`Não foi possível desfazer: ${err?.message || 'erro desconhecido'}.`, 'erro');
            return false;
        }
    }, [isMestre, meuNome, mesaId, removerDaFichaGravada, editarNaFicha, atualizarProposta, dialogos, gravarNoSupremo, carregarRegistroMesa]);

    // 📝 Tira do cartão aberto uma regra que não virou mecânica (ela sairia como nota de texto no Grimório).
    const tirarRegraDaProposta = useCallback((msgIdx, propostaId, regra) => {
        const proposta = historicoRef.current[msgIdx]?.propostas?.find(p => p.id === propostaId);
        if (!proposta || proposta.estado !== 'nova' || !proposta.objeto) return;
        atualizarProposta(msgIdx, propostaId, { objeto: { ...proposta.objeto, notasIA: semARegra(proposta.objeto, regra) } });
    }, [atualizarProposta]);

    const descartarProposta = useCallback((msgIdx, propostaId) => {
        // Já está sendo montado/enviado: descartar agora deixaria o cartão "descartado" com o item na ficha.
        if (aplicandoRef.current.has(propostaId) || enviandoRef.current.has(propostaId)) {
            dialogos.avisar('Este cartão já está sendo montado ou enviado. Se não quiser, use ↩️ Desfazer quando terminar.', 'erro');
            return false;
        }
        atualizarProposta(msgIdx, propostaId, { estado: 'descartada' });
        return true;
    }, [atualizarProposta, dialogos]);

    // ✅ "Aprovar todos" de uma resposta com vários cartões (lote): cada cartão novo segue o seu caminho de sempre
    // (monta direto quando pode; senão vai para o Mestre aprovar). Um de cada vez, na ordem.
    const aprovarTodasPropostas = useCallback(async (msgIdx) => {
        if (aprovandoTodasRef.current) return 0;
        aprovandoTodasRef.current = true;
        ultimoDestinoRef.current = null;
        let feitas = 0;
        try {
            const ids = (historicoRef.current[msgIdx]?.propostas || []).filter(p => p && (p.estado || 'nova') === 'nova').map(p => p.id);
            for (const id of ids) {
                const proposta = historicoRef.current[msgIdx]?.propostas?.find(p => p.id === id);
                if (!proposta || (proposta.estado || 'nova') !== 'nova') continue;
                let ok = false;
                if (podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin: nickDaConta() })) ok = await aplicarProposta(msgIdx, id);
                else if (TIPOS_PEDIDO_JOGADOR.includes(proposta.tipo)) ok = await enviarPropostaParaAprovacao(msgIdx, id);
                if (ok !== false) feitas++;
            }
        } finally {
            aprovandoTodasRef.current = false;
            const destino = ultimoDestinoRef.current;
            ultimoDestinoRef.current = null;
            if (destino) navegarPelaSexta(destino);
        }
        return feitas;
    }, [meuNome, isMestre, aplicarProposta, enviarPropostaParaAprovacao, navegarPelaSexta]);

    // ✅ Botões do rascunho no Grimório/Arsenal (RascunhoSexta → store.acaoRascunhoSexta): o mesmo que os botões do cartão.
    // Se o cartão ainda não chegou ao histórico (resposta terminando), espera; se sumiu da conversa, o pedido é esquecido.
    const acaoRascunho = useStore(s => s.acaoRascunhoSexta);
    useEffect(() => {
        if (!acaoRascunho || acaoRascunho.rodando || aguardandoLocalRef.current) return;
        const loja = useStore.getState();
        // Pedido velho que nenhuma conversa pegou (ficou parado sem conversa aberta): é esquecido, nunca grava muito depois
        // do clique. O que ESTA conversa marcou como aguardando a resposta terminar não vence.
        if (!acaoRascunho.aguardando && Date.now() - (Number(acaoRascunho.em) || 0) > VALIDADE_ACAO_RASCUNHO_MS) { loja.setAcaoRascunhoSexta?.(null); return; }
        const msgIdx = historico.findIndex(m => Array.isArray(m?.propostas) && m.propostas.some(p => p && p.id === acaoRascunho.id));
        if (msgIdx < 0) {
            if (!carregando) loja.setAcaoRascunhoSexta?.(null);
            // A resposta ainda está chegando: o pedido espera por ela (sem prazo), preso a esta conversa.
            else if (!acaoRascunho.aguardando) loja.setAcaoRascunhoSexta?.({ ...acaoRascunho, aguardando: true });
            return;
        }
        const proposta = historico[msgIdx].propostas.find(p => p.id === acaoRascunho.id);
        if ((proposta.estado || 'nova') !== 'nova') { loja.setAcaoRascunhoSexta?.(null); return; }
        loja.setAcaoRascunhoSexta?.({ ...acaoRascunho, rodando: true });
        (async () => {
            try {
                if (acaoRascunho.acao === 'descartar') descartarProposta(msgIdx, proposta.id);
                else if (podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin: nickDaConta() })) await aplicarProposta(msgIdx, proposta.id);
                else if (TIPOS_PEDIDO_JOGADOR.includes(proposta.tipo)) await enviarPropostaParaAprovacao(msgIdx, proposta.id);
                else dialogos.avisar('Só o Mestre pode aplicar isto.', 'erro');
            } finally {
                const atual = useStore.getState().acaoRascunhoSexta;
                if (atual && atual.id === acaoRascunho.id && atual.em === acaoRascunho.em) useStore.getState().setAcaoRascunhoSexta?.(null);
            }
        })();
    }, [acaoRascunho, historico, carregando, meuNome, isMestre, descartarProposta, aplicarProposta, enviarPropostaParaAprovacao, dialogos]);
    // Esta conversa saiu de cena com um pedido esperando por ela: o pedido vai junto (nunca roda muito depois).
    useEffect(() => () => {
        const a = useStore.getState().acaoRascunhoSexta;
        if (a && a.aguardando && !a.rodando) useStore.getState().setAcaoRascunhoSexta?.(null);
    }, []);

    // 🔔 O aviso "o Mestre aprovou/recusou seu pedido" vive em components/combate/EfeitosDeFundo.jsx (aparece em qualquer aba).

    // ⚙️ Config da Sexta-Feira na mesa (só Mestre/Co-Mestre): components/ia/useConfigSextaFeira.js. Lida por hooks/useSextaFeiraMesa.js.
    const { salvarConfigSextaFeira, salvarVozAzureSexta, salvarEmprestimoSexta } = useConfigSextaFeira({ isMestre, mesaId });

    const handleKeyDown = useCallback((e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviarMensagem(); } }, [enviarMensagem]);

    // 🔐 Confiança (core/confiancaSexta.js): Mestre e Natsu = total.
    const confianca = nivelDeConfianca({ meuNome, isMestre, nickLogin: nickDaConta() });
    const podeAplicar = useCallback((proposta) => podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin: nickDaConta() }), [meuNome, isMestre]);

    const value = useMemo(() => ({
        minhaFicha, meuNome, personagens, subAba, setSubAba, mensagem, setMensagem,
        historico, setHistorico, carregando, setCarregando, chatRef, loreFoco, setLoreFoco,
        novoPersonagem, setNovoPersonagem, novoAvatar, setNovoAvatar,
        capitulosPresente, setCapitulosPresente, capituloAtivoId, setCapituloAtivoId,
        arcoAtivoIdPresente, setArcoAtivoIdPresente,
        capitulosFuturo, setCapitulosFuturo, capFuturoAtivoId, setCapFuturoAtivoId,
        arcoAtivoIdFuturo, setArcoAtivoIdFuturo,
        capituloAtivoObj, arcoAtivoObj, textoAtivo, tierListAtiva, poolPersonagens,
        moverPersonagem, handleDragStart, handleDragOver, handleDrop, adicionarCustomizado,
        adicionarCapitulo, editarTituloCapitulo, apagarCapitulo,
        adicionarArco, editarTituloArco, apagarArco, 
        atualizarTexto, salvarNoRegistro, 
        montarContextoFicha, enviarMensagem, handleKeyDown,
        arquivoTexto, nomeArquivo, setArquivoTexto, setNomeArquivo, verTela, setVerTela, podeVerTela,
        anexoCompleto, escolherPartesDoAnexo, progressoSexta, aprovarTodasPropostas, definirRaciocinio,
        fileInputRef, handleArquivoSelecionado, limparChat,
        isMestre, podeEditarRegistros, podeVerFuturo, registrosCompartilhados,
        sextaFeiraConfig, sextaFeiraConfigMesa, iaConfigurada, salvarConfigSextaFeira, salvarVozAzureSexta, salvarEmprestimoSexta,
        sextaFeiraMemoria, memorizarTexto, esquecerFato, resumirSessao,
        carregarReferencia, guardarReferencia, removerReferencia, marcarAbasReferencia, extrairTextoPDF, lerPdfComAbas, lerDocxComAbas, carregarMecanicas, apagarMecanica,
        preferencias, alternarPreferencia, respostaParcial, propostasParciais, alvosMencao, tentarDeNovo, perguntarAIA, respondeSemIA, abrirConfigDaChave, pararVoz,
        dialogos, historicoDisponivel, listarVersoesDoArcoAtivo, restaurarVersao, carregarLixeira, restaurarDaLixeira,
        sextaFeiraPendentes, aplicarProposta, desfazerProposta, tirarRegraDaProposta, enviarPropostaParaAprovacao, descartarProposta, aprovarPendente, recusarPendente,
        confianca, podeAplicar
    }), [
        minhaFicha, meuNome, personagens, subAba, mensagem, historico, carregando,
        loreFoco, novoPersonagem, novoAvatar, capitulosPresente, capituloAtivoId, arcoAtivoIdPresente,
        capitulosFuturo, capFuturoAtivoId, arcoAtivoIdFuturo, capituloAtivoObj, arcoAtivoObj, textoAtivo, tierListAtiva, poolPersonagens,
        moverPersonagem, handleDragStart, handleDragOver, handleDrop, adicionarCustomizado,
        adicionarCapitulo, editarTituloCapitulo, apagarCapitulo, adicionarArco, editarTituloArco, apagarArco,
        atualizarTexto, salvarNoRegistro,
        montarContextoFicha, enviarMensagem, handleKeyDown,
        arquivoTexto, nomeArquivo, verTela, podeVerTela, handleArquivoSelecionado, limparChat,
        anexoCompleto, escolherPartesDoAnexo, progressoSexta, aprovarTodasPropostas, definirRaciocinio,
        isMestre, podeEditarRegistros, podeVerFuturo, registrosCompartilhados,
        sextaFeiraConfig, sextaFeiraConfigMesa, iaConfigurada, salvarConfigSextaFeira, salvarVozAzureSexta, salvarEmprestimoSexta,
        sextaFeiraMemoria, memorizarTexto, esquecerFato, resumirSessao,
        carregarReferencia, guardarReferencia, removerReferencia, marcarAbasReferencia, extrairTextoPDF, lerPdfComAbas, lerDocxComAbas, carregarMecanicas, apagarMecanica,
        preferencias, alternarPreferencia, respostaParcial, propostasParciais, alvosMencao, tentarDeNovo, perguntarAIA, respondeSemIA, abrirConfigDaChave,
        dialogos, historicoDisponivel, listarVersoesDoArcoAtivo, restaurarVersao, carregarLixeira, restaurarDaLixeira,
        sextaFeiraPendentes, aplicarProposta, desfazerProposta, tirarRegraDaProposta, enviarPropostaParaAprovacao, descartarProposta, aprovarPendente, recusarPendente,
        confianca, podeAplicar
    ]);

    return (
        <AIFormContext.Provider value={value}>
            {children}
        </AIFormContext.Provider>
    );
}