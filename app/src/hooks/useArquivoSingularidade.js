// 🌌 A Singularidade "vê": o que os outros usam num golpe da luta em que o portador está entra no Arquivo dele como visto (pendente),
// e o Mestre confirma depois (core/singularidade.js). Quem age é o app do próprio portador, para a própria ficha.
// O marco (o último golpe já lido) fica na ficha, como em useGolpesNaLuta; fora da luta ele some e a próxima começa do zero.
// Montado em EfeitosDeFundo (qualquer aba).
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { chaveAgoraDoFeed, salvarFichaSilencioso } from '../services/firebase-sync';
import { estaNaLuta, JANELA_GOLPES_MS } from '../core/golpesNaLuta';
import { ehNomeFantasma } from '../core/ilusoes';
import { ehASingularidade, golpesParaOArquivo, registrarVisto } from '../core/singularidade';

export default function useArquivoSingularidade() {
    const feed = useStore(s => s.feedCombate);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const meuMarco = useRef({ nome: '', chave: '' }); // o mais novo já lido aqui: uma cópia antiga da ficha não faz ler de novo

    useEffect(() => {
        if (!meuNome || !minhaFicha || !ehASingularidade(minhaFicha)) return;
        const st = useStore.getState();
        const salvo = (minhaFicha.singularidade && minhaFicha.singularidade.marcoVisto) || '';
        const lido = meuMarco.current.nome === meuNome ? meuMarco.current.chave : '';
        const gravarMarco = (chave, golpes = []) => {
            meuMarco.current = { nome: meuNome, chave };
            st.updateFicha((f) => {
                if (!f.singularidade || typeof f.singularidade !== 'object') f.singularidade = {};
                golpes.forEach((g) => {
                    const dono = sanitizarNome(g.nome);
                    g.capacidadesUsadas.forEach((c) => { if (c && typeof c === 'object') registrarVisto(f, { dono, tipo: c.tipo, id: c.id, nome: c.nome, categoria: c.categoria }); });
                });
                if (chave) f.singularidade.marcoVisto = chave; else delete f.singularidade.marcoVisto;
            });
            salvarFichaSilencioso();
        };
        if (!estaNaLuta(minhaFicha)) { if (salvo || lido) gravarMarco(''); return; }
        const marco = lido > salvo ? lido : salvo;
        if (!marco) { const agora = chaveAgoraDoFeed(); if (agora) gravarMarco(agora); return; }
        const agora = Date.now();
        const novos = golpesParaOArquivo(feed, marco, meuNome);
        if (novos.length === 0) { if (marco > salvo) gravarMarco(marco); return; } // cópia antiga chegou: devolve o marco certo à ficha
        const validos = novos.filter(g => !ehNomeFantasma(g.nome) && !(g.ts != null && agora - Number(g.ts) > JANELA_GOLPES_MS));
        gravarMarco(novos[novos.length - 1]._chave, validos);
    }, [feed, minhaFicha, meuNome]);
}
