// ==========================================
// 🛡️ GOLPE QUE PASSA PELO BLOQUEIO — lógica pura. Campo `seBloqueado` da Habilidade/Técnica: { dano: 1 a 100 (% que ainda passa), efeitos }.
// Quando o alvo escolhe Bloqueio e segura o golpe, em vez de não sofrer nada ele leva essa parte do dano, com os efeitos do golpe:
//   efeitos: 'reduzidos' (metade dos stacks, turnos e valores) | 'nenhum' | 'inteiros'
// Quem esquiva, ou o golpe que saiu 1 natural, não sofre nada. A decisão sai ao resolver a defesa (core/escolhaDefesa.js) e viaja no item do
// alvo no Feed: `acertou: true`, `bloqueado: <efeitos>` e a parte do dano que some em `evasao` (o mesmo caminho da Evasão).
// ==========================================
import { fontesDoGolpe } from './fontesDoGolpe.js';

export const EFEITOS_SE_BLOQUEADO = [
    { id: 'reduzidos', rotulo: 'efeitos pela metade' },
    { id: 'nenhum', rotulo: 'sem efeitos' },
    { id: 'inteiros', rotulo: 'efeitos inteiros' },
];

// Forma limpa ou null (sem % válida o campo não existe).
export function normalizarSeBloqueado(v) {
    if (!v || typeof v !== 'object') return null;
    const n = Math.floor(Number(String(v.dano ?? '').replace(',', '.')));
    if (!Number.isFinite(n) || n < 1) return null;
    return { dano: Math.min(100, n), efeitos: EFEITOS_SE_BLOQUEADO.some(e => e.id === v.efeitos) ? v.efeitos : 'reduzidos' };
}

// O que vale para o golpe que esta ficha faz agora: entre as fontes em uso, a que deixa passar mais dano. null = bloqueio normal.
export function seBloqueadoDaFicha(ficha) {
    const { poderes, tecnicas } = fontesDoGolpe(ficha);
    return [...poderes, ...tecnicas].map(f => normalizarSeBloqueado(f.seBloqueado)).filter(Boolean).sort((a, b) => b.dano - a.dano)[0] || null;
}

const metade = (n) => Math.max(1, Math.floor(Number(n) / 2));

// Estados do golpe para quem bloqueou: metade dos stacks e da duração fixa (dado sorteado fica como está), nunca menos de 1.
export function estadosNoBloqueio(estados, efeitos) {
    if (efeitos === 'nenhum') return [];
    if (efeitos !== 'reduzidos') return estados || [];
    return (estados || []).map(e => (e ? { ...e, stacks: metade(e.stacks || 1), ...(typeof e.duracao === 'number' ? { duracao: metade(e.duracao) } : {}) } : e));
}

// O mesmo para o que o "Ao acertar" faz NO ALVO. Execução não acontece em golpe bloqueado; o corte de cura reduz só o prazo; o dano que volta
// já sai menor, porque é uma % do dano que passou.
export function aoAcertarNoBloqueio(entradas, efeitos) {
    if (efeitos === 'nenhum') return [];
    const semExecucao = (entradas || []).filter(e => e && e.tipo !== 'executarAlvo');
    if (efeitos !== 'reduzidos') return semExecucao;
    return semExecucao.map(e => ({
        ...e,
        ...(['reduzirCuraAlvo', 'repetirDanoAlvo'].includes(e.tipo) ? {} : { valor: ['estenderDebuffAlvo', 'debuffAlvo'].includes(e.tipo) ? metade(e.valor) : e.valor / 2 }),
        ...(Number(e.maximo) > 0 ? { maximo: metade(e.maximo) } : {}),
        ...(Number(e.duracao) > 0 ? { duracao: metade(e.duracao) } : {}),
    }));
}
