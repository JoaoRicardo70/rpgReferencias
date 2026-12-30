// ==========================================
// 🛡️ ESCOLHA DE DEFESA — lógica pura. Quem é atacado escolhe Esquiva (Evasiva) ou Bloqueio (Resistência) SEM ver o Acerto.
// O atacante guarda a rolagem e só publica o resultado quando todos os alvos escolherem (sem limite de tempo; o Mestre pode resolver).
// Indesviável/Imbloqueável = efeito `acerto_automatico` com 'alvo_defende_com:...': o defensor só descobre depois de escolher.
// No Feed vão só entradas de 'sistema' com um campo extra (sem nenhum valor da rolagem):
//   defesaPedido { id, alvos: [nome] } · defesaEscolha { id, alvo, escolha, porMestre } · defesaCancelada { id }
//   e o Acerto final leva `defesaPedidoId`. O pedido também diz se o golpe é em `area` e se já não pode ser redirecionado (`semRedirecionar`).
// 🔀 A escolha pode ser 'redirecionar' com `para` (core/redirecionar.js): o atacante troca o alvo e pede a defesa ao novo.
// ⚔️ E pode ser 'contra_atacar' (core/contraAtaque.js), que é PROVISÓRIA: se o contra-ataque não cancelar o golpe, o alvo escolhe
// Esquiva ou Bloqueio depois, e essa vale. O pedido repostado leva em `contra` quem já escolheu contra-atacar.
// 🌊 `elemento` na escolha = o alvo gastou a Reação para se defender com ele (core/defesaElemental.js); o pedido traz em `elemento` o do golpe.
// 🧠 `nervos` na escolha = quem moveu o corpo do alvo para fora do golpe (core/sistemaNervoso.js); `nervosDesvio` { id, dono, para } = o golpe de
// quem está ligado foi cancelado (sem `para`) ou jogado em outro.
// ==========================================
import { resolverAcertoNoAlvo } from './disputaPoder';
import { normalizarSeBloqueado } from './bloqueioParcial.js';
import { podeDefenderCom } from './defesaElemental.js';

export const DEFESAS = [
    { id: 'evasiva', rotulo: '🌀 Esquiva', nome: 'Esquiva', proibido: 'indesviavel' },
    { id: 'resistencia', rotulo: '🛡️ Bloqueio', nome: 'Bloqueio', proibido: 'imbloqueavel' },
];
export const ROTULO_PROIBICAO = { indesviavel: 'Indesviável', imbloqueavel: 'Imbloqueável' };

export const escolhaValida = (e) => DEFESAS.some(d => d.id === e);
export const REDIRECIONAR = 'redirecionar';
export const CONTRA_ATACAR = 'contra_atacar';
// A escolha gravada no Feed em forma limpa, ou null se não vale.
function lerEscolha(e) {
    if (!e) return null;
    if (escolhaValida(e.escolha)) return { escolha: e.escolha, porMestre: !!e.porMestre, ...(e.nervos ? { nervos: String(e.nervos) } : {}), ...(podeDefenderCom(e.elemento) ? { elemento: e.elemento } : {}) };
    if (e.escolha === CONTRA_ATACAR) return { escolha: CONTRA_ATACAR, porMestre: !!e.porMestre };
    return e.escolha === REDIRECIONAR && e.para ? { escolha: REDIRECIONAR, para: String(e.para), porMestre: !!e.porMestre } : null;
}
// Vale a primeira escolha de cada alvo; só o contra-ataque, provisório, dá lugar à defesa escolhida depois dele.
const podeGravar = (atual, nova) => !atual || (atual.escolha === CONTRA_ATACAR && escolhaValida(nova.escolha));
const chaveNome = (n) => String(n || '').trim().toLowerCase();
export const mesmoNome = (a, b) => chaveNome(a) === chaveNome(b);

// Pedidos ainda abertos no Feed: [{ id, atacante, ts, alvos: [nome], escolhas: { nome: { escolha, porMestre } } }].
// Vale a PRIMEIRA escolha de cada alvo (o contra-ataque é provisório). Cancelado ou já resolvido (Acerto com o id) sai da lista.
export function lerPedidos(feed) {
    const pedidos = new Map();
    const fechados = new Set();
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        if (!f) return;
        if (f.defesaPedido && f.defesaPedido.id) {
            const alvos = Object.values(f.defesaPedido.alvos || {}).filter(Boolean);
            pedidos.set(f.defesaPedido.id, { id: f.defesaPedido.id, atacante: f.nome, ts: f.ts, alvos, escolhas: Object.fromEntries(Object.values(f.defesaPedido.contra || {}).filter(n => alvos.includes(n)).map(n => [n, { escolha: CONTRA_ATACAR, porMestre: false }])), ...(f.defesaPedido.contraDe ? { contraDe: f.defesaPedido.contraDe } : {}), ...(f.defesaPedido.area ? { area: true } : {}), ...(f.defesaPedido.semRedirecionar ? { semRedirecionar: true } : {}), ...(f.defesaPedido.elemento ? { elemento: String(f.defesaPedido.elemento) } : {}) });
        }
        if (f.defesaCancelada && f.defesaCancelada.id) fechados.add(f.defesaCancelada.id);
        if (f.tipo === 'acerto' && f.defesaPedidoId) fechados.add(f.defesaPedidoId);
    });
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        const e = f && f.defesaEscolha;
        const lida = lerEscolha(e);
        if (!lida) return;
        const p = pedidos.get(e.id);
        if (!p) return;
        const alvo = p.alvos.find(a => mesmoNome(a, e.alvo));
        if (alvo && podeGravar(p.escolhas[alvo], lida)) p.escolhas[alvo] = lida;
    });
    return [...pedidos.values()].filter(p => !fechados.has(p.id));
}

// Escolhas de UM pedido lidas do Feed pelo id, mesmo que a entrada do pedido já tenha saído dele. Vale a primeira de cada alvo.
export function escolhasDoFeed(feed, id, alvos, anteriores = {}) {
    const escolhas = { ...(anteriores || {}) };
    (Array.isArray(feed) ? feed : []).forEach((f) => {
        const e = f && f.defesaEscolha;
        const lida = lerEscolha(e);
        if (!lida || e.id !== id) return;
        const alvo = (alvos || []).find(a => mesmoNome(a, e.alvo));
        if (alvo && podeGravar(escolhas[alvo], lida)) escolhas[alvo] = lida;
    });
    return escolhas;
}

// O desvio pedido para o golpe `id`: { dono, para } ou null.
export function desvioNervosoNoFeed(feed, id) {
    const e = (Array.isArray(feed) ? feed : []).find(f => f && f.nervosDesvio && f.nervosDesvio.id === id);
    return e ? { dono: String(e.nervosDesvio.dono || ''), para: String(e.nervosDesvio.para || '') } : null;
}

export const pedidoFechadoNoFeed = (feed, id) => (Array.isArray(feed) ? feed : []).some(f => f && ((f.tipo === 'acerto' && f.defesaPedidoId === id) || (f.defesaCancelada && f.defesaCancelada.id === id)));

export const todosEscolheram = (pendente, escolhas) => !!pendente && (pendente.alvos || []).every(a => !a.escolher || !!(escolhas && escolhas[a.nome] && escolhas[a.nome].escolha !== CONTRA_ATACAR));

// Resolve o golpe guardado pelo atacante. `defesaDe(alvo, escolha)` → { defesa, poderAlvo, evasao? } calculados AGORA (evasao: core/evasao.js).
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
        const { defesa, poderAlvo, evasao = 0, desviar = null } = defesaDe(a, escolha);
        if (proibicao) revelacoes.push({ nome: a.nome, escolha, proibicao });
        const item = resolverAcertoNoAlvo({
            nome: a.nome, defesa, acertoTotal: pendente.acertoTotal, naturalD20: pendente.naturalD20 || null,
            acertoAutomatico: automatico, poderAtacante: pendente.poderAtacante, limitePoder: pendente.limitePoder, poderAlvo,
            extras: { ...(a.extras || {}), tipoDefesa: escolha, ...(proibicao ? { proibicao } : {}) },
        });
        // 🌀 Evasão: esquivou mal de um golpe em área, mas escapa de parte do dano (não de um golpe que acerta sozinho).
        if (evasao > 0 && item.acertou && !item.automatico) item.evasao = evasao;
        // 🛡️ Golpe que passa pelo bloqueio (core/bloqueioParcial.js): quem o segurou ainda leva parte dele. Falha crítica do atacante não passa.
        const parcial = escolha === 'resistencia' ? normalizarSeBloqueado(pendente.seBloqueado) : null;
        if (parcial && !item.acertou && item.natural !== 1) Object.assign(item, { acertou: true, bloqueado: parcial.efeitos, evasao: 100 - parcial.dano });
        // 🏹 Atingido (no todo ou em parte) por um projétil que ele sabe desviar (core/desviarProjetil.js): o teste decide.
        if (desviar && item.acertou && !item.automatico && desviar() === true) {
            Object.assign(item, { acertou: false, desviou: true });
            delete item.bloqueado; delete item.evasao;
        }
        if (item.acertou && registro && registro.elemento) item.defesaElemental = registro.elemento;
        return item;
    });
    return { itens, revelacoes };
}

export function textoDaRevelacao(atacante, r) {
    const d = DEFESAS.find(x => x.id === r.escolha);
    return `🎯 O golpe de ${atacante} era ${ROTULO_PROIBICAO[r.proibicao]}: ${r.nome} escolheu ${d ? d.nome : r.escolha} e foi atingido.`;
}
