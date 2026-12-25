// ==========================================
// 👥 INVOCAÇÃO — escritas no Firebase das cópias criadas por uma Habilidade com `invoca` (regras em core/invocacao.js):
// cada cópia entra em mesas/<id>/personagens/<nome> e, se invisível, o nome vai para cenario.tokensOcultos.
// Dispensar apaga as cópias e tira os nomes da lista de ocultos.
// ==========================================
import { ref, set, remove, runTransaction } from 'firebase/database';
import { db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { getPosicaoEntidade } from '../core/alcance';
import { montarInvocacoes, invocacoesDe, rolarQuantidade, normalizarInvoca } from '../core/invocacao';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../core/vitals';

const mesaAtual = () => useStore.getState().mesaId;

// Vida e energias cheias, na unidade de cada uma: sem valor atual, o reescalonamento de core/vitals.js põe o máximo
// (com Multiplicador de Força/Prestígio e teto), igual à ficha.
export function encherVitais(ficha) {
    ['vida', 'mana', 'aura', 'chakra', 'corpo'].forEach((k) => { if (ficha[k] && typeof ficha[k] === 'object') ficha[k].atual = NaN; });
    rescalarVitaisProporcional(ficha, capturarMaximosAtuais(ficha));
    ['vida', 'mana', 'aura', 'chakra', 'corpo'].forEach((k) => { if (ficha[k] && !Number.isFinite(ficha[k].atual)) ficha[k].atual = 0; });
}

// Junta/tira nomes de cenario.tokensOcultos numa transação (não apaga o que o Mestre escondeu ao mesmo tempo).
function mudarOcultos(mesaId, entram = [], saem = []) {
    if (!db || !mesaId || (!entram.length && !saem.length)) return Promise.resolve();
    return runTransaction(ref(db, `mesas/${mesaId}/cenario/tokensOcultos`), (atual) => {
        const lista = Array.isArray(atual) ? atual.filter(Boolean) : (atual && typeof atual === 'object' ? Object.values(atual).filter(Boolean) : []);
        const sem = lista.filter(n => !saem.includes(n));
        entram.forEach((n) => { if (!sem.includes(n)) sem.push(n); });
        return sem;
    }).then(() => undefined);
}

// Apaga as cópias que `dono` invocou com esta fonte (todas as fontes, sem `fonteId`). Devolve os nomes apagados.
export async function dispensarInvocacoes(dono, fonteId = null) {
    const mesaId = mesaAtual();
    if (!db || !mesaId || !dono) return [];
    const nomes = invocacoesDe(useStore.getState().personagens || {}, dono, fonteId);
    if (!nomes.length) return [];
    await Promise.all(nomes.map(n => remove(ref(db, `mesas/${mesaId}/personagens/${sanitizarNome(n)}`))));
    await mudarOcultos(mesaId, [], nomes);
    return nomes;
}

// Cria as cópias de `dono` ao lado dele na cena ativa. As da mesma fonte que já estavam no campo saem antes (a nova invocação
// substitui a anterior). Devolve { nomes, quantidade, rolagem } ou { erro }.
export async function invocarCopias({ dono, fichaDono, poder, invoca, alvo = '', rolar }) {
    const mesaId = mesaAtual();
    if (!db || !mesaId) return { erro: 'Sem conexão com a mesa.' };
    const inv = normalizarInvoca(invoca);
    if (!inv || !fichaDono) return { erro: 'Invocação sem dados.' };
    const estado = useStore.getState();
    // 👻 Espírito com ficha própria: a base é a ficha do NPC, que continua intacta na mesa.
    const fichaBase = inv.quem ? (estado.personagens || {})[inv.quem] : null;
    if (inv.quem && !fichaBase) return { erro: `${inv.quem} não está na mesa: peça ao Mestre para conferir a ficha.` };
    const cenaId = (estado.cenario && estado.cenario.ativa) || 'default';
    const dispensadas = await dispensarInvocacoes(dono, poder && poder.id);
    const quantidade = rolarQuantidade(inv.quantidade, rolar);
    const personagens = useStore.getState().personagens || {};
    const posicaoDono = getPosicaoEntidade(fichaDono, cenaId);
    const ocupadas = Object.entries(personagens).filter(([n]) => !dispensadas.includes(n)).map(([, f]) => getPosicaoEntidade(f, cenaId)).filter(Boolean);
    const nomesUsados = Object.keys(personagens).filter(n => !dispensadas.includes(n));
    const copias = montarInvocacoes({ fichaDono, fichaBase, dono, fonte: { id: poder && poder.id, nome: poder && poder.nome }, invoca: inv, quantidade, alvo, cenaId, posicaoDono, ocupadas, encher: encherVitais, nomesUsados });
    if (!copias.length) return { erro: 'Não sobrou nome livre para as cópias.' };
    // Invisíveis: o nome entra na lista de ocultos ANTES da ficha, para ninguém ver a cópia nem por um instante.
    if (inv.invisivel) await mudarOcultos(mesaId, copias.map(c => c.nome), []);
    await Promise.all(copias.map(c => set(ref(db, `mesas/${mesaId}/personagens/${sanitizarNome(c.nome)}`), c.ficha)));
    return { nomes: copias.map(c => c.nome), quantidade, rolagem: typeof inv.quantidade === 'string' ? inv.quantidade : '' };
}
