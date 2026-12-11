// ==========================================
// 👊 Gravar e apagar pedidos de empurrão no cenário da mesa (cenario.empurroes[id]). Regras em core/empurrao.js.
// ==========================================
import useStore from '../stores/useStore';
import { salvarCaminhosDoCenario, enviarParaFeed } from './firebase-sync';
import { normalizarEmpurrao, posicaoDaFicha, LIMITE_PEDIDOS } from '../core/empurrao';
import { ehNomeFantasma } from '../core/ilusoes';
import { temImunidadeTotal } from '../core/gatilhosAplicar';

// Cada pedido é gravado no próprio caminho: dois jogadores empurrando ao mesmo tempo não se apagam.
function gravar(alteracoes) {
    Promise.resolve(salvarCaminhosDoCenario(alteracoes)).catch(() => {});
}

// `atacante` acertou os `alvos` com um empurrão de `casas`. Só vale para quem está no Mapa da cena ativa.
// Devolve os nomes que entraram no pedido. Nunca lança: o empurrão é um extra e não pode atrapalhar o golpe.
export function pedirEmpurrao({ atacante, alvos, casas, fonte }) {
    try {
        const n = normalizarEmpurrao(casas);
        if (!n || !atacante) return [];
        const st = useStore.getState();
        const cenaId = st.cenario?.ativa || 'default';
        const fichaDe = (nome) => (nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome]);
        // Quem está com Imunidade total não é empurrado.
        const noMapa = [...new Set(alvos || [])].filter(a => a && a !== atacante && !ehNomeFantasma(a) && posicaoDaFicha(fichaDe(a), cenaId) && !temImunidadeTotal(fichaDe(a)));
        if (noMapa.length === 0) return [];
        const agora = Date.now();
        const novos = noMapa.map((alvo, i) => {
            const id = `emp_${agora.toString(36)}_${i}_${Math.floor(Math.random() * 1e4).toString(36)}`;
            return { id, atacante, alvo, casas: n, fonte: String(fonte || 'Golpe').slice(0, 60), cenaId, criadoEm: agora + i };
        });
        const alteracoes = Object.fromEntries(novos.map(p => [`empurroes/${p.id}`, p]));
        // Pedidos esquecidos não se acumulam: os mais antigos saem.
        const todos = [...Object.values(st.cenario?.empurroes || {}).filter(Boolean), ...novos].sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
        todos.slice(0, Math.max(0, todos.length - LIMITE_PEDIDOS)).forEach(p => { alteracoes[`empurroes/${p.id}`] = null; });
        gravar(alteracoes);
        enviarParaFeed({
            tipo: 'sistema', nome: 'SISTEMA', ts: agora, privado: true, rotuloPrivado: '👊 Empurrão esperando você no Mapa',
            texto: `👊 ${atacante} empurra ${noMapa.join(', ')} por ${n} casa(s) (${fonte || 'golpe'}). Confirme o arremesso no Mapa.`,
        });
        return noMapa;
    } catch (e) {
        console.warn('Não foi possível pedir o empurrão', e);
        return [];
    }
}

export function removerEmpurrao(id) {
    if (!id || !useStore.getState().cenario?.empurroes?.[id]) return;
    gravar({ [`empurroes/${id}`]: null });
}
