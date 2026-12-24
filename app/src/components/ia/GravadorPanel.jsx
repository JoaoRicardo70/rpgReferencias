import React, { useState, useRef, useEffect, useContext } from 'react';
import useStore from '../../stores/useStore';
import { VoiceContext } from '../../hooks/VoiceContext';
import { haCapturaEmAndamento, registrarCapturaAtiva } from '../../core/estadoBuffer';
import {
    OPCOES_DURACAO_CLIPE, extensaoDoTipo, extrairCabecalho, montarClipe, nomeArquivoClipe, podarChunks
} from '../../core/clipes';
import { criarPipelineDeVideo } from '../../core/pipelineVideo';
import { eventoCombina } from '../../core/atalhos';
import { idDeVoz } from '../../core/volumesVoz';
import { iniciarSessaoSegura, guardarPedacoSeguro, atualizarSessaoSegura, montarArquivoSeguro, apagarSessaoSegura, listarSessoesInterrompidas } from '../../services/gravacaoSegura';
import { criarTranscritorDaMesa } from '../../services/transcricaoMesa';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { formatarTranscricaoTxt, nomeArquivoTranscricao, INSTRUCAO_RESUMO_SESSAO, textoParaResumo, capituloDaSessao } from '../../core/transcricaoMesa';

function sanitizarNomeArquivo(nome) {
    return (nome || 'Anonimo').replace(/[^a-zA-Z0-9_-]+/g, '_');
}

function pararTracks(stream) {
    if (stream) stream.getTracks().forEach(track => track.stop());
}

function baixarBlob(blob, nomeArquivo) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

const PREF_BUFFER_AUTO = 'rpg_clipe_buffer_auto';
const PREF_DURACAO_CLIPE = 'rpg_clipe_duracao';
const PREF_TRANSCREVER = 'rpg_gravador_transcrever';

function lerPreferencia(chave, padrao) {
    try {
        const v = localStorage.getItem(chave);
        return v === null ? padrao : v;
    } catch (e) { return padrao; }
}

function gravarPreferencia(chave, valor) {
    try { localStorage.setItem(chave, String(valor)); } catch (e) { /* sem storage: só não lembra */ }
}

function tipoSuportado(tipo) {
    return typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(tipo);
}

// Formatos em ordem de preferência. MP4 (H.264 + AAC) toca em qualquer player (inclusive os do Windows);
// o WebM (VP8/VP9) muitas vezes abre só com áudio, sem imagem. WebM fica como reserva.
// Quadro-chave a cada 2s (Chromium recente; ignorado onde não existe): cada fragmento do MP4 começa num
// quadro-chave, e é onde um clipe pode começar — quanto mais frequente, mais perto do pedido ele fica.
function candidatosDeFormato(comVideo) {
    const lista = [];
    if (comVideo) {
        if (tipoSuportado('video/mp4;codecs=avc1.42E01E,mp4a.40.2')) {
            lista.push({
                mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extensao: 'mp4',
                opcoes: { videoBitsPerSecond: 1500000, audioBitsPerSecond: 64000, videoKeyFrameIntervalDuration: 2000 },
            });
        }
        const webmOk = typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported('video/webm');
        if (webmOk) {
            lista.push({
                mimeType: 'video/webm', extensao: 'webm',
                opcoes: { videoBitsPerSecond: 1500000, audioBitsPerSecond: 64000, videoKeyFrameIntervalDuration: 2000 },
            });
        }
        return lista;
    }
    if (tipoSuportado('audio/mp4;codecs=mp4a.40.2')) {
        lista.push({ mimeType: 'audio/mp4;codecs=mp4a.40.2', extensao: 'm4a', opcoes: { audioBitsPerSecond: 48000 } });
    }
    lista.push({ mimeType: 'audio/webm', extensao: 'webm', opcoes: { audioBitsPerSecond: 32000 } });
    return lista;
}

// Cria o gravador com o primeiro formato que o navegador aceitar de fato (isTypeSupported pode dizer
// que sim quando falta um codificador): devolve { recorder, formato }. Lança o último erro se nenhum servir.
function criarGravador(stream, candidatos) {
    let ultimoErro = null;
    for (const formato of candidatos) {
        try {
            return { recorder: new MediaRecorder(stream, { mimeType: formato.mimeType, ...formato.opcoes }), formato };
        } catch (err) {
            ultimoErro = err;
        }
    }
    throw ultimoErro || new Error('Nenhum formato de gravação disponível.');
}

function estaNoAppDesktop() {
    return typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent || '');
}

export default function GravadorPanel() {
    const [gravando, setGravando] = useState(false);
    const [guardarTudo, setGuardarTudo] = useState(false);
    // Sem captura de tela os arquivos saem só com áudio: mostrado em destaque para não parecer defeito.
    const [semVideo, setSemVideo] = useState(false);
    const [duracaoClipe, setDuracaoClipe] = useState(() => {
        const salva = Number(lerPreferencia(PREF_DURACAO_CLIPE, '60'));
        return OPCOES_DURACAO_CLIPE.some(o => o.segundos === salva) ? salva : 60;
    });
    // Buffer de clipes ligado sozinho ao abrir o app desktop (lembra a última escolha do usuário).
    const [bufferAuto, setBufferAuto] = useState(() => lerPreferencia(PREF_BUFFER_AUTO, '0') === '1');
    const [logs, setLogs] = useState(['Gravador local pronto.']);
    // 📝 Transcrição da mesa (services/transcricaoMesa.js) e sessões que caíram no meio (services/gravacaoSegura.js).
    const [transcrever, setTranscrever] = useState(() => lerPreferencia(PREF_TRANSCREVER, '1') === '1');
    const [estadoTranscricao, setEstadoTranscricao] = useState(null);
    const [finalizando, setFinalizando] = useState(false);
    const [interrompidas, setInterrompidas] = useState([]);
    const sessaoSeguraRef = useRef(null);
    const transcritorRef = useRef(null);

    // Pedaços recentes da gravação ({ blob, t }) e o cabeçalho do webm: base do "clipe".
    const chunksRef = useRef([]);
    const cabecalhoRef = useRef(null);
    const tipoRef = useRef('video/webm');
    const extensaoRef = useRef('webm');
    const semVideoRef = useRef(false);
    const pipelineVideoRef = useRef(null);
    const guardarTudoRef = useRef(false);
    const salvandoClipeRef = useRef(false);
    const salvarClipeRef = useRef(() => {});
    const iniciarCapturaRef = useRef(() => {});
    // Gravação da sessão iniciada com o buffer de clipes já ligado: usa um segundo gravador
    // (arquivo próprio, com linha do tempo própria) e o buffer continua rodando.
    const sessaoExtraRef = useRef(null);
    const streamFinalRef = useRef(null);
    const opcoesRef = useRef(null);

    const micProprioRef = useRef(null);
    const telaStreamRef = useRef(null);
    const mediaRecorderRef = useRef(null);
    const logsEndRef = useRef(null);

    // Mixagem: todas as vozes (meu mic + jogadores da Sala de Rádio) caem num único destino.
    const mixCtxRef = useRef(null);
    const destinoRef = useRef(null);
    const fontesRef = useRef(new Map());
    // Áudio da própria página (música da Mesa de Som e as vozes como você as ouve), vindo da captura de tela.
    // Quando existe, as vozes remotas já estão nele: a mixagem delas fica muda para não gravar em dobro.
    const fontePaginaRef = useRef(null);
    const ganhoRemotasRef = useRef(null);
    const paginaTemAudioRef = useRef(false);
    // Elementos <audio> mudos ligados às vozes remotas: o Chromium entrega silêncio ao
    // WebAudio quando um stream WebRTC remoto não está anexado a nenhum elemento de mídia.
    const ancorasRef = useRef(new Map());
    const falhasRef = useRef(new Set());
    const iniciandoRef = useRef(false);
    const ativoRef = useRef(true);

    const audioContextRef = useRef(null);
    const animationFrameRef = useRef(null);
    const volumeBarRef = useRef(null);

    const meuNome = useStore(s => s.meuNome);
    const voz = useContext(VoiceContext);
    // Quem está marcado como Mestre na call: a gravação de um personagem Surdo muda junto com a marca.
    const chaveMestres = useStore(s => { const m = (s.cenario && s.cenario.tavernaMestres) || {}; return Object.keys(m).filter(n => m[n]).sort().join('|'); });

    const addLog = (msg) => {
        const hora = new Date().toLocaleTimeString();
        setLogs(prev => [...prev, `[${hora}] ${msg}`]);
    };

    // Valores do store lidos por seletor e guardados numa ref: os callbacks da gravação (que rodam depois) leem sempre o atual.
    const setGravacaoMesaStore = useStore(s => s.setGravacaoMesa);
    const setLoreCapitulos = useStore(s => s.setLoreCapitulosPresente);
    const atuaisRef = useRef({});
    atuaisRef.current = {
        mesaId: useStore(s => s.mesaId),
        config: useStore(s => s.sextaFeiraConfig),
        isMestre: useStore(s => s.isMestre),
        registrosCompartilhados: useStore(s => s.registrosCompartilhados),
        tavernaAtivos: useStore(s => (s.cenario && s.cenario.tavernaAtivos) || null),
    };
    const setGravacaoMesa = (v) => { if (typeof setGravacaoMesaStore === 'function') setGravacaoMesaStore(v); };

    // Nome de quem fala numa voz da chamada (o id do rádio é o nome sem acento; a sala guarda o nome de verdade).
    const nomeDaVoz = (id) => {
        const ativos = atuaisRef.current.tavernaAtivos;
        const achado = Array.isArray(ativos) ? ativos.find(n => idDeVoz(n) === id) : null;
        return achado || String(id || '').replace(/^anime-rpg-/, '');
    };

    // 💾 Começa a guardar a sessão no aparelho (à prova de queda) e, se ligada, a transcrição.
    const comecarSessaoSegura = async () => {
        const inicio = Date.now();
        const mesa = atuaisRef.current.mesaId || '';
        // naMemoria: pedaços que o disco ainda não confirmou (seq -> blob). O arquivo final junta disco + memória pela ordem.
        const sessao = { id: null, seq: 0, inicio, mesa, naMemoria: new Map(), falhouDisco: false };
        sessaoSeguraRef.current = sessao;
        const id = await iniciarSessaoSegura({ inicio, tipo: tipoRef.current, extensao: extensaoRef.current, mesa, nome: meuNome, semVideo: semVideoRef.current });
        // Parou (ou o início falhou) enquanto o banco abria: não liga transcrição nem REC, e não deixa sessão vazia guardada.
        if (sessao.encerrada || sessaoSeguraRef.current !== sessao) { if (id) apagarSessaoSegura(id); return; }
        sessao.id = id;
        // O que chegou antes do banco abrir (o começo do arquivo) vai para o disco agora.
        if (id) sessao.naMemoria.forEach((blob, seq) => gravarPedacoNoDisco(sessao, seq, blob));
        addLog(id ? '🛡️ Gravação protegida: cada segundo fica guardado neste computador. Se o app cair, dá para recuperar.' : '⚠️ O navegador não deixou guardar a gravação aos poucos: ela fica só na memória até você encerrar.');
        const configAgora = atuaisRef.current.config;
        if (transcrever && !(configAgora && configAgora.chaveGemini)) {
            addLog('⚠️ Sem chave do Gemini: a gravação segue, mas sem transcrição. Ponha a sua em Oráculo > ⚙️ Config ou peça a da mesa ao Mestre.');
        } else if (transcrever) {
            transcritorRef.current = criarTranscritorDaMesa({
                obterConfig: () => atuaisRef.current.config,
                aoMudar: (e) => { setEstadoTranscricao(e); setGravacaoMesa({ inicio, naFila: e.naFila }); },
                aoTranscrever: (_novas, todas) => {
                    if (sessao.id && !sessao.encerrada) atualizarSessaoSegura(sessao.id, (atual) => ({ ...atual, linhas: todas, participantes: transcritorRef.current ? transcritorRef.current.estado().participantes : [] }));
                },
            });
            setEstadoTranscricao({ linhas: 0, naFila: 0, transcritos: 0, pendentes: 0 });
            addLog('📝 Transcrição ligada: a voz de cada um da chamada vai sendo transcrita pela IA durante a sessão.');
        }
        setGravacaoMesa({ inicio, naFila: 0 });
    };

    const gravarPedacoNoDisco = (sessao, seq, blob) => {
        guardarPedacoSeguro(sessao.id, seq, blob).then((ok) => {
            if (ok) sessao.naMemoria.delete(seq);
            else if (!sessao.falhouDisco) { sessao.falhouDisco = true; addLog('⚠️ O disco recusou parte da gravação (espaço?): o resto fica na memória até você encerrar. Não feche o app.'); }
        });
    };

    // Cada pedaço da sessão: fica na memória até o disco confirmar que gravou (disco cheio não perde nada).
    const registrarNaSessao = (blob) => {
        const sessao = sessaoSeguraRef.current;
        if (!sessao) return false;
        const seq = sessao.seq++;
        sessao.naMemoria.set(seq, blob);
        if (sessao.id) gravarPedacoNoDisco(sessao, seq, blob);
        return true;
    };

    // Início que falhou no meio: solta a transcrição e a sessão vazia, e tira o REC da tela.
    const abortarSessaoSegura = () => {
        const sessao = sessaoSeguraRef.current;
        sessaoSeguraRef.current = null;
        if (transcritorRef.current) { try { transcritorRef.current.sincronizar([]); } catch (e) { /* já parada */ } transcritorRef.current = null; }
        if (sessao) { sessao.encerrada = true; if (sessao.id) apagarSessaoSegura(sessao.id); }
        setEstadoTranscricao(null);
        setGravacaoMesa(null);
    };

    // Fim da sessão: baixa o arquivo (do que ficou guardado; reserva = o que está na memória), termina a transcrição,
    // baixa o .txt e põe o resumo num capítulo novo do Lore (quem pode editar os Registros: o Mestre, ou todos se não forem compartilhados).
    const encerrarSessaoSegura = async () => {
        const sessao = sessaoSeguraRef.current;
        sessaoSeguraRef.current = null;
        const transcritor = transcritorRef.current;
        transcritorRef.current = null;
        setFinalizando(true);
        // Só apaga o que ficou guardado no disco se tudo saiu inteiro; senão a sessão fica para o "Recuperar".
        let podeApagar = true;
        try {
            const memoria = sessao ? new Map(sessao.naMemoria) : new Map();
            const porSeq = new Map();
            if (sessao && sessao.id) {
                try { const r = await montarArquivoSeguro(sessao.id); (r.pedacos || []).forEach(p => porSeq.set(p.seq, p.blob)); } catch (e) { podeApagar = false; }
            }
            memoria.forEach((blob, seq) => porSeq.set(seq, blob));
            const ordem = [...porSeq.keys()].sort((a, b) => a - b);
            if (ordem.length) {
                const nomeArquivo = baixarGravacao(new Blob(ordem.map(k => porSeq.get(k)), { type: tipoRef.current.split(';')[0] }));
                addLog(`💾 Gravação salva no seu computador como "${nomeArquivo}".`);
            } else addLog('⚠️ Nada foi capturado.');
            if (!podeApagar) addLog('⚠️ Não deu para ler tudo o que foi guardado no disco: a sessão continua guardada aqui. Use "💾 Recuperar" no Gravador.');
            if (transcritor) {
                addLog('⏳ Terminando a transcrição (os últimos trechos ainda vão para a IA)...');
                try {
                    const r = await transcritor.finalizar();
                    const fim = Date.now();
                    const inicio = sessao ? sessao.inicio : fim;
                    const mesa = sessao ? sessao.mesa : '';
                    const txt = formatarTranscricaoTxt({ linhas: r.linhas, inicioMs: inicio, fimMs: fim, mesa, participantes: r.participantes, pendentes: r.pendentes.length });
                    const nomeTxt = nomeArquivoTranscricao(mesa, inicio);
                    baixarBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), nomeTxt);
                    addLog(`📝 Transcrição salva como "${nomeTxt}" (${r.linhas.length} falas${r.pendentes.length ? `, ${r.pendentes.length} trecho(s) sem transcrever` : ''}).`);
                    await salvarResumoNoLore(txt, inicio, r.linhas.length, mesa);
                } catch (e) {
                    podeApagar = false;
                    addLog(`⚠️ A transcrição não terminou (${e.message}). O que já tinha sido transcrito continua guardado: use "💾 Recuperar".`);
                }
            }
        } catch (e) {
            // Montar ou baixar o arquivo falhou (ex.: memória numa sessão enorme): nada é apagado, fica para o "Recuperar".
            podeApagar = false;
            addLog(`❌ Não deu para montar o arquivo agora (${e.message}). A gravação continua guardada aqui: use "💾 Recuperar".`);
            if (transcritor) transcritor.finalizar().catch(() => {});
        } finally {
            if (sessao) sessao.encerrada = true;
            if (sessao && sessao.id && podeApagar) await apagarSessaoSegura(sessao.id);
            setFinalizando(false);
            setEstadoTranscricao(null);
            setGravacaoMesa(null);
            if (!podeApagar) atualizarInterrompidas();
        }
    };

    const salvarResumoNoLore = async (txt, inicio, quantasFalas, mesaDaSessao = '') => {
        const st = atuaisRef.current;
        if (!quantasFalas) return;
        // Trocou de sala no meio: o resumo não vai parar no Lore de outra mesa.
        const mesaAgora = typeof useStore.getState === 'function' ? useStore.getState().mesaId : st.mesaId;
        if (mesaDaSessao && mesaAgora !== mesaDaSessao) { addLog('ℹ️ Você saiu da sala desta gravação: o resumo não foi para o Lore (a transcrição está no .txt).'); return; }
        if (!(st.isMestre || !st.registrosCompartilhados)) { addLog('ℹ️ O resumo no Lore fica com o Mestre (os Registros são compartilhados): mande o .txt para ele.'); return; }
        const config = st.config;
        if (!config || !config.chaveGemini) { addLog('ℹ️ Sem chave do Gemini: o resumo do Lore não foi escrito (a transcrição está no .txt).'); return; }
        try {
            addLog('📖 A IA está escrevendo o resumo da sessão para o Lore...');
            const resumo = await chamarGemini({ chave: config.chaveGemini, modelo: config.modelo, systemInstruction: INSTRUCAO_RESUMO_SESSAO, contents: [{ role: 'user', parts: [{ text: textoParaResumo(txt) }] }] });
            if (!String(resumo || '').trim()) return;
            const cap = capituloDaSessao({ inicioMs: inicio, resumo });
            setLoreCapitulos(prev => [...(prev || []), cap]);
            addLog(`📖 Capítulo "${cap.titulo}" criado no Lore com o resumo da sessão.`);
        } catch (e) {
            addLog(`⚠️ Não deu para escrever o resumo do Lore: ${e.message}`);
        }
    };

    // Sessões que caíram no meio (app fechou/travou): oferece recuperar o arquivo e o que já tinha sido transcrito.
    const atualizarInterrompidas = () => {
        listarSessoesInterrompidas(sessaoSeguraRef.current && sessaoSeguraRef.current.id).then(lista => { if (ativoRef.current) setInterrompidas(lista); });
    };
    useEffect(() => { atualizarInterrompidas(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const recuperarInterrompida = async (sessao) => {
        try {
            const { blob, quantos } = await montarArquivoSeguro(sessao.id);
            const carimbo = new Date(sessao.inicio || Date.now()).toISOString().replace(/[:.]/g, '-').slice(0, 19);
            if (quantos > 0) baixarBlob(blob, `gravacao_recuperada_${sanitizarNomeArquivo(sessao.nome)}_${carimbo}.${sessao.extensao || 'webm'}`);
            if (Array.isArray(sessao.linhas) && sessao.linhas.length) {
                const txt = formatarTranscricaoTxt({ linhas: sessao.linhas, inicioMs: sessao.inicio, fimMs: Math.max(...sessao.linhas.map(l => l.t)), mesa: sessao.mesa, participantes: sessao.participantes || [] });
                baixarBlob(new Blob([txt], { type: 'text/plain;charset=utf-8' }), nomeArquivoTranscricao(sessao.mesa, sessao.inicio));
            }
            await apagarSessaoSegura(sessao.id);
            addLog(`💾 Gravação interrompida recuperada (${quantos} segundo(s)${sessao.linhas && sessao.linhas.length ? `, ${sessao.linhas.length} falas transcritas` : ''}).`);
        } catch (e) {
            addLog(`❌ Não deu para recuperar: ${e.message}`);
        }
        atualizarInterrompidas();
    };
    const descartarInterrompida = async (sessao) => {
        if (!window.confirm('Apagar de vez esta gravação interrompida?')) return;
        await apagarSessaoSegura(sessao.id);
        atualizarInterrompidas();
    };

    useEffect(() => {
        if (logsEndRef.current) logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }, [logs]);

    // A gravação inteira só existe na memória até o clique em "Encerrar e Baixar" — não há
    // salvamento incremental na nuvem. Avisa antes de fechar/recarregar a aba para não
    // perder a sessão toda sem querer. Só vale para a gravação da sessão: o buffer de clipes é
    // descartável por natureza e (ligado sozinho) nunca pode impedir o app de fechar.
    useEffect(() => {
        const avisarAntesDeSair = (e) => {
            if (!guardarTudo && !finalizando) return; // ainda terminando a transcrição também conta
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', avisarAntesDeSair);
        return () => window.removeEventListener('beforeunload', avisarAntesDeSair);
    }, [guardarTudo, finalizando]);

    // Avisa o resto do app (indicador no botão flutuante) que há captura de tela/voz em andamento.
    useEffect(() => {
        if (!gravando) return undefined;
        return registrarCapturaAtiva();
    }, [gravando]);

    const atualizarGanhoDasVozesRemotas = () => {
        const ganho = ganhoRemotasRef.current;
        if (!ganho) return;
        // Com o áudio da página na gravação, as vozes só entram pela mixagem se você estiver surdo
        // (surdo = mudo no seu alto-falante, então elas não estariam no áudio da página).
        // Personagem Surdo (surdoForcado): o Mestre já está no áudio da página e as outras vozes não entram.
        const surdoPeloBotao = voz && voz.surdo && !voz.surdoForcado;
        ganho.gain.value = (paginaTemAudioRef.current && !surdoPeloBotao) ? 0 : 1;
    };

    const desligarAudioDaPagina = () => {
        if (fontePaginaRef.current) {
            try { fontePaginaRef.current.disconnect(); } catch (e) { /* já desconectada */ }
            fontePaginaRef.current = null;
        }
        paginaTemAudioRef.current = false;
        atualizarGanhoDasVozesRemotas();
    };

    // Libera tudo que o gravador abriu (tela, mic próprio, mixagem). Nunca encerra o
    // stream do microfone da Sala de Rádio (voz.meuStream): ele pertence ao useVoiceChat.
    const liberarRecursos = () => {
        if (pipelineVideoRef.current) {
            try { pipelineVideoRef.current.parar(); } catch (e) { /* já parado */ }
            pipelineVideoRef.current = null;
        }
        pararTracks(telaStreamRef.current);
        telaStreamRef.current = null;
        pararTracks(micProprioRef.current);
        micProprioRef.current = null;
        fontesRef.current.forEach(fonte => { try { fonte.disconnect(); } catch (e) { /* já desconectada */ } });
        fontesRef.current.clear();
        desligarAudioDaPagina();
        ganhoRemotasRef.current = null;
        ancorasRef.current.forEach(audio => { audio.pause(); audio.srcObject = null; });
        ancorasRef.current.clear();
        falhasRef.current.clear();
        if (mixCtxRef.current && mixCtxRef.current.state !== 'closed') {
            const fechando = mixCtxRef.current.close();
            if (fechando && fechando.catch) fechando.catch(() => {});
        }
        mixCtxRef.current = null;
        destinoRef.current = null;
    };

    useEffect(() => {
        ativoRef.current = true;
        return () => {
            ativoRef.current = false;
            // Saindo da mesa com a sessão gravando: encerra e salva (o arquivo e a transcrição), em vez de descartar.
            if (sessaoExtraRef.current) {
                if (sessaoExtraRef.current.state === 'recording') sessaoExtraRef.current.stop();
                sessaoExtraRef.current = null;
            }
            if (mediaRecorderRef.current && !guardarTudoRef.current) mediaRecorderRef.current.onstop = null;
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') mediaRecorderRef.current.stop();
            liberarRecursos();
            if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
            if (audioContextRef.current) Promise.resolve(audioContextRef.current.close()).catch(() => {});
        };
    }, []);

    // Mantém a mixagem em dia com a Sala de Rádio: quem entra na call durante a gravação
    // passa a ser gravado; quem sai deixa de ser ligado à mixagem.
    const sincronizarVozes = () => {
        const ctx = mixCtxRef.current;
        const destino = destinoRef.current;
        if (!ctx || !destino) return;

        const desejadas = new Map();
        const local = (voz && voz.meuStream) || micProprioRef.current;
        if (local) desejadas.set(`local:${local.id}`, { stream: local, rotulo: 'seu microfone' });
        // 🔇 Personagem Surdo: a gravação também só leva a voz do Mestre (não dá para ouvir depois o que não ouviu).
        const marcasMestre = (voz && voz.surdoForcado && (useStore.getState().cenario || {}).tavernaMestres) || {};
        const idsMestre = Object.keys(marcasMestre).filter(n => marcasMestre[n]).map(idDeVoz);
        ((voz && voz.conexoes) || []).forEach(c => {
            if (voz && voz.surdoForcado && !idsMestre.includes(c.id)) return;
            if (c.stream) desejadas.set(`${c.id}:${c.stream.id}`, { stream: c.stream, rotulo: c.id.replace(/^anime-rpg-/, '') });
        });

        // 📝 A transcrição acompanha as mesmas vozes, cada uma na sua trilha (nome certo de quem falou).
        if (transcritorRef.current) {
            transcritorRef.current.sincronizar([...desejadas].map(([chave, v]) => ({ chave, stream: v.stream, nome: chave.startsWith('local:') ? meuNome : nomeDaVoz(chave.split(':')[0]) })));
        }

        fontesRef.current.forEach((fonte, chave) => {
            if (desejadas.has(chave)) return;
            try { fonte.disconnect(); } catch (e) { /* já desconectada */ }
            fontesRef.current.delete(chave);
            const ancora = ancorasRef.current.get(chave);
            if (ancora) { ancora.pause(); ancora.srcObject = null; ancorasRef.current.delete(chave); }
        });

        desejadas.forEach(({ stream, rotulo }, chave) => {
            if (fontesRef.current.has(chave) || falhasRef.current.has(chave) || stream.getAudioTracks().length === 0) return;
            try {
                if (chave.startsWith('anime-rpg-')) {
                    const ancora = new Audio();
                    ancora.muted = true;
                    ancora.srcObject = stream;
                    const tocando = ancora.play();
                    if (tocando && tocando.catch) tocando.catch(() => {});
                    ancorasRef.current.set(chave, ancora);
                }
                const fonte = ctx.createMediaStreamSource(stream);
                fonte.connect(chave.startsWith('local:') ? destino : (ganhoRemotasRef.current || destino));
                fontesRef.current.set(chave, fonte);
                addLog(`🔊 Captando voz: ${rotulo}`);
            } catch (err) {
                // Marca como falha para não tentar (e logar) de novo a cada sincronização.
                falhasRef.current.add(chave);
                const ancora = ancorasRef.current.get(chave);
                if (ancora) { ancora.pause(); ancora.srcObject = null; ancorasRef.current.delete(chave); }
                addLog(`⚠️ Não foi possível captar ${rotulo}: ${err.message}`);
            }
        });
    };

    useEffect(() => {
        if (gravando) sincronizarVozes();
    }, [gravando, voz && voz.meuStream, voz && voz.conexoes, voz && voz.surdoForcado, chaveMestres]);

    useEffect(() => {
        if (gravando) atualizarGanhoDasVozesRemotas();
    }, [gravando, voz && voz.surdo, voz && voz.surdoForcado]);

    const iniciarVisualizador = (stream) => {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;

        const source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);

        audioContextRef.current = audioCtx;

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const desenharVolume = () => {
            analyser.getByteFrequencyData(dataArray);
            let soma = 0;
            for (let i = 0; i < bufferLength; i++) {
                soma += dataArray[i];
            }
            const media = soma / bufferLength;

            const volumePct = Math.min(100, Math.max(0, (media / 80) * 100));

            if (volumeBarRef.current) {
                volumeBarRef.current.style.width = `${volumePct}%`;

                if (volumePct > 85) {
                    volumeBarRef.current.style.backgroundColor = '#ff003c';
                    volumeBarRef.current.style.boxShadow = '0 0 15px #ff003c';
                } else if (volumePct > 50) {
                    volumeBarRef.current.style.backgroundColor = '#ffcc00';
                    volumeBarRef.current.style.boxShadow = '0 0 10px #ffcc00';
                } else {
                    volumeBarRef.current.style.backgroundColor = '#00ffcc';
                    volumeBarRef.current.style.boxShadow = '0 0 10px #00ffcc';
                }
            }

            animationFrameRef.current = requestAnimationFrame(desenharVolume);
        };
        desenharVolume();
    };

    const pararVisualizador = () => {
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        if (audioContextRef.current) {
            Promise.resolve(audioContextRef.current.close()).catch(() => {});
            audioContextRef.current = null;
        }
        if (volumeBarRef.current) {
            volumeBarRef.current.style.width = '0%';
            volumeBarRef.current.style.backgroundColor = '#333';
            volumeBarRef.current.style.boxShadow = 'none';
        }
    };

    // Salva o arquivo só no computador de quem gravou: cria um link de download temporário
    // e clica nele sozinho — nada é enviado para fora do navegador.
    const baixarGravacao = (blob) => {
        const carimbo = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const marcaAudio = semVideoRef.current ? '_somente-audio' : '';
        const nomeArquivo = `gravacao_${sanitizarNomeArquivo(meuNome)}_${carimbo}${marcaAudio}.${extensaoRef.current}`;
        baixarBlob(blob, nomeArquivo);
        return nomeArquivo;
    };

    // Salva os últimos `duracaoClipe` segundos do que está sendo gravado (buffer contínuo).
    const salvarClipe = async () => {
        if (salvandoClipeRef.current || !mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
        salvandoClipeRef.current = true;
        try {
            // Pede o pedaço parcial mais recente para o clipe incluir até o último instante.
            const gravador = mediaRecorderRef.current;
            if (typeof gravador.requestData === 'function') {
                gravador.requestData();
                await new Promise(resolve => setTimeout(resolve, 150));
                if (gravador.state !== 'recording') { addLog('⚠️ A gravação foi encerrada antes de salvar o clipe.'); return; }
            }
            const clipe = await montarClipe(chunksRef.current, cabecalhoRef.current, duracaoClipe, Date.now(), tipoRef.current.split(';')[0]);
            if (!clipe) { addLog('⚠️ Ainda não há imagem suficiente no buffer para um clipe. Tente de novo em alguns segundos.'); return; }
            const nomeArquivo = nomeArquivoClipe(meuNome, duracaoClipe, new Date(), extensaoDoTipo(tipoRef.current));
            baixarBlob(clipe.blob, nomeArquivo);
            addLog(`✂️ Clipe de ~${clipe.segundosReais}s salvo no seu computador como "${nomeArquivo}".`);
            if (clipe.semCabecalho) addLog('⚠️ Não foi possível ler o cabeçalho do vídeo: o clipe pode não abrir em todos os players.');
        } catch (err) {
            addLog(`❌ Erro ao salvar o clipe: ${err.message}`);
        } finally {
            salvandoClipeRef.current = false;
        }
    };
    salvarClipeRef.current = salvarClipe;

    // Atalho Alt+C: salva o clipe de qualquer aba do app (o gravador continua montado em segundo plano).
    useEffect(() => {
        const aoTeclar = (e) => {
            if (e.repeat || !eventoCombina(e, 'gravarClipe')) return;
            // Só "engole" o atalho quando há algo sendo gravado.
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
            e.preventDefault();
            salvarClipeRef.current();
        };
        window.addEventListener('keydown', aoTeclar);
        return () => window.removeEventListener('keydown', aoTeclar);
    }, []);

    // Guarda o pedaço e, no modo clipe (sem gravar a sessão inteira), descarta o que passou da retenção.
    const registrarChunk = (blob) => {
        // Gravando a sessão: o pedaço vai para a sessão (disco, com reserva na memória até confirmar); aqui fica só o
        // necessário para os clipes.
        const naSessao = guardarTudoRef.current && registrarNaSessao(blob);
        chunksRef.current.push({ blob, t: Date.now() });
        if (!cabecalhoRef.current && chunksRef.current.length <= 3) {
            const iniciais = chunksRef.current.map(c => c.blob);
            Promise.resolve()
                .then(() => extrairCabecalho(iniciais, tipoRef.current))
                .then(cab => { if (cab && !cabecalhoRef.current) cabecalhoRef.current = cab; })
                .catch(() => { /* sem cabeçalho: o clipe cai para o trecho cru */ });
        }
        if ((!guardarTudoRef.current || naSessao) && (cabecalhoRef.current || chunksRef.current.length > 3)) {
            chunksRef.current = podarChunks(chunksRef.current, Date.now());
        }
    };

    // Começa a gravar a sessão inteira num arquivo próprio enquanto o buffer de clipes segue ligado.
    const iniciarSessaoExtra = () => {
        const stream = streamFinalRef.current;
        if (!stream || sessaoExtraRef.current) return;
        try {
            const gravador = new MediaRecorder(stream, opcoesRef.current);
            gravador.ondataavailable = (event) => { if (event.data.size > 0) registrarNaSessao(event.data); };
            gravador.onstop = () => { encerrarSessaoSegura(); };
            // A sessão nasce já aqui (antes do banco abrir): o começo do arquivo fica na memória e vai para o disco depois.
            comecarSessaoSegura().then(() => sincronizarVozes());
            gravador.start(1000);
            sessaoExtraRef.current = gravador;
            setGuardarTudo(true);
            addLog('🎬 Gravação da sessão iniciada. O buffer de clipes continua ligado.');
        } catch (err) {
            sessaoExtraRef.current = null;
            abortarSessaoSegura();
            addLog(`❌ Erro ao iniciar a gravação da sessão: ${err.message}`);
        }
    };

    // `silencioso`: início automático (sem clique do usuário) — não abre o microfone por conta própria.
    const iniciarCaptura = async (gravarSessaoInteira, { silencioso = false } = {}) => {
        // Buffer já ligado: "Iniciar gravação" só acrescenta a gravação da sessão.
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            if (gravarSessaoInteira && !guardarTudoRef.current) iniciarSessaoExtra();
            return;
        }
        // O seletor de tela demora: um segundo clique nesse intervalo abriria uma segunda gravação.
        if (iniciandoRef.current) return;
        iniciandoRef.current = true;
        try {
            // Criado já no clique (antes dos awaits) para o navegador não deixar a mixagem suspensa.
            const mixCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (mixCtx.resume) mixCtx.resume();
            mixCtxRef.current = mixCtx;
            destinoRef.current = mixCtx.createMediaStreamDestination();
            ganhoRemotasRef.current = mixCtx.createGain();
            ganhoRemotasRef.current.connect(destinoRef.current);
            paginaTemAudioRef.current = false;

            // 1. Tela: só a aba do próprio app. Pede também o áudio da página -- no app desktop o handler
            // entrega o áudio do próprio app (nunca o do sistema); no navegador é o áudio da aba escolhida
            // (por isso preferCurrentTab: true, para a aba pré-selecionada já ser a do próprio app). É por
            // ele que a música da Mesa de Som e as vozes da Sala de Rádio (como você as ouve) entram na
            // gravação; sem ele, a mixagem manual de vozes (sincronizarVozes) segue como reserva.
            // Se a música ou a voz da call ficarem abafadas/mudas enquanto grava (ou durante a própria
            // call), o Chrome não é o culpado: é o Windows reduzindo/mutando "outros sons" assim que
            // detecta uma chamada (Config. de Som > Comunicações). Ajustar essa opção para "Não fazer nada"
            // resolve -- não existe constraint de getUserMedia/getDisplayMedia que sobreponha isso.
            let telaStream = null;
            if (navigator.mediaDevices.getDisplayMedia) {
                try {
                    telaStream = await navigator.mediaDevices.getDisplayMedia({
                        video: { frameRate: 15 },
                        audio: true,
                        preferCurrentTab: true,
                        selfBrowserSurface: 'include',
                    });
                    const superficie = telaStream.getVideoTracks()[0]?.getSettings?.().displaySurface;
                    if (superficie && superficie !== 'browser') addLog('⚠️ Você compartilhou a tela/janela inteira. Para gravar só o app, escolha a aba do sistema.');
                } catch (err) {
                    // No app desktop antigo (sem o handler de captura) o pedido é recusado sempre.
                    addLog(estaNoAppDesktop()
                        ? '⚠️ O app desktop instalado é uma versão antiga e não consegue capturar a tela — instale o instalador mais recente. Gravando somente o áudio.'
                        : '⚠️ Captura de tela não autorizada — gravando somente o áudio.');
                }
            } else {
                addLog('⚠️ Este navegador não permite capturar a tela — gravando somente o áudio.');
            }
            telaStreamRef.current = telaStream;

            const trilhasAudioPagina = telaStream && typeof telaStream.getAudioTracks === 'function' ? telaStream.getAudioTracks() : [];
            if (trilhasAudioPagina.length > 0) {
                try {
                    fontePaginaRef.current = mixCtx.createMediaStreamSource(new MediaStream(trilhasAudioPagina));
                    fontePaginaRef.current.connect(destinoRef.current);
                    paginaTemAudioRef.current = true;
                    atualizarGanhoDasVozesRemotas();
                    addLog('🎵 Áudio do app (música da Mesa de Som e vozes como você as ouve) incluído na gravação.');
                } catch (err) {
                    fontePaginaRef.current = null;
                    addLog(`⚠️ Não foi possível captar o áudio do app: ${err.message}`);
                }
            } else if (telaStream) {
                addLog(estaNoAppDesktop()
                    ? 'ℹ️ Sem áudio do app nesta captura: a música da Mesa de Som não vai na gravação (no app desktop, instale a versão mais recente).'
                    : 'ℹ️ Sem áudio do app nesta captura: escolha a opção "Aba" (não janela/tela inteira) no seletor para incluir a música da Mesa de Som na gravação.');
            }

            // 2. Voz: se você não está na Sala de Rádio, abre o microfone por conta própria.
            if (!(voz && voz.meuStream) && !silencioso) {
                micProprioRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
            }
            // Se o painel foi desmontado enquanto os pedidos de permissão estavam abertos, desiste.
            if (!ativoRef.current) { liberarRecursos(); return; }
            sincronizarVozes();
            if (voz && voz.meuStream) addLog(`🎧 Sala de Rádio: ${(voz.conexoes || []).length} jogador(es) conectado(s) serão gravados.`);
            else if (!silencioso) addLog('ℹ️ Você não está na Sala de Rádio: gravando só o seu microfone.');

            const audioMixado = destinoRef.current.stream;
            iniciarVisualizador(audioMixado);

            let gravaVideo = !!telaStream;
            let candidatos = candidatosDeFormato(gravaVideo);
            if (gravaVideo && candidatos.length === 0) {
                pararTracks(telaStream);
                telaStreamRef.current = null;
                desligarAudioDaPagina();
                gravaVideo = false;
                candidatos = candidatosDeFormato(false);
                addLog('⚠️ Este navegador não grava vídeo mp4 nem webm — gravando somente o áudio.');
            }
            // A tela passa por um canvas de tamanho fixo (a janela muda de tamanho; o MP4 não aguenta isso).
            const pipeline = gravaVideo ? criarPipelineDeVideo(telaStream) : null;
            pipelineVideoRef.current = pipeline;
            const trilhasVideo = gravaVideo ? (pipeline ? pipeline.trilhas : telaStream.getVideoTracks()) : [];
            const streamFinal = new MediaStream([...trilhasVideo, ...audioMixado.getAudioTracks()]);

            chunksRef.current = [];
            cabecalhoRef.current = null;
            guardarTudoRef.current = gravarSessaoInteira;
            const { recorder, formato } = criarGravador(streamFinal, candidatos);
            const tipo = formato.mimeType;
            tipoRef.current = tipo;
            extensaoRef.current = formato.extensao;
            semVideoRef.current = !gravaVideo;
            streamFinalRef.current = streamFinal;
            opcoesRef.current = { mimeType: tipo, ...formato.opcoes };

            recorder.ondataavailable = (event) => {
                if (event.data.size > 0) registrarChunk(event.data);
            };

            recorder.onstop = () => {
                const chunks = chunksRef.current;
                chunksRef.current = [];
                cabecalhoRef.current = null;
                // No modo clipe o buffer é só para clipes: não há sessão inteira para baixar.
                if (!guardarTudoRef.current) return;
                encerrarSessaoSegura();
            };

            // Se o usuário clicar em "Parar compartilhamento" do navegador, encerra e baixa.
            if (gravaVideo) telaStream.getVideoTracks()[0].onended = () => pararGravacao();

            if (gravarSessaoInteira) {
                await comecarSessaoSegura();
                // Fechou a mesa ou parou de compartilhar a tela enquanto o banco abria: desiste sem deixar nada rodando.
                if (!ativoRef.current || (gravaVideo && telaStream.getVideoTracks()[0] && telaStream.getVideoTracks()[0].readyState === 'ended')) { abortarSessaoSegura(); liberarRecursos(); return; }
            }
            // Pedaços de 1s: o clipe é montado a partir deles (a sessão inteira segue igual).
            recorder.start(1000);
            mediaRecorderRef.current = recorder;

            setGuardarTudo(gravarSessaoInteira);
            setSemVideo(!gravaVideo);
            setGravando(true);
            const destino = gravaVideo ? 'tela do app + vozes' : 'somente áudio';
            addLog(gravarSessaoInteira
                ? `🎬 Gravando ${destino}. Tudo fica só neste computador — nada vai para a nuvem.`
                : `🎞️ Buffer de clipes ligado (${destino}): guardando os últimos minutos em segundo plano. Clique em "Salvar clipe agora" ou use Alt+C para salvar o que acabou de acontecer.`);
        } catch (err) {
            abortarSessaoSegura();
            liberarRecursos();
            pararVisualizador();
            addLog(`❌ Erro ao iniciar a gravação: ${err.message}`);
        } finally {
            iniciandoRef.current = false;
        }
    };

    // Encerra só a gravação da sessão (arquivo próprio); o buffer de clipes continua ligado.
    const encerrarSessaoExtra = () => {
        const gravador = sessaoExtraRef.current;
        sessaoExtraRef.current = null;
        if (gravador && gravador.state === 'recording') gravador.stop();
        setGuardarTudo(false);
    };

    const pararGravacao = () => {
        if (sessaoExtraRef.current) encerrarSessaoExtra();
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') mediaRecorderRef.current.stop();
        liberarRecursos();
        pararVisualizador();
        setGravando(false);
        setGuardarTudo(false);
        setSemVideo(false);
        addLog(guardarTudoRef.current ? '⏹️ Gravação encerrada.' : '⏹️ Buffer de clipes desligado.');
    };

    iniciarCapturaRef.current = iniciarCaptura;

    const encerrarGravacao = () => {
        if (sessaoExtraRef.current) {
            encerrarSessaoExtra();
            addLog('⏹️ Gravação da sessão encerrada.');
            return;
        }
        pararGravacao();
    };

    // Ligar/desligar na mão vale só para esta sessão: voltar sozinho ao abrir o app é uma escolha
    // explícita, feita no checkbox abaixo.
    const ligarBuffer = () => { iniciarCaptura(false); };
    const desligarBuffer = () => { pararGravacao(); };
    const alternarBufferAuto = (ligado) => {
        setBufferAuto(ligado);
        gravarPreferencia(PREF_BUFFER_AUTO, ligado ? '1' : '0');
    };
    const mudarDuracaoClipe = (segundos) => {
        setDuracaoClipe(segundos);
        gravarPreferencia(PREF_DURACAO_CLIPE, segundos);
    };

    // App desktop: religa o buffer sozinho ao abrir (sem seletor de tela: o Electron entrega o app direto).
    useEffect(() => {
        if (!estaNoAppDesktop() || lerPreferencia(PREF_BUFFER_AUTO, '0') !== '1') return undefined;
        // Se outra instância do Gravador (ex.: sub-aba do Oráculo) já está capturando, não duplica a captura.
        const espera = setTimeout(() => { if (!haCapturaEmAndamento()) iniciarCapturaRef.current(false, { silencioso: true }); }, 2500);
        return () => clearTimeout(espera);
    }, []);

    return (
        <div className="def-box" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px', height: '100%' }}>
            <div style={{ borderBottom: '1px solid #333', paddingBottom: '10px' }}>
                <h3 style={{ color: '#00ffcc', margin: 0 }}>🎬 Gravação da Sessão (Tela + Vozes)</h3>
                <p style={{ color: '#aaa', fontSize: '0.85em', margin: '5px 0 0 0' }}>
                    Grava a tela do app e as vozes de todos na Sala de Rádio da Party. Ao encerrar, baixa um vídeo (.mp4) direto no seu computador. Nada é enviado para a nuvem — só quem clicou em "Iniciar" fica com o arquivo. No app desktop a gravação continua mesmo com a janela minimizada.
                </p>
            </div>

            {gravando && semVideo && (
                <div className="gravador-aviso" role="alert">
                    ⚠️ Sem captura de tela: os arquivos desta gravação terão só áudio (sem imagem). No app desktop isso acontece quando o instalador é antigo; instale o mais recente.
                </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', padding: '0 20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75em', color: '#aaa' }}>
                    <span>Captação de Áudio</span>
                    <span>{gravando ? 'Em direto' : 'Standby'}</span>
                </div>
                <div style={{ width: '100%', height: '8px', background: '#222', borderRadius: '4px', overflow: 'hidden' }}>
                    <div
                        ref={volumeBarRef}
                        style={{
                            width: '0%',
                            height: '100%',
                            background: '#333',
                            transition: 'width 0.1s ease, background-color 0.2s',
                            borderRadius: '4px'
                        }}
                    />
                </div>
            </div>

            <div className="gravador-clipe">
                <div className="gravador-clipe-titulo">✂️ Clipes instantâneos (estilo Medal)</div>
                <p className="gravador-clipe-texto">
                    Com o buffer ligado, o app guarda em segundo plano (só na memória deste computador, nada vai para a nuvem) os últimos minutos do app e das vozes. Quando algo épico acontecer, clique em salvar: você recebe um vídeo do que acabou de acontecer, sem ter apertado gravar antes. O clipe começa no quadro-chave mais próximo, então pode sair uns segundos maior que o pedido.
                </p>
                <div className={`gravador-buffer-status${gravando ? ' ligado' : ''}`}>
                    {gravando ? '● Buffer ligado: guardando os últimos minutos' : '○ Buffer desligado'}
                </div>
                <div className="gravador-clipe-linha">
                    {!gravando ? (
                        <button className="btn-neon btn-blue" onClick={ligarBuffer}>🎞️ LIGAR BUFFER DE CLIPES</button>
                    ) : (
                        <button className="btn-neon btn-red" onClick={desligarBuffer} disabled={guardarTudo}>⏹ DESLIGAR BUFFER</button>
                    )}
                    <label htmlFor="duracao-clipe">Duração:</label>
                    <select id="duracao-clipe" className="input-neon" value={duracaoClipe} onChange={e => mudarDuracaoClipe(Number(e.target.value))}>
                        {OPCOES_DURACAO_CLIPE.map(o => <option key={o.segundos} value={o.segundos}>{o.rotulo}</option>)}
                    </select>
                    <button className="btn-neon btn-green gravador-salvar-clipe" disabled={!gravando} onClick={salvarClipe}>✂️ SALVAR CLIPE AGORA</button>
                </div>
                <label className="gravador-clipe-auto">
                    <input type="checkbox" checked={bufferAuto} onChange={e => alternarBufferAuto(e.target.checked)} />
                    Ligar o buffer sozinho quando abrir o app desktop
                </label>
                <div className="gravador-clipe-atalho">Atalho: <kbd>Alt</kbd> + <kbd>C</kbd> (funciona em qualquer aba enquanto o buffer estiver ligado). No navegador o buffer precisa ser ligado a cada sessão.</div>
            </div>

            {interrompidas.length > 0 && (
                <div className="gravador-recuperar" role="alert">
                    <strong>⚠️ Gravação interrompida encontrada</strong>
                    <p>O app fechou ou travou no meio de uma gravação. Ela ficou guardada neste computador:</p>
                    {interrompidas.map(sessao => (
                        <div key={sessao.id} className="gravador-recuperar-item">
                            <span>{new Date(sessao.inicio || 0).toLocaleString('pt-BR')}{sessao.mesa ? ` · sala ${sessao.mesa}` : ''}{Array.isArray(sessao.linhas) && sessao.linhas.length ? ` · ${sessao.linhas.length} falas transcritas` : ''}</span>
                            <button type="button" className="btn-neon btn-green btn-small" onClick={() => recuperarInterrompida(sessao)}>💾 Recuperar</button>
                            <button type="button" className="btn-neon btn-red btn-small" onClick={() => descartarInterrompida(sessao)}>🗑️ Descartar</button>
                        </div>
                    ))}
                </div>
            )}

            <div className="gravador-transcricao">
                <label className="gravador-transcricao-opcao">
                    <input type="checkbox" checked={transcrever} disabled={guardarTudo}
                        onChange={e => { setTranscrever(e.target.checked); gravarPreferencia(PREF_TRANSCREVER, e.target.checked ? '1' : '0'); }} />
                    📝 Transcrever a mesa com a IA (um .txt com quem falou o quê e um capítulo de resumo no Lore ao encerrar)
                </label>
                <p className="gravador-transcricao-nota">Pega a voz de quem está na chamada (Sala da Party), cada um separado. Usa a chave do Gemini deste computador; trechos em silêncio não gastam nada.</p>
                {estadoTranscricao && (
                    <div className="gravador-transcricao-status" role="status">
                        📝 {estadoTranscricao.transcritos} trecho(s) transcrito(s) · {estadoTranscricao.linhas} falas
                        {estadoTranscricao.naFila > 0 ? ` · ${estadoTranscricao.naFila} na fila` : ''}
                        {estadoTranscricao.pendentes > 0 ? ` · ⚠️ ${estadoTranscricao.pendentes} com falha` : ''}
                    </div>
                )}
            </div>

            <div className="gravador-acoes">
                {finalizando ? (
                    <button className="btn-neon" disabled>⏳ SALVANDO E TERMINANDO A TRANSCRIÇÃO...</button>
                ) : !guardarTudo ? (
                    <button className="btn-neon btn-green" onClick={() => iniciarCaptura(true)}>▶ INICIAR GRAVAÇÃO</button>
                ) : (
                    <button className="btn-neon btn-red gravador-pulsando" onClick={encerrarGravacao}>⏹ ENCERRAR E BAIXAR</button>
                )}
            </div>

            <div style={{ flex: 1, background: '#0a0a0a', border: '1px solid #333', borderRadius: '5px', padding: '10px', display: 'flex', flexDirection: 'column' }}>
                <div style={{ color: '#00ffcc', fontSize: '0.8em', borderBottom: '1px solid #222', paddingBottom: '5px', marginBottom: '10px', fontFamily: 'monospace' }}>&gt; GRAVADOR_LOGS</div>
                <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px', fontFamily: 'monospace', fontSize: '0.85em', color: '#00ff00' }}>
                    {logs.map((log, i) => <div key={i} style={{ opacity: i === logs.length - 1 ? 1 : 0.7 }}>{log}</div>)}
                    <div ref={logsEndRef} />
                </div>
            </div>
            <style dangerouslySetInnerHTML={{__html: `@keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(255, 0, 60, 0.7); } 70% { box-shadow: 0 0 0 15px rgba(255, 0, 60, 0); } 100% { box-shadow: 0 0 0 0 rgba(255, 0, 60, 0); } }`}} />
        </div>
    );
}
