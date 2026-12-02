// ==========================================
// 🛡️ ESCOLHA DE DEFESA — lógica pura. Quem é atacado escolhe Esquiva (Evasiva) ou Bloqueio (Resistência) SEM ver o Acerto.
// O atacante guarda a rolagem e só publica o resultado quando todos os alvos escolherem (sem limite de tempo; o Mestre pode resolver).
// Indesviável/Imbloqueável = efeito `acerto_automatico` com 'alvo_defende_com:...': o defensor só descobre depois de escolher.
// No Feed vão só entradas de 'sistema' com um campo extra (sem nenhum valor da rolagem):
//   defesaPedido { id, alvos: [nome] } · defesaEscolha { id, alvo, escolha, porMestre } · defesaCancelada { id }
//   e o Acerto final leva `defesaPedidoId`.
// ==========================================
import { resolverAcertoNoAlvo } from './disputaPoder';

export const DEFESAS = [
    { id: 'evasiva', rotulo: '🌀 Esquiva', nome: 'Esquiva', proibido: 'indesviavel' },
    { id: 'resistencia', rotulo: '🛡️ Bloqueio', nome: 'Bloqueio', proibido: 'imbloqueavel' },
];
export const ROTULO_PROIBICAO = { indesviavel: 'Indesviável', imbloqueavel: 'Imbloqueável' };

export const escolhaValida = (e) => DEFESAS.some(d => d.id === e);
const chaveNome = (n) => String(n || '').trim().toLowerCase();
export const mesmoNome = (a, b) => chaveNome(a) === chaveNome(b);

// Pedidos ainda abertos no Feed: [{ id, atacante, ts, alvos: [nome], escolhas: { nome: { escolha, porMestre } } }].
// Vale a PRIMEIRA escolha de cada alvo. Cancelado ou já resolvido (Acerto com o id) sai da lista.
export function lerPedidos(feed) {
    const pedidos = new Map();
    const fechados = new Set();
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        if (!f) return;
        if (f.defesaPedido && f.defesaPedido.id) {
            const alvos = Object.values(f.defesaPedido.alvos || {}).filter(Boolean);
            pedidos.set(f.defesaPedido.id, { id: f.defesaPedido.id, atacante: f.nome, ts: f.ts, alvos, escolhas: {} });
        }
        if (f.defesaCancelada && f.defesaCancelada.id) fechados.add(f.defesaCancelada.id);
        if (f.tipo === 'acerto' && f.defesaPedidoId) fechados.add(f.defesaPedidoId);
    });
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        const e = f && f.defesaEscolha;
        if (!e || !escolhaValida(e.escolha)) return;
        const p = pedidos.get(e.id);
        if (!p) return;
        const alvo = p.alvos.find(a => mesmoNome(a, e.alvo));
        if (alvo && !p.escolhas[alvo]) p.escolhas[alvo] = { escolha: e.escolha, porMestre: !!e.porMestre };
    });
    return [...pedidos.values()].filter(p => !fechados.has(p.id));
}

// Escolhas de UM pedido lidas do Feed pelo id, mesmo que a entrada do pedido já tenha saído dele. Vale a primeira de cada alvo.
export function escolhasDoFeed(feed, id, alvos, anteriores = {}) {
    const escolhas = { ...(anteriores || {}) };
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        const e = f && f.defesaEscolha;
        if (!e || e.id !== id || !escolhaValida(e.escolha)) return;
        const alvo = (alvos || []).find(a => mesmoNome(a, e.alvo));
        if (alvo && !escolhas[alvo]) escolhas[alvo] = { escolha: e.escolha, porMestre: !!e.porMestre };
    });
    return escolhas;
}

export const pedidoFechadoNoFeed = (feed, id) => (Array.isArray(feed) ? feed : []).some(f => f && ((f.tipo === 'acerto' && f.defesaPedidoId === id) || (f.defesaCancelada && f.defesaCancelada.id === id)));

export const todosEscolheram = (pendente, escolhas) => !!pendente && (pendente.alvos || []).every(a => !a.escolher || !!(escolhas && escolhas[a.nome]));

// Resolve o golpe guardado pelo atacante. `defesaDe(alvo, escolha)` → { defesa, poderAlvo } calculados AGORA.
// Cada alvo guardado: { nome, escolher, automatico: { evasiva, resistencia }, extras }. Quem não escolhe (o próprio atacante
// numa área) usa `escolhaFixa`.
// → { itens (alvosArea do Feed), revelacoes: [{ nome, escolha, proibicao }] }
export function resolverPedido(pendente, escolhas, defesaDe) {
    const revelacoes = [];
    const itens = (pendente.alvos || []).map((a) => {
        const registro = (escolhas && escolhas[a.nome]) || null;
        const escolha = registro ? registro.escolha : (a.escolhaFixa || 'evasiva');
        const outra = escolha === 'evasiva' ? 'resistencia' : 'evasiva';
        const automatico = !!(a.automatico && a.automatico[escolha]);
        const proibicao = a.escolher !== false && automatico && !(a.automatico && a.automatico[outra]) ? DEFESAS.find(d => d.id === escolha).proibido : null;
        const { defesa, poderAlvo } = defesaDe(a, escolha);
        if (proibicao) revelacoes.push({ nome: a.nome, escolha, proibicao });
        return resolverAcertoNoAlvo({
            nome: a.nome, defesa, acertoTotal: pendente.acertoTotal, naturalD20: pendente.naturalD20 || null,
            acertoAutomatico: automatico, poderAtacante: pendente.poderAtacante, poderAlvo,
            extras: { ...(a.extras || {}), tipoDefesa: escolha, ...(proibicao ? { proibicao } : {}) },
        });
    });
    return { itens, revelacoes };
}

export function textoDaRevelacao(atacante, r) {
    const d = DEFESAS.find(x => x.id === r.escolha);
    return `🎯 O golpe de ${atacante} era ${ROTULO_PROIBICAO[r.proibicao]}: ${r.nome} escolheu ${d ? d.nome : r.escolha} e foi atingido.`;
}
