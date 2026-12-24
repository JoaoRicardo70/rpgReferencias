// ⚔️ Dispara o gatilho `golpeNaLuta` (core/golpesNaLuta.js) a cada golpe novo no Feed. Quem age: o app do dono, para a própria ficha;
// para os NPCs, só o app do criador da mesa (com dois Mestres, contaria em dobro). Montado em EfeitosDeFundo (qualquer aba).
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { chaveAgoraDoFeed, enviarParaFeed, salvarFichaSilencioso } from '../services/firebase-sync';
import { dispararEventoEmPersonagem, dispararEventoMeu, textoDosEventos } from '../services/gatilhosEventos';
import { EVENTO_GOLPE_NA_LUTA, estaNaLuta, golpesDepoisDe, temGatilhoDeGolpeNaLuta } from '../core/golpesNaLuta';
import { ehNpc } from '../core/tipoPersonagem';

export default function useGolpesNaLuta() {
    const feed = useStore(s => s.feedCombate);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cuidoDosNpcs = useStore(s => !!s.isMestre && !!s.userLogado && s.userLogado === s.mesaCriador);
    const meuMarco = useRef({ nome: '', chave: '' }); // o mais novo já contado aqui: uma cópia antiga da ficha não faz contar de novo
    const marcosNpc = useRef(new Map()); // NPC -> última chave contada nesta sessão

    // A própria ficha: o marco fica nela.
    useEffect(() => {
        if (!meuNome || !minhaFicha) return;
        const st = useStore.getState();
        const salvo = (minhaFicha.combate && minhaFicha.combate.golpesVistos) || '';
        const visto = meuMarco.current.nome === meuNome ? meuMarco.current.chave : '';
        const gravarMarco = (chave) => {
            meuMarco.current = { nome: meuNome, chave };
            st.updateFicha((f) => {
                if (chave) { if (!f.combate) f.combate = {}; f.combate.golpesVistos = chave; } else if (f.combate) delete f.combate.golpesVistos;
            });
            salvarFichaSilencioso();
        };
        if (!estaNaLuta(minhaFicha) || !temGatilhoDeGolpeNaLuta(minhaFicha)) { if (salvo || visto) gravarMarco(''); return; }
        const marco = visto > salvo ? visto : salvo;
        if (!marco) { const agora = chaveAgoraDoFeed(); if (agora) gravarMarco(agora); return; }
        const novos = golpesDepoisDe(feed, marco);
        if (novos.length === 0) { if (marco > salvo) gravarMarco(marco); return; } // cópia antiga chegou: devolve o marco certo à ficha
        gravarMarco(novos[novos.length - 1]);
        novos.forEach((chave) => {
            const texto = textoDosEventos(dispararEventoMeu({ tipo: EVENTO_GOLPE_NA_LUTA }, { eventoId: `golpe:${chave}` }));
            if (texto) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto });
        });
    }, [feed, minhaFicha, meuNome]);

    useEffect(() => {
        const marcos = marcosNpc.current;
        if (!cuidoDosNpcs) { marcos.clear(); return; }
        const eu = sanitizarNome(meuNome || '');
        Object.entries(personagens || {}).forEach(([nome, ficha]) => {
            if (nome === eu || !ehNpc(ficha)) return;
            if (!estaNaLuta(ficha) || !temGatilhoDeGolpeNaLuta(ficha)) { marcos.delete(nome); return; }
            const marco = marcos.get(nome);
            if (!marco) { const agora = chaveAgoraDoFeed(); if (agora) marcos.set(nome, agora); return; }
            const novos = golpesDepoisDe(feed, marco);
            if (novos.length === 0) return;
            marcos.set(nome, novos[novos.length - 1]);
            novos.forEach((chave) => {
                const texto = textoDosEventos(dispararEventoEmPersonagem(nome, { tipo: EVENTO_GOLPE_NA_LUTA }, { eventoId: `golpe:${chave}` }));
                if (texto) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto });
            });
        });
    }, [feed, personagens, meuNome, cuidoDosNpcs]);
}
