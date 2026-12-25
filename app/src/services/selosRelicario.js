// 🔓 Selos do Relicário pelo Painel do Mestre (Arma Espiritual e Fantasma Nobre, com a Forma Verdadeira e o 3º estágio).
// A regra dos selos fica em core/acessoArmaEspiritual.js. A própria ficha muda no store (salva com debounce);
// as outras gravam só o campo do selo no Firebase (nunca a ficha inteira, pra não apagar o que o dono editou).
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem } from './firebase-sync';
import { ehNomeFantasma } from '../core/ilusoes';
import { SELOS_RELICARIO } from '../core/acessoArmaEspiritual';
import { cobrarContrato } from '../core/custoPorTurno';

// Devolve true se gravou. Só Mestre/Co-Mestre. Com a Arma liberada em outro jogador, o contrato dela é
// cobrado no começo do turno dele (MapaFormContext), como qualquer outra mudança feita de fora.
export async function definirSeloRelicario(nome, seloId, valor) {
    const st = useStore.getState();
    const selo = SELOS_RELICARIO.find(s => s.id === seloId);
    if (!st.isMestre || !selo || !nome || ehNomeFantasma(nome)) return false;
    const liberar = !!valor;
    const meu = sanitizarNome(st.meuNome || '');
    if (sanitizarNome(nome) === meu) {
        st.updateFicha((f) => {
            if (!f[selo.reliquia] || typeof f[selo.reliquia] !== 'object') f[selo.reliquia] = {};
            f[selo.reliquia][selo.campo] = liberar;
            if (!selo.depende) cobrarContrato(f); // liberar uma relíquia já cobra o contrato dela
        });
        salvarFichaSilencioso();
        return true;
    }
    // Personagem apagado nesse meio-tempo: não recria um nó só com este campo.
    if (!(st.personagens || {})[nome]) return false;
    try {
        return await salvarCamposPersonagem(nome, { [`${selo.reliquia}/${selo.campo}`]: liberar });
    } catch (e) {
        return false;
    }
}
