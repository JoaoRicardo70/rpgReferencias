// 🌌 A Singularidade "vê": o que os outros usam num golpe da luta em que o portador está entra no Arquivo dele como visto (pendente),
// e o Mestre confirma depois (core/singularidade.js). Quem age é o app do próprio portador, para a própria ficha.
// O marco (o último golpe já lido) fica na ficha, como em useGolpesNaLuta; fora da luta ele some e a próxima começa do zero.
// Expansões de Domínio: toda Expansão que outro abre na cena do portador entra no Arquivo já conhecida (desbloqueia sem gastar Despertar).
// Montado em EfeitosDeFundo (qualquer aba).
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { chaveAgoraDoFeed, salvarFichaSilencioso } from '../services/firebase-sync';
import { estaNaLuta, JANELA_GOLPES_MS } from '../core/golpesNaLuta';
import { ehNomeFantasma } from '../core/ilusoes';
import { percepcaoDoCego } from '../core/percepcaoCega';
import { ehASingularidade, golpesParaOArquivo, registrarVisto, registrarExpansaoVista, expansoesQueVejo, arquivoDaSingularidade } from '../core/singularidade';

export default function useArquivoSingularidade() {
    const feed = useStore(s => s.feedCombate);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const meuMarco = useRef({ nome: '', chave: '' }); // o mais novo já lido aqui: uma cópia antiga da ficha não faz ler de novo
    const personagens = useStore(s => s.personagens);
    const cenaAtiva = useStore(s => (s.cenario && s.cenario.ativa) || 'default');
    const esperandoCenario = useStore(s => s.esperandoCenario);
    const expansoesJaVistas = useRef(new Set()); // `${eu}|${dono}|${id}` já gravadas nesta sessão (não regrava a cada mudança da mesa)

    // 🌀 Expansões vistas: abertas por outros na cena em que o meu token está.
    useEffect(() => {
        if (esperandoCenario || !meuNome || !minhaFicha || !ehASingularidade(minhaFicha)) return;
        const eu = sanitizarNome(meuNome);
        // Cego que não percebe nada não vê a Expansão (o Mapa também não a desenha para ele).
        const st = useStore.getState();
        if (!st.isMestre && percepcaoDoCego(minhaFicha, meuNome, st.cenario?.percepcaoCegos?.[meuNome]) === 0) return;
        const vistas = expansoesQueVejo({ ...(personagens || {}), [eu]: minhaFicha }, eu, cenaAtiva)
            .filter(v => !ehNomeFantasma(v.dono))
            .filter(v => !expansoesJaVistas.current.has(`${eu}|${v.dono}|${v.id || v.nome}`));
        if (vistas.length === 0) return;
        // Já conhecidas no Arquivo (de outra sessão): só marca como vistas aqui, sem gravar.
        const arquivo = arquivoDaSingularidade(minhaFicha);
        const novas = vistas.filter(v => !arquivo.some(e => e.origem === 'visto' && e.estado === 'conhecido' && e.categoria === 'expansao' && e.vistaAberta === true
            && sanitizarNome(e.dono) === v.dono && (e.itemId ? String(e.itemId) === String(v.id) : e.nome.toLowerCase() === v.nome.toLowerCase())));
        vistas.forEach(v => expansoesJaVistas.current.add(`${eu}|${v.dono}|${v.id || v.nome}`));
        if (novas.length === 0) return;
        let gravou = 0;
        useStore.getState().updateFicha((f) => { novas.forEach((v) => { if (registrarExpansaoVista(f, v)) gravou++; }); });
        if (gravou > 0) {
            salvarFichaSilencioso();
            useStore.getState().adicionarAviso?.(`🌌 A Singularidade viu ${novas.map(v => `"${v.nome}"`).join(', ')}: já está no Arquivo para desbloquear (sem gastar Despertar).`, 'info');
        }
    }, [personagens, minhaFicha, meuNome, cenaAtiva, esperandoCenario]);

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
