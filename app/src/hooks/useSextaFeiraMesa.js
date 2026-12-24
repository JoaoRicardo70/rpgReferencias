import { useEffect, useRef, useState } from 'react';
import { ref, onValue, set, query, limitToLast } from 'firebase/database';
import { db } from '../services/firebase-config';
import useStore, { loreCapitulosPresentePadrao, loreCapitulosFuturoPadrao } from '../stores/useStore';
import { normalizarRegistros, MODELO_GEMINI_PADRAO } from '../core/sextaFeira';
import { lerConfigPessoal, gravarConfigPessoal, chaveLocalPessoal, donoDaChave } from '../core/chavesSexta';
import { aoTrocarModeloGemini } from '../services/sextaFeiraIA';
import { escutarRecados } from '../services/recadosSexta';
import { notificar } from '../services/notificacoes';
import { dadosDaPersona } from '../core/personasIA';

// 🤖 SEXTA-FEIRA NA MESA — montado uma vez no App.
//  - Config (mesas/{mesaId}/sextaFeira/config): chave do Gemini + modelo, cadastrados pelo Mestre (e se ele empresta aos jogadores).
//  - Chave própria de quem joga: só no localStorage (core/chavesSexta.js); o store junta as duas.
//  - Registros Akáshicos (mesas/{mesaId}/sextaFeira/registros): antes viviam só no navegador de
//    cada um. Agora são da mesa: todos recebem, só Mestre/Co-Mestre gravam (com debounce).
//    Se a mesa ainda não tem Registros, o primeiro Mestre que abrir sobe os que tem no navegador.
//    Antes de trocar os Registros locais pelos da mesa, uma cópia de segurança dos locais fica
//    em localStorage (rpgSextaFeira_backupLocal), sem nunca ser sobrescrita.

const DEBOUNCE_REGISTROS_MS = 800;
// Escuta recusada (ex.: regras do banco ainda sem o nó "sextaFeira"): o Firebase encerra a escuta
// de vez, então ela é refeita depois deste intervalo, sem precisar de F5.
const ESPERA_NOVA_ESCUTA_MS = 15000;
const CHAVE_BACKUP_LOCAL = 'rpgSextaFeira_backupLocal';

function caminhoRegistros(mesaId) { return `mesas/${mesaId}/sextaFeira/registros`; }

function serializarRegistros(presente, futuro) {
    return JSON.stringify({ presente, futuro });
}

function guardarBackupLocalUmaVez() {
    try {
        if (localStorage.getItem(CHAVE_BACKUP_LOCAL)) return;
        const presente = localStorage.getItem('rpgSextaFeira_capitulos');
        const futuro = localStorage.getItem('rpgSextaFeira_capitulosFuturo');
        if (!presente && !futuro) return;
        localStorage.setItem(CHAVE_BACKUP_LOCAL, JSON.stringify({ salvoEm: Date.now(), presente, futuro }));
    } catch (e) { /* sem localStorage: segue sem backup */ }
}

export default function useSextaFeiraMesa() {
    const mesaId = useStore(s => s.mesaId);
    const isMestre = useStore(s => s.isMestre);
    const setSextaFeiraConfig = useStore(s => s.setSextaFeiraConfig);
    const setSextaFeiraConfigPessoal = useStore(s => s.setSextaFeiraConfigPessoal);
    const setSextaRecados = useStore(s => s.setSextaRecados);
    const meuNome = useStore(s => s.meuNome);
    const userLogado = useStore(s => s.userLogado);
    const setRegistrosCompartilhados = useStore(s => s.setRegistrosCompartilhados);
    const aplicarRegistrosRemotos = useStore(s => s.aplicarRegistrosRemotos);
    const [tentativaConfig, setTentativaConfig] = useState(0);
    const [tentativaRegistros, setTentativaRegistros] = useState(0);
    const [tentativaMemoria, setTentativaMemoria] = useState(0);
    const setSextaFeiraMemoria = useStore(s => s.setSextaFeiraMemoria);
    const [tentativaPendentes, setTentativaPendentes] = useState(0);
    const [tentativaRecados, setTentativaRecados] = useState(0);
    const [tentativaDecisoes, setTentativaDecisoes] = useState(0);
    const setSextaFeiraPendentes = useStore(s => s.setSextaFeiraPendentes);
    const setSextaFeiraDecisoes = useStore(s => s.setSextaFeiraDecisoes);

    // Último estado dos Registros que veio do Firebase (ou que foi gravado lá), serializado —
    // evita regravar o que acabou de chegar (eco) e decide quando subir a versão local.
    const ultimoRemotoRef = useRef(null);
    const remotoCarregadoRef = useRef(false);
    const agendarEnvioRef = useRef(null);
    // De qual mesa são os Registros que estão no store agora. null = ainda são os do navegador
    // (localStorage); só esses podem ser subidos pra uma mesa que ainda não tem Registros.
    const loreOrigemRef = useRef(null);
    // Gravação recusada (ex.: regras do banco): o banco desfaz o valor local e o listener
    // dispara de novo; sem esta trava, o reenvio automático ficaria em laço. Edições de verdade
    // do Mestre continuam tentando.
    const falhouGravarRef = useRef(false);

    useEffect(() => {
        if (!mesaId || !db) { setSextaFeiraConfig(null); return undefined; }
        let timerNovaEscuta = null;
        const unsub = onValue(
            ref(db, `mesas/${mesaId}/sextaFeira/config`),
            (snap) => setSextaFeiraConfig(snap.val() || null),
            () => { timerNovaEscuta = setTimeout(() => setTentativaConfig(t => t + 1), ESPERA_NOVA_ESCUTA_MS); },
        );
        return () => { unsub(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, setSextaFeiraConfig, tentativaConfig]);

    // 🔑 A chave PRÓPRIA de quem está jogando (core/chavesSexta.js): só no navegador, pela conta logada (donoDaChave).
    // Outra aba que troque a chave avisa por `storage`, e esta acompanha.
    const dono = donoDaChave(userLogado, meuNome);
    useEffect(() => {
        setSextaFeiraConfigPessoal(lerConfigPessoal(dono));
        if (typeof window === 'undefined') return undefined;
        const k = chaveLocalPessoal(dono);
        const aoMudar = (e) => { if (k && e.key === k) setSextaFeiraConfigPessoal(lerConfigPessoal(dono)); };
        window.addEventListener('storage', aoMudar);
        return () => window.removeEventListener('storage', aoMudar);
    }, [dono, setSextaFeiraConfigPessoal]);

    // 🔁 O Google tirou do ar o modelo configurado e a Sexta trocou sozinha (services/sextaFeiraIA.js): grava a troca onde o
    // modelo antigo estava — na sua config (neste aparelho) e, se você é o Mestre, na da mesa — para não listar de novo.
    useEffect(() => aoTrocarModeloGemini(({ antigo, novo, chave }) => {
        const st = useStore.getState();
        // Só mexe na config cuja chave levou o 404, e que estava mesmo no modelo antigo (vazio = o padrão do app).
        const usava = (cfg) => !!cfg && cfg.chaveGemini === chave && (cfg.modelo ? cfg.modelo === antigo : antigo === MODELO_GEMINI_PADRAO);
        const pessoal = st.sextaFeiraConfigPessoal;
        if (usava(pessoal)) {
            const gravada = gravarConfigPessoal(dono, { ...pessoal, modelo: novo });
            if (gravada && !gravada.erro) setSextaFeiraConfigPessoal(gravada);
        }
        const daMesa = st.sextaFeiraConfigMesa;
        if (mesaId && db && st.souMestreReal && usava(daMesa)) {
            set(ref(db, `mesas/${mesaId}/sextaFeira/config/modelo`), novo).catch(() => { /* fica só nesta sessão */ });
        }
    }), [dono, mesaId, setSextaFeiraConfigPessoal]);

    // 📨 Recados que a Sexta entregou para mim (core/recadosSexta.js): sempre escutando, mesmo com a Sexta fechada.
    // Recado novo vira notificação (com o app em segundo plano); a conversa o coloca no chat quando abrir.
    useEffect(() => {
        setSextaRecados([]);
        if (!mesaId || !meuNome) return undefined;
        const vistos = new Set();
        let timerNovaEscuta = null;
        const parar = escutarRecados(mesaId, meuNome, (lista) => {
            setSextaRecados(lista);
            lista.filter(r => !vistos.has(r.id)).forEach((r) => {
                vistos.add(r.id);
                notificar({ titulo: `📨 Recado de ${r.de}`, corpo: `${dadosDaPersona(r.persona).nome}: ${r.texto}`.slice(0, 140), tag: `recado-${r.id}`, preferencia: 'notificarRecados' });
            });
        }, () => { timerNovaEscuta = setTimeout(() => setTentativaRecados(t => t + 1), ESPERA_NOVA_ESCUTA_MS); });
        return () => { parar(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, meuNome, setSextaRecados, tentativaRecados]);

    // Ao trocar de mesa (ou sair dela), a config e a memória da mesa anterior não valem mais.
    useEffect(() => () => { setSextaFeiraConfig(null); setSextaFeiraMemoria({}); }, [mesaId, setSextaFeiraConfig, setSextaFeiraMemoria]);

    // 🛠️ Pedidos de criação dos jogadores (só o Mestre escuta: é quem aprova).
    useEffect(() => {
        if (!mesaId || !db || !isMestre) { setSextaFeiraPendentes({}); return undefined; }
        let timerNovaEscuta = null;
        const unsub = onValue(
            ref(db, `mesas/${mesaId}/sextaFeira/pendentes`),
            (snap) => setSextaFeiraPendentes(snap.val() || {}),
            () => { timerNovaEscuta = setTimeout(() => setTentativaPendentes(t => t + 1), ESPERA_NOVA_ESCUTA_MS); },
        );
        return () => { unsub(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, isMestre, setSextaFeiraPendentes, tentativaPendentes]);

    // Decisões recentes do Mestre (o jogador vê o aviso das dele).
    useEffect(() => {
        if (!mesaId || !db) { setSextaFeiraDecisoes({}); return undefined; }
        let timerNovaEscuta = null;
        const unsub = onValue(
            query(ref(db, `mesas/${mesaId}/sextaFeira/decisoes`), limitToLast(20)),
            (snap) => setSextaFeiraDecisoes(snap.val() || {}),
            () => { timerNovaEscuta = setTimeout(() => setTentativaDecisoes(t => t + 1), ESPERA_NOVA_ESCUTA_MS); },
        );
        return () => { unsub(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, setSextaFeiraDecisoes, tentativaDecisoes]);

    // 📌 Memória permanente da mesa (fatos gravados pelo Mestre).
    useEffect(() => {
        if (!mesaId || !db) return undefined;
        let timerNovaEscuta = null;
        const unsub = onValue(
            ref(db, `mesas/${mesaId}/sextaFeira/memoria`),
            (snap) => setSextaFeiraMemoria(snap.val() || {}),
            () => { timerNovaEscuta = setTimeout(() => setTentativaMemoria(t => t + 1), ESPERA_NOVA_ESCUTA_MS); },
        );
        return () => { unsub(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, setSextaFeiraMemoria, tentativaMemoria]);

    useEffect(() => {
        remotoCarregadoRef.current = false;
        ultimoRemotoRef.current = null;
        falhouGravarRef.current = false;
        setRegistrosCompartilhados(false);
        if (!mesaId || !db) return undefined;
        let timerNovaEscuta = null;
        const unsub = onValue(ref(db, caminhoRegistros(mesaId)), (snap) => {
            remotoCarregadoRef.current = true;
            const normalizado = normalizarRegistros(snap.val());
            if (!normalizado) {
                setRegistrosCompartilhados(false);
                if (loreOrigemRef.current && loreOrigemRef.current !== mesaId) {
                    // O store ainda tem os Registros de OUTRA mesa: nunca os copia pra esta.
                    // Começa dos padrões; a primeira edição do Mestre cria os Registros daqui.
                    ultimoRemotoRef.current = serializarRegistros(loreCapitulosPresentePadrao, loreCapitulosFuturoPadrao);
                    aplicarRegistrosRemotos({ presente: loreCapitulosPresentePadrao, futuro: loreCapitulosFuturoPadrao });
                    loreOrigemRef.current = mesaId;
                    return;
                }
                // Mesa sem Registros (ou apagados): o Mestre sobe os que tem aqui.
                ultimoRemotoRef.current = null;
                if (agendarEnvioRef.current && !falhouGravarRef.current) agendarEnvioRef.current();
                return;
            }
            guardarBackupLocalUmaVez();
            const presente = normalizado.presente.length ? normalizado.presente : loreCapitulosPresentePadrao;
            const futuro = normalizado.futuro.length ? normalizado.futuro : loreCapitulosFuturoPadrao;
            ultimoRemotoRef.current = serializarRegistros(presente, futuro);
            aplicarRegistrosRemotos({ presente, futuro });
            loreOrigemRef.current = mesaId;
            setRegistrosCompartilhados(true);
        }, () => {
            // Leitura recusada: os Registros continuam locais e a escuta é refeita depois.
            timerNovaEscuta = setTimeout(() => setTentativaRegistros(t => t + 1), ESPERA_NOVA_ESCUTA_MS);
        });
        return () => { unsub(); if (timerNovaEscuta) clearTimeout(timerNovaEscuta); };
    }, [mesaId, setRegistrosCompartilhados, aplicarRegistrosRemotos, tentativaRegistros]);

    useEffect(() => {
        if (!mesaId || !isMestre || !db) { agendarEnvioRef.current = null; return undefined; }
        let timer = null;

        const gravarAgora = () => {
            timer = null;
            const s = useStore.getState();
            const json = serializarRegistros(s.loreCapitulosPresente, s.loreCapitulosFuturo);
            if (json === ultimoRemotoRef.current) return;
            const anterior = ultimoRemotoRef.current;
            const falhou = (err) => {
                // Libera uma nova tentativa na próxima edição.
                if (ultimoRemotoRef.current === json) ultimoRemotoRef.current = anterior;
                falhouGravarRef.current = true;
                console.error('[Sexta-Feira] Falha ao salvar os Registros na mesa:', err);
            };
            ultimoRemotoRef.current = json;
            loreOrigemRef.current = mesaId;
            try {
                // JSON.parse(json) descarta campos undefined, que o Realtime Database recusa.
                set(ref(db, caminhoRegistros(mesaId)), {
                    ...JSON.parse(json),
                    atualizadoEm: Date.now(),
                    atualizadoPor: s.meuNome || '',
                }).then(() => { falhouGravarRef.current = false; }).catch(falhou);
            } catch (err) { falhou(err); }
        };

        const agendarEnvio = () => {
            if (!remotoCarregadoRef.current) return;
            const s = useStore.getState();
            if (serializarRegistros(s.loreCapitulosPresente, s.loreCapitulosFuturo) === ultimoRemotoRef.current) return;
            if (timer) clearTimeout(timer);
            timer = setTimeout(gravarAgora, DEBOUNCE_REGISTROS_MS);
        };
        agendarEnvioRef.current = agendarEnvio;
        agendarEnvio();

        const unsub = useStore.subscribe((estado, anterior) => {
            if (estado.loreCapitulosPresente !== anterior.loreCapitulosPresente || estado.loreCapitulosFuturo !== anterior.loreCapitulosFuturo) agendarEnvio();
        });
        return () => {
            unsub();
            agendarEnvioRef.current = null;
            if (!timer) return;
            clearTimeout(timer);
            // Não perde a última edição ao sair da aba/app, mas nunca grava depois de deixar de
            // ser Mestre nem na mesa errada (isMestre chega atrasado ao trocar de mesa).
            const s = useStore.getState();
            if ((s.souMestreReal || s.isMestre) && s.mesaId === mesaId) gravarAgora();
        };
    }, [mesaId, isMestre]);
}
