// ==========================================
// 🧠⚡ NERVOS — leitura pura do que o Sistema Nervoso (core/sistemaNervoso.js) deixa na ficha de quem foi ligado:
//   ficha.combate.nervos = { [chave do dono]: { dono, n (0 a 3), aliado?, convite?, lado, golpeRodada?, contraRodada?, comandoRodada?, usouN3?, dano?, intencao? } }
// e do que isso faz com o INSTINTO do ligado (só nos inimigos):
//   1 Nervo  → o Instinto não funciona contra o dono dos Nervos;
//   2 Nervos → nem contra ninguém do lado do dono, e os bônus dos itens de Instinto caem pela metade.
// Item de Instinto = Habilidade/Poder com `tipoInstinto` ('superior' | 'bestial') ou com o efeito `instinto_superior`.
// ==========================================
import { escalarPorFator, marcaDeBonus } from './estagios.js';
import { equipeDe } from './lados.js';

export const NERVOS_MAXIMO = 3;
export const TIPOS_INSTINTO = [{ id: 'superior', nome: 'Superior' }, { id: 'bestial', nome: 'Bestial' }];

export const chaveNervos = (n) => String(n || '').replace(/[.#$[\]/]/g, '_').trim();
const mesma = (a, b) => !!chaveNervos(a) && chaveNervos(a).toLowerCase() === chaveNervos(b).toLowerCase();

export const normalizarTipoInstinto = (v) => { const t = String(v || '').trim().toLowerCase(); return TIPOS_INSTINTO.some(x => x.id === t) ? t : ''; };
export const nomeDoInstinto = (tipo) => (TIPOS_INSTINTO.find(t => t.id === tipo) || { nome: '' }).nome;

export function tipoDoInstinto(item) {
    const marcado = normalizarTipoInstinto(item && item.tipoInstinto);
    if (marcado) return marcado;
    const tem = (lista) => Array.isArray(lista) && lista.some(e => e && e.atributo === 'instinto_superior');
    return item && (tem(item.efeitos) || tem(item.efeitosPassivos)) ? 'superior' : '';
}
export const itensDeInstinto = (ficha) => (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : []).filter(p => p && tipoDoInstinto(p));

// 🌌 Instinto rompido (comando do Nervo 3): ficha.combate.instintoRompido = { de, turnos? } (sem `turnos` = até o fim do combate). Os itens de
// Instinto contam como anulados (core/anulacao.js).
export function instintoRompidoNoItem(ficha, id) {
    if (!ficha || !ficha.combate || !ficha.combate.instintoRompido || id === undefined || id === null) return false;
    return itensDeInstinto(ficha).some(p => String(p.id) === String(id));
}

// 🦾 Braço Morto: { de, soContra? } = Desvantagem no próximo ataque (com `soContra`, só se for contra quem comandou).
export function bracoMortoContra(ficha, nomeAlvo) {
    const b = ficha && ficha.combate && ficha.combate.bracoMorto;
    return b && b.de && (!b.soContra || mesma(b.de, nomeAlvo)) ? b : null;
}

const inteiro = (v) => Math.max(0, Math.floor(Number(v)) || 0);

// Todas as ligações gravadas na ficha, inclusive as que já perderam os Nervos (guardam o que foi usado na cena).
export function ligacoesDaFicha(ficha) {
    const bruto = ficha && ficha.combate && ficha.combate.nervos;
    if (!bruto || typeof bruto !== 'object') return [];
    return Object.entries(bruto).filter(([, l]) => l && typeof l === 'object').map(([chave, l]) => ({
        chave, dono: String(l.dono || chave), n: Math.min(NERVOS_MAXIMO, inteiro(l.n)), aliado: l.aliado === true, convite: l.convite === true, lado: String(l.lado || ''),
        golpeRodada: inteiro(l.golpeRodada), contraRodada: inteiro(l.contraRodada), comandoRodada: inteiro(l.comandoRodada), usouN3: l.usouN3 === true, dano: Math.max(0, Number(l.dano) || 0), elemento: String(l.elemento || ''),
        intencao: l.intencao && typeof l.intencao.texto === 'string' ? { texto: l.intencao.texto, rodada: inteiro(l.intencao.rodada) } : null,
    }));
}

export const ligacaoCom = (ficha, dono) => ligacoesDaFicha(ficha).find(l => mesma(l.chave, dono)) || null;

// Quantos Nervos de `dono` há nesta ficha. O dono pode vir pelo nome ou pela ficha (que guarda a própria chave em combate.sistemaNervoso.dono).
export function nervosDe(ficha, dono) {
    const nome = dono && typeof dono === 'object' ? dono.combate && dono.combate.sistemaNervoso && dono.combate.sistemaNervoso.dono : dono;
    if (!nome) return 0;
    const l = ligacaoCom(ficha, nome);
    return l ? l.n : 0;
}

const inimigas = (ficha) => (ficha && ficha.combate && ficha.combate.nervos ? ligacoesDaFicha(ficha).filter(l => l.n > 0 && !l.aliado) : []);

// O Instinto da ficha falha contra este outro personagem?
export function instintoFalhaContra(ficha, fichaOutro) {
    const ligacoes = inimigas(ficha);
    if (ligacoes.length === 0 || !fichaOutro) return false;
    const chaveOutro = fichaOutro.combate && fichaOutro.combate.sistemaNervoso && fichaOutro.combate.sistemaNervoso.dono;
    return ligacoes.some(l => (chaveOutro && mesma(l.chave, chaveOutro)) || (l.n >= 2 && !!l.lado && equipeDe(fichaOutro) === l.lado));
}

// A ficha sem os itens de Instinto que falham contra `fichaOutro` (Reações, contra-ataques, percepção de ilusões).
export function fichaSemInstintoContra(ficha, fichaOutro) {
    if (!instintoFalhaContra(ficha, fichaOutro)) return ficha;
    return { ...ficha, poderes: Object.values(ficha.poderes || {}).filter(p => !tipoDoInstinto(p)) };
}

// Metade do BÔNUS: multiplicador perde metade do que passa de 1 (x20 → x10,5); o resto, metade do valor. Penalidade fica como está.
function metade(efeitos) {
    return (efeitos || []).map((e) => {
        const v = e ? parseFloat(e.valor) : NaN;
        if (!Number.isFinite(v) || v <= 0 || e.fixo) return e;
        if (e.bonus || marcaDeBonus(e, v).bonus) return { ...e, valor: v / 2 }; // Poder Direto abaixo de 1 é bônus inteiro (core/estagios.js)
        if (/^m(base|geral|formas|abs|unico)$/i.test(String(e.propriedade || ''))) return v > 1 ? { ...e, valor: 1 + (v - 1) / 2 } : e;
        return escalarPorFator([e], 0.5)[0];
    });
}

// Efeitos já resolvidos de um item (core/efeitos-resolver.js), com o Instinto falhando.
export function enfraquecerInstinto(item, ficha, resolvido) {
    if (!inimigas(ficha).some(l => l.n >= 2) || !tipoDoInstinto(item)) return resolvido;
    return { ...resolvido, efeitos: metade(resolvido.efeitos), efeitosPassivos: metade(resolvido.efeitosPassivos) };
}
