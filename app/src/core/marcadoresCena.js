// ==========================================
// ⚔️ STACKS POR TURNO (Marcadores de Cena, ficha.marcadores) — lógica pura.
//   Cada marcador soma (bônus × stacks) num alvo de combate: Acerto, Evasiva, Resistência ou Iniciativa (ou só anotação).
//   O jogador cria; vale depois que o Mestre/Co-Mestre aprova (o que o Mestre cria já vale). No começo do turno do dono,
//   cada marcador aprovado ganha stacks: 1 + o nível do Acumulativo (core/vertentes.js). Entra no combate como efeito BASE
//   (core/efeitosCondicionais.js > coletarEfeitos), o mesmo caminho dos Poderes.
//   Marcadores antigos ({ nome, bonus, stacks }) ficam com o alvo deduzido do nome, mas pendentes e parados até o Mestre aprovar.
// ==========================================
import { ganhoDeStacksPorTurno } from './vertentes.js';

export const ALVOS_STACK = [
    { id: 'acerto', rotulo: 'Acerto' },
    { id: 'evasiva', rotulo: 'Evasiva (defesa)' },
    { id: 'resistencia', rotulo: 'Resistência (defesa)' },
    { id: 'iniciativa', rotulo: 'Iniciativa' },
    { id: 'livre', rotulo: 'Só anotação' },
];
const IDS_ALVO = new Set(ALVOS_STACK.map(a => a.id));
export const LIMITE_STACKS = 999;
export const LIMITE_MARCADORES = 30;

const texto = (v) => String(v == null ? '' : v).trim();
const semAcento = (s) => texto(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
const inteiro = (v, min, max) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min; };

// Alvo de um marcador antigo, pelo nome ("Acerto", "CA", "Esquiva"...).
export function alvoDoNome(nome) {
    const n = semAcento(nome);
    if (/acerto|ataque|hit/.test(n)) return 'acerto';
    if (/resist/.test(n)) return 'resistencia';
    if (/\bca\b|evasiv|esquiv|defesa/.test(n)) return 'evasiva';
    if (/iniciativ/.test(n)) return 'iniciativa';
    return 'livre';
}

export function normalizarMarcador(m, i = 0) {
    const alvo = IDS_ALVO.has(m.alvo) ? m.alvo : alvoDoNome(m.nome);
    return {
        ...m,
        id: texto(m.id) || `m${i}`,
        nome: texto(m.nome),
        alvo,
        bonus: Number.isFinite(Number(m.bonus)) ? Number(m.bonus) : 0,
        stacks: inteiro(m.stacks, 0, LIMITE_STACKS),
        // Antigos (sem `alvo`) eram só anotação somada à mão: esperam o Mestre aprovar para passar a valer sozinhos (sem contar em dobro).
        aprovado: m.aprovado === true || (m.aprovado === undefined && IDS_ALVO.has(m.alvo)),
        porTurno: m.porTurno === undefined ? IDS_ALVO.has(m.alvo) : m.porTurno !== false,
    };
}

export const marcadoresDaFicha = (ficha) => comoLista(ficha?.marcadores).map(normalizarMarcador);

// Efeitos BASE dos marcadores aprovados (para coletarEfeitos).
export function efeitosDosStacks(ficha) {
    return marcadoresDaFicha(ficha)
        .filter(m => m.aprovado && m.alvo !== 'livre' && m.stacks > 0 && m.bonus !== 0)
        .map(m => ({ nome: `Stacks: ${m.nome || m.alvo}`, atributo: m.alvo, propriedade: 'base', valor: m.bonus * m.stacks }));
}

// Cria um marcador. Do jogador nasce pendente; do Mestre já aprovado. Devolve o marcador ou null.
export function criarMarcador(f, { nome, alvo, bonus }, { isMestre = false, autor = '', agora = Date.now() } = {}) {
    if (!f || !texto(nome) || !Number.isFinite(Number(bonus))) return null;
    const lista = comoLista(f.marcadores);
    if (lista.length >= LIMITE_MARCADORES) return null;
    const novo = {
        id: `m${agora.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
        nome: texto(nome).slice(0, 60), alvo: IDS_ALVO.has(alvo) ? alvo : alvoDoNome(nome), bonus: Number(bonus), stacks: 1,
        aprovado: isMestre === true, porTurno: true, ...(texto(autor) ? { autor: texto(autor) } : {}),
    };
    f.marcadores = [...lista, novo];
    return novo;
}

// Muda um marcador pelo id (normalizando a lista no caminho). `fn(m)` muta o marcador.
function mexer(f, id, fn) {
    const lista = marcadoresDaFicha(f);
    const alvo = lista.find(m => m.id === id);
    if (!alvo) return false;
    fn(alvo);
    f.marcadores = lista;
    return true;
}

// Aprovar liga o marcador por inteiro: passa a somar nas rolagens e a ganhar stacks por turno (inclusive os antigos, que vinham parados).
export const aprovarMarcador = (f, id) => mexer(f, id, (m) => { m.aprovado = true; m.porTurno = true; });
export const mudarStacks = (f, id, delta) => mexer(f, id, (m) => { m.stacks = inteiro(m.stacks + Number(delta || 0), 0, LIMITE_STACKS); });
export const mudarAlvo = (f, id, alvo) => mexer(f, id, (m) => { if (IDS_ALVO.has(alvo)) m.alvo = alvo; });
export const alternarPorTurno = (f, id) => mexer(f, id, (m) => { m.porTurno = !m.porTurno; });
export function removerMarcador(f, id) {
    const lista = marcadoresDaFicha(f);
    if (!lista.some(m => m.id === id)) return false;
    f.marcadores = lista.filter(m => m.id !== id);
    return true;
}

// Começo do turno do dono: cada marcador aprovado e "por turno" ganha stacks. Devolve o texto do Feed ('' se nada mudou).
export function passarTurnoDosStacks(ficha) {
    const lista = marcadoresDaFicha(ficha);
    const ganho = ganhoDeStacksPorTurno(ficha);
    const subiram = lista.filter(m => m.aprovado && m.porTurno && m.stacks < LIMITE_STACKS);
    if (subiram.length === 0) return '';
    subiram.forEach((m) => { m.stacks = inteiro(m.stacks + ganho, 0, LIMITE_STACKS); });
    ficha.marcadores = lista;
    return `⚔️ Stacks +${ganho}: ${subiram.map(m => `${m.nome} ${m.stacks}`).join(', ')}`;
}

export const rotuloAlvoStack = (alvo) => ALVOS_STACK.find(a => a.id === alvo)?.rotulo || 'Só anotação';
