// 🎖️ Pontos de Prestígio em lote (Painel do Mestre). A regra fica em core/prestigioDistribuicao.js.
import { ref, runTransaction } from 'firebase/database';
import { db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarFichaSilencioso } from './firebase-sync';
import { ehNomeFantasma } from '../core/ilusoes';
import { getPontosPrestigioDisponiveis, somarPontosPrestigio } from '../core/prestigioDistribuicao';
import { registrarPrestigio } from './prestigioHistorico';

// Soma `delta` (negativo = tira) nos Pontos de Prestígio disponíveis de cada personagem.
// A própria ficha muda no store (e salva com debounce); as outras, por transação no Firebase
// (não sobrescreve o que o dono gravou no mesmo instante). O que mudou vai para o histórico com `motivo` e `detalhe`.
// Devolve { feitos: [nomes], falhas: [nomes] }.
export async function concederPrestigioEmLote(nomes, delta, { motivo, detalhe } = {}) {
    const saida = { feitos: [], falhas: [] };
    const st = useStore.getState();
    const d = Math.trunc(Number(delta) || 0);
    if (!st.isMestre || !d || !Array.isArray(nomes)) return saida;
    const meu = sanitizarNome(st.meuNome || '');
    const { mesaId } = st;
    const registrar = (personagem, antes) => { registrarPrestigio({ personagem, antes, depois: somarPontosPrestigio(antes, d) }, { mesaId, origem: 'lote', motivo, detalhe }); };
    const unicos = [...new Set(nomes.filter(n => n && !ehNomeFantasma(n)))];

    for (const nome of unicos) {
        // Trocou de mesa no meio do lote: não mexe em quem tem o mesmo nome na outra.
        if (useStore.getState().mesaId !== mesaId) { saida.falhas.push(nome); continue; }
        const chave = sanitizarNome(nome);
        if (chave && chave === meu) {
            const antes = getPontosPrestigioDisponiveis(useStore.getState().minhaFicha);
            st.updateFicha((f) => { f.prestigioPontosDisponiveis = somarPontosPrestigio(f.prestigioPontosDisponiveis, d); });
            salvarFichaSilencioso();
            registrar(nome, antes);
            saida.feitos.push(nome);
            continue;
        }
        const { personagens } = useStore.getState();
        if (!db || !mesaId || !chave) { saida.falhas.push(nome); continue; }
        const ficha = (personagens || {})[nome];
        // Personagem apagado nesse meio-tempo: não recria um nó só com este campo.
        if (!ficha) { saida.falhas.push(nome); continue; }
        const conhecido = getPontosPrestigioDisponiveis(ficha);
        let antes = conhecido;
        try {
            const r = await runTransaction(ref(db, `mesas/${mesaId}/personagens/${chave}/prestigioPontosDisponiveis`), (atual) => {
                const ausente = atual === null || atual === undefined || !Number.isFinite(Number(atual));
                // Valor ausente e o personagem sumiu do store: aborta (não recria um nó só com este campo).
                if (ausente && !(useStore.getState().personagens || {})[nome]) return undefined;
                antes = somarPontosPrestigio(ausente ? conhecido : atual, 0); // a última tentativa da transação é a que vale
                return somarPontosPrestigio(antes, d);
            }, { applyLocally: false });
            if (r && r.committed) {
                saida.feitos.push(nome);
                registrar(nome, antes);
            } else saida.falhas.push(nome);
        } catch (e) {
            console.warn('Prestígio em lote: falha ao gravar', nome, e && e.code ? e.code : e);
            saida.falhas.push(nome);
        }
    }
    return saida;
}
