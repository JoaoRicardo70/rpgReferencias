import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import useStore from '../stores/useStore';
import {
    fotoCompleta, avisosNovos, escolherAvisos, avisoVencido, juntarAvisos, textoFaladoDoAviso, avisosFalados, definirAvisosFalados, assinarAvisosFalados,
    DURACAO_AVISO, DURACAO_AVISO_LONGO, CARENCIA_AVISOS,
} from '../core/avisosSexta';
import { personaAtiva, dadosDaPersona } from '../core/personasIA';
import { TAG_AVISO_VEZ, URL_VOLTEI } from '../core/modoAusente';
import { mapaEstaNaTela } from '../core/navegacao';
import { modoNavegacaoEfetivo } from '../core/telaCelular';
import { lerConfig } from '../core/configuracoes';
import { falar, estaFalando } from '../services/falaSexta';
import { lerChamada } from '../services/chamadaSexta';
import { notificar } from '../services/notificacoes';

const FALAS_LEMBRADAS = 12;
export const ESPERA_FOTO_MS = 300; // várias mudanças seguidas (um golpe mexe em Vida, escudo, estado e Feed) viram uma foto só
const SEM_NINGUEM = null;

// O tabuleiro 3D mostra os avisos dentro dele; o balão do resto do app fica quieto enquanto o 3D está na tela.
let tabuleiros = 0;
const ouvintes = new Set();
const mudarTabuleiros = (n) => { tabuleiros += n; ouvintes.forEach(fn => fn()); };
const assinarTabuleiros = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
const temTabuleiro = () => tabuleiros > 0;
export function useTabuleiroNaTela() {
    const montado = useSyncExternalStore(assinarTabuleiros, temTabuleiro, temTabuleiro);
    const naAba = useStore(s => mapaEstaNaTela(s.abaAtiva, modoNavegacaoEfetivo(s.modoNavegacao, s.naTelaDeCelular)));
    return montado && naAba;
}
export function useRegistrarTabuleiro() {
    useEffect(() => { mudarTabuleiros(1); return () => mudarTabuleiros(-1); }, []);
}

// Fala os avisos com a voz dela. Nunca corta uma resposta nem entra no meio da chamada 📞: aí o aviso fica só na tela.
function falarAvisos(textos, persona) {
    try {
        if (estaFalando() || lerChamada().emChamada) return;
        const falado = textos.map(textoFaladoDoAviso).filter(Boolean).join(' ');
        if (falado) falar(falado, { persona });
    } catch (e) { /* sem voz */ }
}

// 🔔 Os avisos da Sexta-Feira (core/avisosSexta.js) para uma parte da tela. `ativo`: esta parte mostra agora (a outra fica quieta).
export function useAvisosSexta({ ativo = true } = {}) {
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const mesaId = useStore(s => s.mesaId);
    const resumoTurno = useStore(s => s.resumoTurnoMapa);
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => (s.isMestre ? s.personagens : SEM_NINGUEM));
    const feed = useStore(s => s.feedCombate);
    const esperando = useStore(s => s.esperandoCenario); // a mesa ainda não chegou do Firebase: nada do que está aqui é de agora
    const dono = useStore(s => s.fichaDono); // muda quando a ficha de verdade chega no lugar da em branco
    const escolhida = useStore(s => s.personaIAEscolhida);
    const persona = personaAtiva({ isMestre: !!isMestre, escolhida });
    const [avisos, setAvisos] = useState([]);
    const falados = useSyncExternalStore(assinarAvisosFalados, avisosFalados, avisosFalados);
    const fotoAnterior = useRef(null);
    const comecouEm = useRef(Date.now());
    const vistos = useRef(new Map());
    const ditas = useRef([]);
    const timers = useRef(new Map());
    const espera = useRef(null);
    const agoraRef = useRef({});
    agoraRef.current = { isMestre: !!isMestre, persona };

    const tirar = useCallback((id) => {
        setAvisos(lista => lista.filter(a => a.id !== id));
        const t = timers.current.get(id);
        if (t) { clearTimeout(t); timers.current.delete(id); }
    }, []);
    const limpar = useCallback(() => {
        timers.current.forEach(t => clearTimeout(t));
        timers.current.clear();
        setAvisos(lista => (lista.length ? [] : lista));
    }, []);

    // Outra mesa, outro personagem, outro papel, ou a mesa ou a ficha acabou de chegar: começa do zero, com a carência de novo.
    useEffect(() => {
        fotoAnterior.current = null;
        comecouEm.current = Date.now();
        vistos.current.clear();
        limpar();
    }, [mesaId, meuNome, isMestre, esperando, dono, limpar]);
    useEffect(() => {
        if (ativo) return;
        clearTimeout(espera.current);
        espera.current = null;
        limpar();
    }, [ativo, limpar]);

    useEffect(() => {
        // Parte da tela que não mostra: nem calcula. Quando for a vez dela, a primeira foto não avisa nada.
        if (!ativo || esperando) { fotoAnterior.current = null; return; }
        if (espera.current) return; // já há uma foto marcada, e ela lê o estado da hora
        espera.current = setTimeout(() => {
            espera.current = null;
            const contexto = agoraRef.current;
            const nivel = lerConfig().avisosSexta;
            if (nivel === 'nada' || !useStore.getState().meuNome) { fotoAnterior.current = null; return; }
            const s = useStore.getState();
            const agora = fotoCompleta({ minhaFicha: s.minhaFicha, meuNome: s.meuNome, resumoTurno: s.resumoTurnoMapa, personagens: s.personagens, feed: s.feedCombate, isMestre: contexto.isMestre, antes: fotoAnterior.current });
            const antes = fotoAnterior.current;
            fotoAnterior.current = agora;
            setAvisos(lista => (lista.some(a => avisoVencido(a, agora)) ? lista.filter(a => !avisoVencido(a, agora)) : lista));
            // Nos primeiros instantes a ficha ainda troca de cópia (local → Firebase): só guarda a foto, sem avisar.
            if (Date.now() - comecouEm.current < CARENCIA_AVISOS) return;
            const novos = escolherAvisos(
                avisosNovos(antes, agora, { isMestre: contexto.isMestre, persona: contexto.persona, recentes: ditas.current }),
                { nivel, vistos: vistos.current },
            );
            if (!novos.length) return;
            ditas.current = [...ditas.current, ...novos.map(a => a.texto)].slice(-FALAS_LEMBRADAS);
            const daVez = novos.some(a => a.tipo === 'vez' || a.tipo === 'proximo');
            setAvisos(lista => juntarAvisos(lista.filter(a => !(daVez && (a.tipo === 'vez' || a.tipo === 'proximo'))), novos));
            novos.forEach((a) => {
                timers.current.set(a.id, setTimeout(() => tirar(a.id), ['perigo', 'destaque'].includes(a.nivel) ? DURACAO_AVISO_LONGO : DURACAO_AVISO));
            });
            if (avisosFalados()) falarAvisos(novos.map(a => a.texto), contexto.persona);
            // 📱 App em segundo plano: a vez vira notificação. Com o modo ausente ligado quem avisa é components/mapa/AvisosDeAusente.jsx.
            const vez = novos.find(a => a.tipo === 'vez');
            if (vez && !useStore.getState().modoAusente) {
                const p = dadosDaPersona(contexto.persona);
                notificar({ titulo: `${p.icone} ${p.nome}: sua vez!`, corpo: [textoFaladoDoAviso(vez.texto), vez.detalhe].filter(Boolean).join(' '), tag: TAG_AVISO_VEZ, preferencia: 'notificarSexta', url: URL_VOLTEI });
            }
        }, ESPERA_FOTO_MS);
    }, [ativo, esperando, mesaId, isMestre, minhaFicha, meuNome, resumoTurno, personagens, feed, tirar]);

    // Ao sair da tela, nenhum aviso fica com timer pendurado.
    useEffect(() => {
        const mapa = timers.current;
        return () => { clearTimeout(espera.current); espera.current = null; mapa.forEach(t => clearTimeout(t)); mapa.clear(); };
    }, []);

    const alternarVoz = useCallback((e) => {
        definirAvisosFalados(!avisosFalados());
        if (e && e.detail > 0) e.currentTarget.blur();
    }, []);
    // O botão do aviso abre a conversa e manda a pergunta (ou a ordem, que ela confirma antes de fazer).
    const perguntar = useCallback((aviso) => {
        useStore.getState().pedirParaSexta(aviso.pergunta);
        tirar(aviso.id);
    }, [tirar]);
    return { avisos, persona, falados, tirar, perguntar, alternarVoz };
}
