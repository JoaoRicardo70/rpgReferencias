// ==========================================
// 🔆 AMPLIFICAR OUTRAS TÉCNICAS — lógica pura.
// Um efeito `amplificar` (ou `amplificar_status`) numa técnica do Grimório multiplica por N os efeitos numéricos de OUTRAS técnicas
// da mesma ficha enquanto vale (ativo = com a técnica ligada; passivo = sempre). Ex.: a Fênix do Apocalipse (Forma) deixa os
// multiplicadores e os efeitos das outras Fênix x3, e os da Negra, Branca e Vermelha x4.
//   • escopo: 'pasta:<pasta>' (a pasta e as subpastas), 'poder:<nome>' (o nome, sem acento/maiúscula) ou 'nome:<começo do nome>'.
//   • amplificar = todos os efeitos numéricos (Poder direto, bônus de Status, acerto, CA, km...; nunca contagens nem porcentagens como vantagens ou Redução de Dano/Custo); amplificar_status = só Status, Vida,
//     energias e Poder direto (o "ganho de status").
//   • Na mesma técnica vale o MAIOR amplificador que a atinge (eles não multiplicam entre si) e uma técnica não amplifica a si mesma.
//   • Ficam como estão: efeitos "liga/desliga" (imunidades, percepção, ações, crítico automático...), dados de dano ("20d6") e os
//     próprios amplificadores (não há amplificação em cadeia).
// Entra em core/efeitos-resolver.js > resolverEfeitosEntidade: a Ficha, o Mapa e o Scouter enxergam o mesmo valor.
// ==========================================
import { viraPoderDireto } from './multiplicadorComoPoder.js';
import { marcaDeBonus, ATRIBUTOS_QUE_NAO_ESCALAM } from './estagios.js';
import { itemAnulado } from './anulacao.js';

export const ATRIBUTO_AMPLIFICAR = 'amplificar';
export const ATRIBUTO_AMPLIFICAR_STATUS = 'amplificar_status';
export const ATRIBUTOS_AMPLIFICAR = [ATRIBUTO_AMPLIFICAR, ATRIBUTO_AMPLIFICAR_STATUS];
export const LIMITE_AMPLIFICAR = 100;
const TIPOS = ['pasta', 'poder', 'nome'];

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/["“”'`]/g, '').replace(/\s+/g, ' ').trim();
const minusculo = (v) => String(v ?? '').trim().toLowerCase();

// Efeitos que são "liga/desliga" ou contagens pequenas: multiplicá-los não faz sentido (3 imunidades = 1 imunidade).
const NAO_AMPLIFICA = new Set([...ATRIBUTOS_AMPLIFICAR, 'imune_estado', 'resiste_estado', 'imune_sneak', 'imune_surpresa', 'ver_energia_escondida',
    'esconder_mana', 'esconder_aura', 'esconder_chakra', 'esconder_corpo', 'detectar_ilusao', 'detectar_ilusao_dano', 'perceber_sem_visao',
    'acao_padrao', 'acao_bonus', 'acao_reacao', 'critico_automatico', 'critico_fatal_automatico', 'acerto_automatico', 'converter_elemento',
    'dominio_elemental', 'elemento_no_corpo', 'sistema_nervoso', 'sistema_nervoso_livre', 'sem_nervos', 'nervos_sem_controle', 'engana_instinto',
    'instinto_incapacitado', 'concentrar_bonus', 'concentrar_livre', 'ignora_contrato', 'expertise', 'margem_critico', 'margem_critico_fatal',
    'velocidade_zero', 'dano_dados', 'imbuir_arma_turnos', 'ajudar_bonus',
    // Contagens e porcentagens: 1 vantagem não vira 4, e 50% de Redução não vira 200%.
    'vantagem', 'desvantagem', 'vantagem_garantida', 'desvantagem_atacante', 'desvantagem_resistencia_inimigos', 'reducao_dano', 'piso_d20',
    // O que não cresce com o Estágio (contagens, limiares, %) também não cresce aqui.
    ...ATRIBUTOS_QUE_NAO_ESCALAM, 'poder_do_golpe', 'sentir_presenca', 'percepcao_poder', 'ocultacao_poder', 'reducao_dano_fixa']);
// Propriedades que são porcentagem (Redução de Custo) ou escolha (elemento inato): também ficam como estão.
const PROPRIEDADES_QUE_NAO_AMPLIFICAM = new Set(['reducaocusto', 'elemento_inato', 'regeneracao', 'furia_berserker']);
const ALVOS_STATUS = new Set(['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaesp', 'carisma', 'stamina', 'constituicao',
    'vida', 'mana', 'aura', 'chakra', 'corpo', 'todos_status', 'todas_energias', 'status', 'poder_direto']);

// Escopo canônico ('pasta:Fênix', 'poder:Fênix Negra', 'nome:Fênix') ou null.
export function normalizarEscopoAmplificar(valor) {
    const bruto = String(valor ?? '').trim();
    const i = bruto.indexOf(':');
    if (i <= 0) return null;
    const tipo = minusculo(bruto.slice(0, i));
    const alvo = bruto.slice(i + 1).trim().replace(/\s+/g, ' ').slice(0, 80);
    return TIPOS.includes(tipo) && alvo ? `${tipo}:${alvo}` : null;
}

// O escopo atinge este poder?
export function escopoAtinge(escopo, poder) {
    const e = normalizarEscopoAmplificar(escopo);
    if (!e || !poder) return false;
    const [tipo, ...resto] = e.split(':');
    const alvo = semAcento(resto.join(':'));
    if (tipo === 'pasta') { const pasta = semAcento(poder.pasta).replace(/\s*\/\s*/g, '/'); return !!pasta && (pasta === alvo || pasta.startsWith(`${alvo}/`)); }
    const nome = semAcento(poder.nome);
    return tipo === 'poder' ? nome === alvo : nome.startsWith(alvo);
}

// Amplificadores da ficha: [{ fonteId, fonte, atributo, escopo, valor }]. Lê os efeitos crus (sem resolver) para não entrar em ciclo.
// Cache pela ficha, só quando ela está congelada (estado do Immer, que troca o objeto a cada mudança): rascunhos e objetos
// comuns podem mudar no lugar, então são lidos de novo. Poder anulado (core/anulacao.js) não amplifica.
const cache = new WeakMap();
export function amplificadoresDaFicha(ficha) {
    const poderes = ficha && Array.isArray(ficha.poderes) ? ficha.poderes : null;
    if (!poderes) return [];
    const podeCachear = Object.isFrozen(ficha);
    if (podeCachear && cache.has(ficha)) return cache.get(ficha);
    const saida = [];
    poderes.forEach((p) => {
        if (!p || itemAnulado(ficha, 'poderes', p.id)) return;
        const listas = [...(p.ativa && Array.isArray(p.efeitos) ? p.efeitos : []), ...(Array.isArray(p.efeitosPassivos) ? p.efeitosPassivos : [])];
        listas.forEach((e) => {
            const atributo = minusculo(e && e.atributo);
            if (!ATRIBUTOS_AMPLIFICAR.includes(atributo)) return;
            const valor = Number(e.valor);
            const escopo = normalizarEscopoAmplificar(e.escopo);
            if (!Number.isFinite(valor) || valor <= 1 || !escopo) return;
            saida.push({ fonteId: p.id, fonte: p, atributo, escopo, valor: Math.min(LIMITE_AMPLIFICAR, valor) });
        });
    });
    if (podeCachear) cache.set(ficha, saida);
    return saida;
}

const ehDaFicha = (ficha, poder) => !!(ficha && Array.isArray(ficha.poderes) && poder) &&
    ficha.poderes.some(p => p === poder || (p && poder.id != null && p.id === poder.id && p.nome === poder.nome));

// Fatores que valem para `poder`: { todos, status } (1 = nada). Só poderes da própria ficha; nunca a si mesmo.
export function fatoresDeAmplificacao(ficha, poder) {
    const neutro = { todos: 1, status: 1 };
    const lista = amplificadoresDaFicha(ficha);
    if (!lista.length || !ehDaFicha(ficha, poder)) return neutro;
    let todos = 1, status = 1;
    lista.forEach((a) => {
        if (a.fonte === poder || (a.fonteId != null && a.fonteId === poder.id)) return;
        if (!escopoAtinge(a.escopo, poder)) return;
        if (a.atributo === ATRIBUTO_AMPLIFICAR) todos = Math.max(todos, a.valor);
        else status = Math.max(status, a.valor);
    });
    return { todos, status };
}

// A cura em % (cura_percentual, e o antigo efetividade_cura, no atributo vida) não é ganho de Status: só o `amplificar` geral a atinge.
const ehDeStatus = (e) => !['efetividade_cura', 'cura_percentual'].includes(minusculo(e.propriedade)) && (ALVOS_STATUS.has(minusculo(e.atributo)) || viraPoderDireto(e));

// Uma lista de efeitos amplificada (cópias só dos que mudam; a mesma lista se nada muda).
export function amplificarLista(efeitos, { todos = 1, status = 1 } = {}) {
    if (!Array.isArray(efeitos) || (todos <= 1 && status <= 1)) return efeitos;
    let mudou = false;
    const saida = efeitos.map((e) => {
        if (!e || typeof e !== 'object' || NAO_AMPLIFICA.has(minusculo(e.atributo)) || PROPRIEDADES_QUE_NAO_AMPLIFICAM.has(minusculo(e.propriedade))) return e;
        const f = ehDeStatus(e) ? Math.max(todos, status) : todos;
        if (f <= 1) return e;
        const bruto = e.valor;
        if (typeof bruto === 'string' && !/^\s*[+-]?\d+([.,]\d+)?\s*$/.test(bruto)) return e;
        const v = parseFloat(String(bruto).replace(',', '.'));
        if (!Number.isFinite(v)) return e;
        mudou = true;
        // Poder direto abaixo de 1 é bônus (+50%): amplificado continua bônus, mesmo passando de 1 (core/estagios.js > marcaDeBonus).
        return { ...e, valor: Math.round(v * f * 1e6) / 1e6, ...(e.bonus ? { bonus: true } : marcaDeBonus(e, v)) };
    });
    return mudou ? saida : efeitos;
}

// Aplica nos efeitos ativos e passivos de um resultado do resolvedor ({ efeitos, efeitosPassivos, ... }).
export function amplificarResultado(resultado, ficha, poder) {
    if (!resultado) return resultado;
    const f = fatoresDeAmplificacao(ficha, poder);
    if (f.todos <= 1 && f.status <= 1) return resultado;
    const efeitos = amplificarLista(resultado.efeitos, f);
    const efeitosPassivos = amplificarLista(resultado.efeitosPassivos, f);
    if (efeitos === resultado.efeitos && efeitosPassivos === resultado.efeitosPassivos) return resultado;
    return { ...resultado, efeitos, efeitosPassivos };
}
