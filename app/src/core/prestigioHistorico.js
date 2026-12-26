// ==========================================
// 📜 HISTÓRICO DE PONTOS DE PRESTÍGIO — lógica pura. Cada vez que o Mestre ou um Co-Mestre dá (ou tira) pontos para distribuir,
// fica um registro em mesas/{mesa}/prestigioHistorico/{id} (services/prestigioHistorico.js):
//   { personagem, delta, antes, depois, por, ts, origem: 'lote'|'ficha', motivo?, detalhe? }
// `delta` é o que mudou de verdade (tirar 10 de quem tem 3 grava -3). `por` é a conta logada, não o personagem aberto.
// Só o Mestre vê, na tela; o que o jogador distribui na ficha não entra aqui.
// ==========================================
export const MOTIVOS_PRESTIGIO = [
    { id: 'combate', rotulo: '⚔️ Combate' },
    { id: 'treino', rotulo: '🏋️ Treino' },
    { id: 'missao', rotulo: '🎯 Missão' },
    { id: 'historia', rotulo: '📖 História' },
    { id: 'correcao', rotulo: '🔧 Correção' },
    { id: 'outro', rotulo: '✨ Outro' },
];
export const LIMITE_DETALHE_PRESTIGIO = 160;
export const PAGINA_HISTORICO_PRESTIGIO = 300;
export const SEM_MOTIVO = 'sem';

const IDS_MOTIVO = new Set(MOTIVOS_PRESTIGIO.map(m => m.id));
const inteiro = (v) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? n : 0; };
const texto = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export const rotuloMotivoPrestigio = (id) => MOTIVOS_PRESTIGIO.find(m => m.id === id)?.rotulo || '';

// Motivo e detalhe como vão para o banco. Campo vazio vira null (o Firebase apaga a chave no update).
export function motivoParaSalvar({ motivo, detalhe } = {}) {
    return { motivo: IDS_MOTIVO.has(motivo) ? motivo : null, detalhe: texto(detalhe, LIMITE_DETALHE_PRESTIGIO) || null };
}

// Registro pronto para gravar, ou null se nada mudou.
export function montarRegistroPrestigio({ personagem, antes, depois, por, ts, origem, motivo, detalhe } = {}) {
    const nome = texto(personagem, 60);
    const a = Math.max(0, inteiro(antes));
    const d = Math.max(0, inteiro(depois));
    if (!nome || a === d) return null;
    const m = motivoParaSalvar({ motivo, detalhe });
    return {
        personagem: nome, delta: d - a, antes: a, depois: d,
        por: texto(por, 60) || 'Mestre', ts: Number(ts) || Date.now(), origem: origem === 'ficha' ? 'ficha' : 'lote',
        ...(m.motivo ? { motivo: m.motivo } : {}), ...(m.detalhe ? { detalhe: m.detalhe } : {}),
    };
}

// O que veio do Firebase ({ id: registro }) vira lista limpa, do mais novo ao mais antigo.
export function lerHistoricoPrestigio(bruto) {
    if (!bruto || typeof bruto !== 'object') return [];
    return Object.entries(bruto)
        .filter(([, r]) => r && typeof r === 'object' && texto(r.personagem, 60) && inteiro(r.delta) !== 0)
        .map(([id, r]) => ({
            id, personagem: texto(r.personagem, 60), delta: inteiro(r.delta), depois: Math.max(0, inteiro(r.depois)),
            por: texto(r.por, 60) || 'Mestre', ts: Number(r.ts) || 0, origem: r.origem === 'ficha' ? 'ficha' : 'lote',
            motivo: IDS_MOTIVO.has(r.motivo) ? r.motivo : '', detalhe: texto(r.detalhe, LIMITE_DETALHE_PRESTIGIO),
        }))
        .sort((x, y) => (y.ts - x.ts) || (x.id < y.id ? 1 : -1));
}

// `motivo` aceita um id ou SEM_MOTIVO (registros ainda sem motivo); vazio = todos.
export function filtrarHistoricoPrestigio(lista, { personagem = '', motivo = '' } = {}) {
    return (lista || []).filter(r => (!personagem || r.personagem === personagem)
        && (!motivo || (motivo === SEM_MOTIVO ? !r.motivo : r.motivo === motivo)));
}

export function somarHistoricoPrestigio(lista) {
    return (lista || []).reduce((t, r) => { if (r.delta > 0) t.recebidos += r.delta; else t.retirados -= r.delta; return t; }, { recebidos: 0, retirados: 0 });
}
