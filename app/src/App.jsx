import React, { Suspense, useEffect, useRef, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from './services/firebase-config';
import useStore, { sanitizarNome } from './stores/useStore';
import useFirebase from './hooks/useFirebase';
import useSextaFeiraMesa from './hooks/useSextaFeiraMesa';
import useAbrirSextaPorNotificacao from './hooks/useAbrirSextaPorNotificacao';
import { iniciarCapturaInstalacao } from './services/instalarApp';
import useSincronizarAcoes from './hooks/useSincronizarAcoes';
import { usePreferenciasDaConta } from './hooks/usePreferenciasDaConta';

// 🔥 IMPORTANDO O MOTOR DE VOZ PARA O TOPO DO APP 🔥
import { useVoiceChat } from './hooks/useVoiceChat';
import { bloqueiosDeVoz } from './core/vozSentidos';
import { temHabilidadesAntigas } from './core/migrarHabilidadesDoPoder';
import { VoiceContext } from './hooks/VoiceContext';
import { ChatContext } from './hooks/ChatContext';
import { useChats } from './hooks/useChats';
import DockComunicacao from './components/comunicacao/DockComunicacao';
import AvisosAcao from './components/combate/AvisosAcao';
import { ConfirmarExcecaoRacaHost } from './components/shared/ConfirmarExcecaoRaca';
import ReacaoPrompt from './components/combate/ReacaoPrompt';
import IlusaoAviso from './components/combate/IlusaoAviso';
import IlusaoSentidos from './components/combate/IlusaoSentidos';
import DefesaEscolhaBarra from './components/combate/DefesaEscolhaBarra';
import ComboPrompt from './components/combos/ComboPrompt';
import { AvisosDoAtor } from './components/combate/AvisosDoAtor';
import IdentificacaoAtaque from './components/combate/IdentificacaoAtaque';
import AudioVozGlobal from './components/comunicacao/AudioVozGlobal';

// 📂 Import de Layout e Componentes
import Sidebar from './components/layout/Sidebar';
import AbaCarregavel from './components/layout/AbaCarregavel';
import BotaoSextaFeira from './components/ia/BotaoSextaFeira';
import AvisosSextaBalao from './components/ia/AvisosSextaBalao';
import PaletaNavegacao from './components/layout/PaletaNavegacao';
import SessaoInfo from './components/layout/SessaoInfo';
import OrbeNavegacao from './components/layout/OrbeNavegacao';
import BarraCelular from './components/layout/BarraCelular';
import { AvisoModoAusente } from './components/layout/ModoAusente';
import GravadorGlobal, { IndicadorGravacao } from './components/ia/GravadorGlobal';
import useTelaDeCelular from './hooks/useTelaDeCelular';
import { modoNavegacaoEfetivo, abaValidaNoCelular, destinosDoMais, MODO_CELULAR } from './core/telaCelular';
import HubNavegacao, { BarraModoHub } from './components/layout/HubNavegacao';
import GavetaMesa from './components/layout/GavetaMesa';
import { ABA_HUB, cssLarguraGaveta } from './core/modoNavegacao';
import { listarDestinos } from './core/navegacao';
import lazyComRetry, { importarComRetry } from './components/layout/lazyComRetry';
import EfeitosDeFundo from './components/combate/EfeitosDeFundo';
import TentativaDeArremesso from './components/combate/TentativaDeArremesso';
import BarraAgarrao from './components/combate/BarraAgarrao';
import { lerTemaSalvo, aplicarTemaNoBody } from './core/temasApp';
import { lerConfig, aplicarConfigVisual } from './core/configuracoes';
import ModalConfirm from './components/perfil/ModalConfirm';

// 🚀 Cada aba é carregada sob demanda (1ª visita): o app abre mais rápido e o código pesado não pesa na entrada.
const PerfilPanel = lazyComRetry(() => import('./components/perfil/PerfilPanel'));
const ConfiguracoesPanel = lazyComRetry(() => import('./components/perfil/ConfiguracoesPanel'));
const FeedCombate = lazyComRetry(() => import('./components/feed/FeedCombate'));
const MapaPanel = lazyComRetry(() => import('./components/mapa/MapaPanel'));
const CompendioPanel = lazyComRetry(() => import('./components/compendio/CompendioPanel'));
const AIPanel = lazyComRetry(() => import('./components/ia/AIPanel'));
const GavetaSextaFeira = lazyComRetry(() => import('./components/ia/GavetaSextaFeira'));
const ComunicacaoPanel = lazyComRetry(() => import('./components/comunicacao/ComunicacaoPanel'));
const MarcadosPanel = lazyComRetry(() => import('./components/Ficha Def/Marcados'));
const GrimorioPanel = lazyComRetry(() => import('./components/Ficha Def/Grimorio'));
const MestrePanel = lazyComRetry(() => import('./components/mestre/MestrePanel'));
const PainelCombate = lazyComRetry(() => import('./components/combate/PainelCombate'));

// Em tempo ocioso, baixa os pedaços das abas que ainda não foram abertas (a 1ª visita não espera a rede).
const IMPORTADORES_DAS_ABAS = [
    () => import('./components/Ficha Def/Marcados'),
    () => import('./components/Ficha Def/Grimorio'),
    () => import('./components/combate/PainelCombate'),
    () => import('./components/perfil/PerfilPanel'),
    () => import('./components/feed/FeedCombate'),
    () => import('./components/mestre/MestrePanel'),
];
function preCarregarAbas() {
    const agendar = typeof window !== 'undefined' && window.requestIdleCallback ? (fn) => window.requestIdleCallback(fn, { timeout: 4000 }) : (fn) => setTimeout(fn, 2000);
    IMPORTADORES_DAS_ABAS.forEach((imp, i) => agendar(() => setTimeout(() => { importarComRetry(imp, 0).catch(() => {}); }, i * 400)));
}
import AuthScreen from './components/auth/AuthScreen';
import LobbyNeon from './components/lobby/LobbyNeon';
import TelaLoading from './components/layout/TelaLoading';
import LimiteDeErro from './components/layout/LimiteDeErro';
import { transferirPresencaNaTaverna, marcarMestreNaTaverna, naCallNesteAparelho } from './core/chats';
import { idDesteAparelho } from './services/aparelho';

import {
    carregarFichaDoFirebase, lerFichaDoFirebaseSeguro, confirmarLeituraRemota, resetSincronizacaoFicha,
    iniciarListenerCenario, resetSincronizacaoCenario, monitorarAuth,
    iniciarSistemaDePresenca, iniciarListenerPresenca, removerPresencaImediata,
    iniciarListenerMestres, salvarFirebaseImediato, iniciarListenerDivisorPoderMesa, salvarCenarioCompleto
} from './services/firebase-sync';

// 🔥 CRIANDO O CONTEXTO GLOBAL DA VOZ 🔥
export { VoiceContext };

const ID_DESTE_APARELHO = `ap_${Math.random().toString(36).slice(2, 9)}`;

// 🛡️ O GUARDIÃO DO RÁDIO: Só liga depois de você escolher o seu nome!
function ProvedorDeVozGlobal({ meuNome, cenario, children }) {
    const tavernaAtivos = Array.isArray(cenario?.tavernaAtivos) ? cenario.tavernaAtivos : [];
    // Só o aparelho que entrou na call liga o microfone e a voz (o PC e o celular da mesma conta não entram juntos).
    const isPresenteNaTaverna = naCallNesteAparelho(cenario, meuNome, idDesteAparelho());
    
    // 🔇 Estados Mudo/Surdo do personagem valem na call (core/vozSentidos.js); o Mestre nunca é calado.
    const condicoes = useStore(s => s.minhaFicha && s.minhaFicha.condicoes);
    const isMestre = useStore(s => s.isMestre);
    const souMestreReal = useStore(s => s.souMestreReal);
    const bloqueios = bloqueiosDeVoz({ condicoes }, isMestre || souMestreReal);

    // O motor nasce aqui de forma segura com o ID correto (Ex: Natsu)
    const chatCtx = useVoiceChat(meuNome, tavernaAtivos, isPresenteNaTaverna, bloqueios);
    const mesaId = useStore(s => s.mesaId);
    const chats = useChats(mesaId, meuNome);

    // Ao trocar de personagem (ex.: do nome da conta para o de jogo, ou o Mestre usando "Controlar"), o personagem anterior
    // não pode ficar "sentado" na Sala da Party (os outros veriam um fantasma): a vaga passa para o personagem novo, então
    // quem estava na call continua na call.
    const anteriorRef = useRef({ nome: meuNome, mesaId });
    useEffect(() => {
        if (!meuNome) return;
        const anterior = anteriorRef.current;
        anteriorRef.current = { nome: meuNome, mesaId };
        if (!anterior.nome || anterior.nome === meuNome || anterior.mesaId !== mesaId) return;
        // Só o aparelho que está na call leva a vaga para o personagem novo (o outro aparelho da conta não mexe nela).
        if (!naCallNesteAparelho(cenario, anterior.nome, idDesteAparelho())) return;
        salvarCenarioCompleto(transferirPresencaNaTaverna(cenario, anterior.nome, meuNome));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage à troca de personagem/mesa, não a cada mudança do cenário
    }, [meuNome, mesaId]);

    // 👑 Destaque do Mestre na Sala da Party: quem está na call como Mestre (e não em Modo Jogador) fica marcado em
    // `cenario.tavernaMestres`; ao entrar em Modo Jogador, sair da call ou trocar de personagem a marca sai.
    // Só aparelhos de Mestre escrevem a marca e cada um só tira a que ele mesmo pôs (o valor é o id do aparelho): assim o
    // jogador de verdade, ou outra aba em Modo Jogador, nunca apaga a marca do Mestre e os dois não ficam brigando.
    const marcaMestre = cenario && cenario.tavernaMestres ? cenario.tavernaMestres[meuNome] : undefined;
    useEffect(() => {
        if (!meuNome || !cenario || !souMestreReal) return;
        const deveEstar = !!isMestre && isPresenteNaTaverna;
        if (deveEstar && !marcaMestre) salvarCenarioCompleto(marcarMestreNaTaverna(cenario, meuNome, true, ID_DESTE_APARELHO));
        else if (!deveEstar && marcaMestre === ID_DESTE_APARELHO) salvarCenarioCompleto(marcarMestreNaTaverna(cenario, meuNome, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage ao estado do Mestre/da call, não a cada mudança do cenário
    }, [meuNome, souMestreReal, isMestre, isPresenteNaTaverna, marcaMestre]);

    return (
        <VoiceContext.Provider value={chatCtx}>
            <ChatContext.Provider value={chats}>
                {children}
                <LimiteDeErro area="O áudio da chamada" compacto>
                    <AudioVozGlobal tavernaAtivos={tavernaAtivos} />
                </LimiteDeErro>
                <LimiteDeErro area="A comunicação" compacto>
                    <DockComunicacao />
                </LimiteDeErro>
                <LimiteDeErro area="Os avisos de Ação" compacto>
                    <AvisosAcao />
                    <ConfirmarExcecaoRacaHost />
                    {/* 🎭 Reação e Combo seguem a ficha do NPC em que o Mestre está atuando ("Atuar como") */}
                    <AvisosDoAtor>
                        <ReacaoPrompt />
                        <DefesaEscolhaBarra />
                        <ComboPrompt />
                    </AvisosDoAtor>
                    <IdentificacaoAtaque />
                    <IlusaoAviso />
                    <IlusaoSentidos />
                    <EfeitosDeFundo />
                    <TentativaDeArremesso />
                    <BarraAgarrao />
                </LimiteDeErro>
            </ChatContext.Provider>
        </VoiceContext.Provider>
    );
}

window.deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.deferredPrompt = e;
    window.dispatchEvent(new Event('pwa-ready'));
});

export default function App() {
    const userLogado = useStore(s => s.userLogado);
    const setUserLogado = useStore(s => s.setUserLogado);
    const [authVerificada, setAuthVerificada] = useState(false);

    const setJogadoresOnline = useStore(s => s.setJogadoresOnline);
    
    const setMesaInfo = useStore(s => s.setMesaInfo);

    const meuNome = useStore(s => s.meuNome);
    const setMeuNome = useStore(s => s.setMeuNome);
    const carregarDadosFicha = useStore(s => s.carregarDadosFicha);
    const resetFicha = useStore(s => s.resetFicha);
    const abaAtiva = useStore(s => s.abaAtiva);
    // ✨ Gaveta da Sexta-Feira: em qualquer aba, menos na própria aba Oráculo (lá já é a conversa inteira; as duas juntas
    // teriam cópias da mesma conversa e uma gravaria por cima da outra).
    const sextaGavetaAberta = useStore(s => s.sextaGavetaAberta);
    const setSextaGavetaAberta = useStore(s => s.setSextaGavetaAberta);
    const naAbaOraculo = abaAtiva === 'aba-oraculo';
    useEffect(() => { if (naAbaOraculo && sextaGavetaAberta) setSextaGavetaAberta(false); }, [naAbaOraculo, sextaGavetaAberta, setSextaGavetaAberta]);
    // Depois de aberta uma vez, a gaveta fica montada (só escondida ao fechar), para não cortar uma resposta chegando nem a
    // gravação da conversa; ao entrar na aba Oráculo ela desmonta de vez.
    const [sextaMontada, setSextaMontada] = useState(false);
    useEffect(() => {
        if (naAbaOraculo) setSextaMontada(false);
        else if (sextaGavetaAberta) setSextaMontada(true);
    }, [naAbaOraculo, sextaGavetaAberta]);
    const modoNavegacaoEscolhido = useStore(s => s.modoNavegacao);
    // 📱 No celular a navegação é a barra de baixo (core/telaCelular.js); a escolha do computador fica guardada e volta sozinha.
    useTelaDeCelular();
    const naTelaDeCelular = useStore(s => s.naTelaDeCelular);
    const modoNavegacao = modoNavegacaoEfetivo(modoNavegacaoEscolhido, naTelaDeCelular);
    const noCelular = modoNavegacao === MODO_CELULAR;
    const larguraGaveta = useStore(s => s.larguraGaveta);
    
    const cenario = useStore(s => s.cenario);
    const setCenario = useStore(s => s.setCenario);
    const setDivisorPoderMesa = useStore(s => s.setDivisorPoderMesa);
    
    const mesaId = useStore(s => s.mesaId);
    const setMesaId = useStore(s => s.setMesaId);
    const limparFeedStore = useStore(s => s.limparFeedStore);
    
    const isMestre = useStore(s => s.isMestre);
    const setIsMestre = useStore(s => s.setIsMestre);
    // 📱 Ao virar celular, uma aba que só existe em outro modo (a tela "Mesa" do Hub) volta para a Ficha.
    const setAbaAtivaApp = useStore(s => s.setAbaAtiva);
    useEffect(() => {
        if (!noCelular) return;
        const valida = abaValidaNoCelular(abaAtiva, destinosDoMais(listarDestinos({ isMestre })));
        if (valida !== abaAtiva) setAbaAtivaApp(valida);
    }, [noCelular, abaAtiva, isMestre, setAbaAtivaApp]);
    // O que abre por cima da página (folha do "Mais", gaveta da Sexta, chat) também precisa saber que a tela é de celular.
    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        document.body.classList.toggle('tela-celular', noCelular);
        return () => document.body.classList.remove('tela-celular');
    }, [noCelular]);

    const { loading } = useFirebase();
    useSextaFeiraMesa();
    useAbrirSextaPorNotificacao(); // 🔔 tocar numa notificação abre a Sexta-Feira
    useEffect(() => iniciarCapturaInstalacao(), []); // 📲 guarda o aviso "dá para instalar" (services/instalarApp.js)
    // Estilo, atalhos, volumes e layout acompanham a conta (não só este navegador).
    usePreferenciasDaConta(meuNome);
    const [pronto, setPronto] = useState(false);
    // ⚡ Mantém o máximo de Ações gravado na ficha igual ao calculado (core/acoes.js).
    useSincronizarAcoes(pronto && !loading && !!meuNome);
    // 🔗 Tokens de NPC do Mapa seguem o Poder da ficha do NPC (só o Mestre efetivo grava).
    const [modalAberto, setModalAberto] = useState(false);
    const [themeReady, setThemeReady] = useState(false);

    const [meusPersonagens, setMeusPersonagens] = useState(() => {
        try { return JSON.parse(localStorage.getItem('rpg_historico_personagens')) || []; }
        catch(e) { return []; }
    });

    useEffect(() => { setTimeout(() => setThemeReady(true), 50); }, []);
    useEffect(() => { preCarregarAbas(); }, []);
    // O estilo visual escolhido (Perfil > Aparência, ou o Lobby) vale já na abertura, não só quando o Lobby aparece.
    useEffect(() => { aplicarTemaNoBody(lerTemaSalvo()); }, []);
    // Tamanho da interface e animações reduzidas (⚙️ Configurações) também valem já na abertura.
    useEffect(() => { aplicarConfigVisual(lerConfig()); }, []);

    // ATALHO SECRETO (F5 / CTRL+R) PARA ATUALIZAR O APP
    useEffect(() => {
        const handleRefresh = (e) => {
            if (e.key === 'F5' || (e.ctrlKey && (e.key === 'r' || e.key === 'R' || e.key === 'f5' || e.key === 'F5'))) {
                e.preventDefault();
                window.location.reload(true);
            }
        };
        window.addEventListener('keydown', handleRefresh);
        return () => window.removeEventListener('keydown', handleRefresh);
    }, []);

    useEffect(() => {
        const unsub = monitorarAuth((nick) => {
            setUserLogado(nick);
            setAuthVerificada(true);
        });
        return () => unsub();
    }, [setUserLogado]);

    useEffect(() => {
        if (!mesaId || !userLogado) return;
        const unsub = iniciarListenerMestres(mesaId, (criador, mestresDict) => {
            setMesaInfo(criador, mestresDict);
            const nickSanitizado = sanitizarNome(userLogado);
            if (mestresDict[nickSanitizado]) {
                setIsMestre(true);
            } else {
                setIsMestre(false);
            }
        });
        return () => unsub();
    }, [mesaId, userLogado, setIsMestre, setMesaInfo]);

    useEffect(() => {
        if (!mesaId || !isMestre || !db) return;
        // Os Registros Akáshicos (lore) agora sincronizam por useSextaFeiraMesa, em
        // mesas/{mesaId}/sextaFeira/registros.
        const unsubArvore = onValue(ref(db, `mesas/${mesaId}/arvore`), (snap) => {
            if (snap.exists()) {
                try { localStorage.setItem('rpgSextaFeira_arvore', JSON.stringify(snap.val())); } catch (e) { /* cota do localStorage */ }
            }
        });
        return () => {
            unsubArvore();
        };
    }, [mesaId, isMestre]);

    useEffect(() => {
        let nomeLocal = localStorage.getItem('rpgNome') || localStorage.getItem('rpg_nome');
        if (nomeLocal) {
            const nomeSanitizado = sanitizarNome(nomeLocal);
            setMeuNome(nomeSanitizado);
            try {
                const backup = localStorage.getItem('rpgFicha_' + nomeSanitizado);
                if (backup) carregarDadosFicha(JSON.parse(backup), nomeSanitizado);
            } catch (e) { console.warn('Falha backup:', e); }
            setPronto(true);
        }
    }, [setMeuNome, carregarDadosFicha]);

    useEffect(() => {
        // 🔥 mesaId PRECISA estar nas dependências: iniciarListenerCenario/DivisorPoderMesa
        // leem mesaId internamente (useStore.getState()) só no momento em que são chamadas — se
        // mesaId ainda não estava definido quando este efeito rodou pela primeira vez (ex.: primeiro
        // login da sessão, mesaId chega via setMesaId DEPOIS do mount), os listeners nunca eram
        // (re)anexados para a mesa certa, e o valor nunca sincronizava enquanto durasse a sessão —
        // mesmo funcionando "por acidente" quando mesaId já vinha cacheado do localStorage.
        if (!mesaId) return;
        // 🔥 Reseta a baseline de diff do Cenário antes de anexar o listener desta mesa — senão o
        // próximo salvarCenarioCompleto() calcularia o diff contra o Cenário da mesa ANTERIOR.
        resetSincronizacaoCenario();
        const unsubCenario = iniciarListenerCenario((dados) => setCenario(dados));
        const unsubDivisorPoder = iniciarListenerDivisorPoderMesa((valor) => setDivisorPoderMesa(valor));
        return () => { if (unsubCenario) unsubCenario(); if (unsubDivisorPoder) unsubDivisorPoder(); };
    }, [mesaId, setCenario, setDivisorPoderMesa]);

    useEffect(() => {
        if (!mesaId || !userLogado || !pronto) return;
        const unsubConnected = iniciarSistemaDePresenca(mesaId, userLogado);
        const unsubPresenca = iniciarListenerPresenca(mesaId, (dados) => {
            setJogadoresOnline(Object.keys(dados || {}));
        });
        return () => {
            if (unsubConnected) unsubConnected();
            if (unsubPresenca) unsubPresenca();
            removerPresencaImediata(mesaId, userLogado);
        };
    }, [mesaId, userLogado, pronto, setJogadoresOnline]);

    const entrarComPersonagem = async (nome) => {
        if (!nome) return;
        const nomeSanitizado = sanitizarNome(nome);
        const novaLista = [nomeSanitizado, ...meusPersonagens.filter(n => n !== nomeSanitizado)].slice(0, 5);
        setMeusPersonagens(novaLista);
        try {
            localStorage.setItem('rpg_historico_personagens', JSON.stringify(novaLista));
            localStorage.setItem('rpgNome', nomeSanitizado);
        } catch (e) { /* sem localStorage */ }
        // Começa da ficha padrão (mesmo fluxo da aba Perfil): sem isto, depois de "✏️ Trocar" o
        // personagem novo herdava a ficha do anterior (e os campos que o Firebase não guarda, como
        // listas vazias, "vazavam" de um personagem para o outro).
        // 🔒 Antes de limpar a ficha: derruba a confirmação do personagem anterior e cancela qualquer salvamento agendado.
        resetSincronizacaoFicha();
        resetFicha();
        setMeuNome(nomeSanitizado);
        setPronto(true);
        try {
            const leitura = await lerFichaDoFirebaseSeguro(nomeSanitizado);
            let dados = leitura.dados;
            // 🔒 Só confirma (e libera o envio) se o servidor RESPONDEU; se a leitura falhou, a cópia local abaixo é só para ver e nada é enviado.
            if (leitura.ok) confirmarLeituraRemota(leitura.dados, nomeSanitizado);
            // A nuvem respondeu COM uma ficha: ela manda e a cópia local nunca entra (nem que a nuvem esteja pequena).
            // Cópia local só quando o servidor disse que não há ficha (personagem só deste PC) ou a leitura falhou (aí nada é enviado).
            if (!(leitura.ok && dados)) {
                try { dados = JSON.parse(localStorage.getItem('rpgFicha_' + nomeSanitizado) || 'null'); } catch (e) { dados = null; }
            }
            // Leitura tardia: se o personagem ativo já mudou enquanto esperava o servidor, esta carga não vale mais.
            if (useStore.getState().meuNome !== nomeSanitizado) return;
            if (dados && Object.keys(dados).length > 2) {
                carregarDadosFicha(dados, nomeSanitizado);
                // 🔥 Persiste imediatamente a migração de ficha.passivas -> ficha.poderes
                // (ver migrarPassivasParaPoderes), para não repeti-la a cada login.
                // 🌳 Idem para as Habilidades de dentro dos Poderes que viraram itens (core/migrarHabilidadesDoPoder.js).
                if (leitura.ok && ((Array.isArray(dados.passivas) && dados.passivas.length > 0) || temHabilidadesAntigas(dados))) {
                    salvarFirebaseImediato().catch(() => {});
                }
            }
        } catch (e) { console.warn('Falha Firebase:', e); }
    };

    const removerPersonagemDoHistorico = (nomeParaRemover, e) => {
        e.stopPropagation();
        const novaLista = meusPersonagens.filter(n => n !== nomeParaRemover);
        setMeusPersonagens(novaLista);
        try { localStorage.setItem('rpg_historico_personagens', JSON.stringify(novaLista)); } catch (e) { /* sem localStorage */ }
    };


    if (!authVerificada) return <TelaLoading texto="Verificando as chaves do Multiverso..." />;
    if (!userLogado) return <AuthScreen />;
    if (!mesaId) return <LobbyNeon />;
    if (loading || !themeReady) return <TelaLoading texto={`Sincronizando os dados da sala ${mesaId}...`} />;

    if (!pronto && !meuNome) {
        return (
            <div style={{ height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#050505', backgroundImage: 'radial-gradient(circle, #1a0b2e 0%, #000 100%)', fontFamily: 'sans-serif' }}>
                <div className="def-box fade-in" style={{ padding: '40px', maxWidth: '450px', width: '100%', textAlign: 'center', background: 'rgba(10, 10, 15, 0.95)', border: '2px solid #00ffcc', boxShadow: '0 0 30px rgba(0, 255, 204, 0.2)', borderRadius: '15px' }}>
                    <h2 style={{ color: '#00ffcc', textShadow: '0 0 10px #00ffcc', marginTop: 0, textTransform: 'uppercase', letterSpacing: '2px' }}>SALA: {mesaId}</h2>
                    <p style={{ color: '#aaa', marginBottom: '30px' }}>Escolha ou crie o seu personagem para esta sessão.</p>
                    {meusPersonagens.length > 0 && (
                        <div style={{ marginBottom: '20px', textAlign: 'left' }}>
                            <span style={{ color: '#aaa', fontSize: '0.8em', fontWeight: 'bold' }}>SEUS PERSONAGENS RECENTES:</span>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                                {meusPersonagens.map(p => (
                                    <div key={p} style={{ display: 'flex', gap: '5px' }}>
                                        <button type="button" onClick={() => entrarComPersonagem(p)} className="btn-neon btn-blue" style={{ flex: 1, margin: 0, padding: '10px', fontWeight: 'bold' }}>👤 {p}</button>
                                        <button type="button" onClick={(e) => removerPersonagemDoHistorico(p, e)} style={{ background: 'rgba(255,0,60,0.2)', border: '1px solid #ff003c', color: '#ff003c', borderRadius: '5px', padding: '0 15px', cursor: 'pointer' }} title="Apagar do Histórico">🗑️</button>
                                    </div>
                                ))}
                            </div>
                            <div style={{ position: 'relative', marginBottom: '20px', marginTop: '30px' }}><hr style={{ borderColor: '#333' }} /><span style={{ position: 'absolute', top: '-10px', left: '50%', transform: 'translateX(-50%)', background: '#0a0a0f', padding: '0 10px', color: '#666', fontSize: '0.8em' }}>OU NOVO PERSONAGEM</span></div>
                        </div>
                    )}
                    <form onSubmit={(e) => { e.preventDefault(); entrarComPersonagem(e.target.elements.nomeInput.value.trim()); }}>
                        <input className="input-neon" name="nomeInput" type="text" autoFocus placeholder="Nome (Ex: Natsu)" maxLength={50} style={{ width: '100%', boxSizing: 'border-box', padding: '15px', fontSize: '1.2em', textAlign: 'center' }}/>
                        <div style={{ display: 'flex', gap: '10px', marginTop: '20px' }}>
                            <button type="button" className="btn-neon btn-red" onClick={() => { limparFeedStore(); setMesaId(''); }} style={{ flex: 1, padding: '10px' }}>🚪 Voltar</button>
                            <button type="submit" className="btn-neon btn-green" style={{ flex: 2, padding: '10px', fontSize: '1.1em', fontWeight: 'bold' }}>Entrar na Mesa</button>
                        </div>
                    </form>
                </div>
            </div>
        );
    }

    const modoMesa = modoNavegacao === 'mesa';
    const isMapMode = abaAtiva === 'aba-mapa' || modoMesa;
    const gavetaAberta = modoMesa && abaAtiva !== 'aba-mapa';
    // Altura que a navegação ocupa no topo (a barra clássica; a faixa do hub dentro de um modo; nada nos outros).
    const alturaNavegacao = modoNavegacao === 'barra' ? '54px' : (modoNavegacao === 'hub' && abaAtiva !== ABA_HUB ? '40px' : (noCelular ? 'var(--altura-barra-celular)' : '0px'));
    const trocarPersonagem = () => { try { localStorage.removeItem('rpgNome'); localStorage.removeItem('rpg_nome'); } catch (e) { /* sem localStorage */ } setMeuNome(''); setPronto(false); };
    // O Modo Jogador (Mestre) mora na barra clássica; nos outros modos ele vem junto da sessão (menu do orbe / tela do hub).
    const sessao = <SessaoInfo aoTrocarPersonagem={trocarPersonagem} mostrarModoJogador={modoNavegacao !== 'barra'} />;
    // Fora do modo Mesa as abas abrem em tela cheia; no modo Mesa tudo (menos o Mapa) abre no painel ao lado.
    const classeAba = (id) => (modoMesa && id !== 'aba-mapa' ? 'painel-gaveta' : undefined);

    // 🔥 O GUARDIÃO ENVOLVE TODO O SISTEMA AQUI 🔥
    return (
        <ProvedorDeVozGlobal meuNome={meuNome} cenario={cenario}>
            <div className={`app-layout nav-${modoNavegacao}${gavetaAberta ? ' gaveta-aberta' : ''}`} style={{ '--altura-barra': alturaNavegacao, '--largura-gaveta': cssLarguraGaveta(larguraGaveta) }}>
                {modoNavegacao === 'barra' && <Sidebar onResetClick={() => setModalAberto(true)}>{sessao}</Sidebar>}
                {modoNavegacao === 'hub' && <BarraModoHub />}
                {(modoNavegacao === 'orbe' || modoMesa) && <OrbeNavegacao sessao={sessao} />}
                {noCelular && <BarraCelular sessao={sessao} />}
                <PaletaNavegacao />
                <AvisoModoAusente />
                {/* 🎬 Gravador único, fora das abas: trocar de aba não para a gravação */}
                <LimiteDeErro area="O Gravador" compacto><GravadorGlobal /></LimiteDeErro>
                <IndicadorGravacao />
                {gavetaAberta && <GavetaMesa />}
                {!naAbaOraculo && <BotaoSextaFeira />}
                <LimiteDeErro area="Os avisos da Sexta-Feira" compacto><AvisosSextaBalao /></LimiteDeErro>
                {!naAbaOraculo && (sextaGavetaAberta || sextaMontada) && (
                    <Suspense fallback={sextaGavetaAberta ? <div className="sexta-gaveta" role="status">Abrindo a Sexta-Feira...</div> : null}>
                        <GavetaSextaFeira aberta={sextaGavetaAberta} />
                    </Suspense>
                )}

                <div className={`main-content${isMapMode ? ' modo-mapa' : ''}`}>
                    {!isMapMode && modoNavegacao === 'barra' && <h1 className="title">RPG Anime System</h1>}
                    <AbaCarregavel id="aba-perfil" className={classeAba('aba-perfil')}><PerfilPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-config" className={classeAba('aba-config')}><ConfiguracoesPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-mestre" className={classeAba('aba-mestre')}><MestrePanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-combate" className={classeAba('aba-combate')}><PainelCombate /></AbaCarregavel>
                    <AbaCarregavel id="aba-log" className={classeAba('aba-log')}><FeedCombate /></AbaCarregavel>
                    <AbaCarregavel id="aba-mapa" sempreVisivel={modoMesa}><MapaPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-compendio" className={classeAba('aba-compendio')}><CompendioPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-oraculo" className={classeAba('aba-oraculo')}><AIPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-comunicacao" className={classeAba('aba-comunicacao')}><ComunicacaoPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-Ficha Def" className={classeAba('aba-Ficha Def')}><MarcadosPanel /></AbaCarregavel>
                    <AbaCarregavel id="aba-grimorio" className={classeAba('aba-grimorio')}><GrimorioPanel /></AbaCarregavel>
                    {modoNavegacao === 'hub' && <AbaCarregavel id={ABA_HUB}><HubNavegacao sessao={sessao} /></AbaCarregavel>}
                </div>
                                <ModalConfirm isOpen={modalAberto} onClose={() => setModalAberto(false)} />
            </div>
        </ProvedorDeVozGlobal>
    );
}