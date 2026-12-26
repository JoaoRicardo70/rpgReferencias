import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import { novoPicoFuria } from '../../core/furia';
import useArremessoAutomatico from '../mapa/useArremessoAutomatico';
import useExpansoesDeDominio from '../../hooks/useExpansoesDeDominio';
import useAdaptacaoPorTipo from '../../hooks/useAdaptacaoPorTipo';
import useGolpesNaLuta from '../../hooks/useGolpesNaLuta';
import useSistemaNervoso from '../../hooks/useSistemaNervoso';
import useAurasNoChao from '../../hooks/useAurasNoChao';
import useSentirPresenca from '../../hooks/useSentirPresenca';
import useArquivoSingularidade from '../../hooks/useArquivoSingularidade';

// ⚙️ Efeitos que precisam rodar o tempo todo, em qualquer aba (as abas fora da tela são desmontadas pra navegação ficar leve):
//  - Fúria Berserker: o pico de Vida perdida (ficha.combate.furiaMax) acompanha a Vida mesmo com a aba Ataque fechada;
//  - Arremesso automático (app do Mestre), para acontecer com o Mapa fechado;
//  - Aviso da decisão do Mestre: "O Mestre aprovou/recusou seu pedido" (Sexta-Feira) aparece onde quer que você esteja.
export default function EfeitosDeFundo() {
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFicha = useStore(s => s.updateFicha);
    const meuNome = useStore(s => s.meuNome);
    const sextaFeiraDecisoes = useStore(s => s.sextaFeiraDecisoes);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    useArremessoAutomatico(); // só age no app do Mestre
    useGolpesNaLuta(); // ⚔️ gatilho "quando qualquer um acertar um golpe na luta"
    useAdaptacaoPorTipo(); // 🧬 resistência que cresce com golpes do mesmo tipo
    useSistemaNervoso(); // 🧠 cria, solta e cobra os Nervos do Sistema Nervoso
    useAurasNoChao(); // 📍 áreas fixas no chão: abre, conta as rodadas e desfaz
    useSentirPresenca(); // 📡 avisa quem sente presenças escondidas
    useArquivoSingularidade(); // 🌌 A Singularidade registra o que vê sendo usado na luta (o Mestre confirma)
    useExpansoesDeDominio(); // 🌀 abre, aplica e desfaz as Expansões de Domínio (próprias; NPCs no app do Mestre)

    useEffect(() => {
        const pico = novoPicoFuria(minhaFicha);
        if (pico === null) return;
        updateFicha(f => { if (!f.combate) f.combate = {}; f.combate.furiaMax = pico; });
        salvarFichaSilencioso();
    }, [minhaFicha, updateFicha]);

    // Só decisões NOVAS (de depois de o app abrir) e do próprio jogador.
    const montadoEmRef = useRef(Date.now());
    const decisoesVistasRef = useRef(new Set());
    useEffect(() => {
        Object.entries(sextaFeiraDecisoes || {}).forEach(([id, d]) => {
            if (!d || decisoesVistasRef.current.has(id)) return;
            decisoesVistasRef.current.add(id);
            if (Number(d.em) < montadoEmRef.current || sanitizarNome(d.solicitante || '') !== sanitizarNome(meuNome || '')) return;
            adicionarAviso(d.aprovado ? `✅ O Mestre aprovou "${d.nomeCriacao}". Já está na sua ficha.` : `❌ O Mestre recusou "${d.nomeCriacao}".`, d.aprovado ? 'info' : 'alerta');
        });
    }, [sextaFeiraDecisoes, meuNome, adicionarAviso]);

    return null;
}
