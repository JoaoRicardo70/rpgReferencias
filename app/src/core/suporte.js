// ==========================================
// ✨ SUPORTE — Cura e Buffs que um Poder, Habilidade, Técnica ou Item dá a quem usa e/ou a vários aliados (mesmo desenho dos
// estados que o golpe aplica, core/estadosGolpe.js, só que para o lado bom). Lógica pura; as escritas ficam em services/suporte.js.
//   suporte: { cura?: { dadosQtd, dadosFaces, fixo, percVida, escala?: { contadorId, perc }, energias?: { mana, aura, chakra, corpo } (% do máx. por turno, só passivo) }, buffs: [{ atributo, propriedade, valor }], duracao,
//              alvos: 'si' | 'aliados' | 'ambos', maxAlvos, custoPercentual, energia, acao }
// Escudo (opcional, só no uso ativo): `escudo: { valor, percVida, tipo: 'escudo'|'vidaTemporaria' }` dá a cada destinatário um escudo/Vida temporária de
// `valor` + `percVida`% da Vida máxima DELE (escala exibida; teto de core/escudos.js). Segue as regras de ficha.escudos (limite de 12, absorve antes da Vida).
// Energia (opcional, só no uso ativo): `restaura: { dadosQtd, dadosFaces, fixo, perc, energias: ['aura', ...] }` devolve a CADA energia da lista
// dados + valor fixo (escala exibida, uma rolagem só) + `perc`% do máximo dela, no alvo. Nunca passa do máximo.
// Cura: dados + valor fixo + % da Vida máxima do alvo (escala exibida), vezes a Eficácia de Cura dele (estados cortam a cura).
// Buffs: efeitos no mesmo formato de sempre ({ atributo, propriedade, valor }); ficam em ficha.buffsTemporarios por `duracao`
// turnos do próprio alvo (0 = até serem removidos) e entram em getEfeitosDeClasse, então valem em dano, acerto, CA, Ações etc.
// Este módulo NÃO importa a engine (attributes.js importa daqui).
// ==========================================
import { itemAnulado } from './anulacao.js';
import { ATRIBUTOS_AGRUPADOS, getPropriedadesDoAtributo } from './efeitos-constants.js';
import { converterEfeitoDeCura } from './curaPercentual.js';
import { blocoEfetivoDaArma } from './armaEspiritualEfeitos.js';
import { reliquiaEmUso, nomePadraoReliquia } from './acessoArmaEspiritual.js';
import { ATRIBUTO_DANO_DADOS, lerDadoDeDano, normalizarValorDanoDados, dadoDoEfeito } from './danoDados.js';
import { LIMITE_VALOR_ESCUDO } from './escudos.js';

export const LIMITES_SUPORTE = { buffs: 12, duracaoMax: 20, maxAlvos: 10, dadosQtd: 100, dadosFaces: 1000, buffsAtivosPorFicha: 30 };
export const MODOS_ALVO_SUPORTE = [
    { id: 'si', nome: 'Só em mim' }, { id: 'aliados', nome: 'Aliados escolhidos' }, { id: 'ambos', nome: 'Em mim e em aliados' }
];
// Uso (ativo): você usa e vale na hora. Passivo: fica ligado enquanto o Poder estiver Ativo / a Técnica ou o Item Equipados / a Arma em uso.
export const MODOS_SUPORTE = [{ id: 'uso', nome: 'Usar (ativo)' }, { id: 'passivo', nome: 'Sempre ligado (passivo)' }];
// Duração do buff dado no uso: por turnos do alvo, até o fim do combate, ou até ser removido.
export const DURACOES_SUPORTE = [{ id: 'turnos', nome: 'Por turnos' }, { id: 'combate', nome: 'Até o fim do combate' }, { id: 'permanente', nome: 'Até ser removido' }];
export const ACOES_SUPORTE = [
    { id: 'nenhuma', nome: 'Sem custo de Ação' }, { id: 'padrao', nome: 'Ação' }, { id: 'bonus', nome: 'Ação Bônus' }, { id: 'reacao', nome: 'Reação' }
];
const ENERGIAS = ['mana', 'aura', 'chakra'];
// Energias que o suporte PASSIVO pode regenerar por turno (% do máximo de cada uma).
export const ENERGIAS_REGENERAVEIS_SUPORTE = ['mana', 'aura', 'chakra', 'corpo'];

const inteiro = (v, min, max, padrao = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : padrao; };
const numero = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };

// 🔢 cura.escala = { contadorId, perc }: a cura ganha `perc`% por ponto do contador de quem usa (100 = dobra com 1 ponto, triplica com 2).
export const LIMITE_PERC_ESCALA_CURA = 10000;
function normalizarEscalaCura(e) {
    const contadorId = e && typeof e === 'object' ? String(e.contadorId ?? '').trim() : '';
    const perc = Math.min(LIMITE_PERC_ESCALA_CURA, numero(e && e.perc));
    return contadorId && perc > 0 ? { contadorId, perc } : null;
}
// { perc, nome } (perc = 100 sem aumento) da escala na ficha de quem usa; contador que não existe = sem aumento.
function percDaEscalaCura(escala, ficha) {
    const contador = escala && ficha && Array.isArray(ficha.contadores) ? ficha.contadores.find(c => c && String(c.id) === escala.contadorId) : null;
    const pontos = contador ? Math.max(0, numero(contador.valor)) : 0;
    return { perc: 100 + pontos * (escala ? escala.perc : 0), nome: contador ? String(contador.nome || 'contador') : '' };
}

// Mesma regra de atributo/propriedade do Editor de Efeitos (efeitos-constants.js).
const ATRIBUTOS_VALIDOS = new Set(ATRIBUTOS_AGRUPADOS.flatMap(g => g.options));
function buffValido(b) {
    if (!b || typeof b.atributo !== 'string' || typeof b.propriedade !== 'string') return false;
    // Bônus de dado de dano (core/danoDados.js): valor "NdM" ou { qtd, faces }, nunca um número.
    if (b.atributo === ATRIBUTO_DANO_DADOS) return b.propriedade === 'base' && !!lerDadoDeDano(dadoDoEfeito(b));
    if (!Number.isFinite(parseFloat(b.valor)) || !ATRIBUTOS_VALIDOS.has(b.atributo)) return false;
    return getPropriedadesDoAtributo(b.atributo).includes(b.propriedade);
}

// Buff na forma gravada: número, ou "NdM" (+ `quando`, só para dano_dados) no bônus de dado. O `quando` é validado na leitura (passaQuando falha fechado).
function buffNormalizado(b) {
    const nome = b.nome ? { nome: String(b.nome).slice(0, 60) } : {};
    if (b.atributo !== ATRIBUTO_DANO_DADOS) return { atributo: b.atributo, propriedade: b.propriedade, valor: numero(b.valor), ...nome };
    const quando = String(b.quando ?? '').trim().slice(0, 80);
    return { atributo: b.atributo, propriedade: 'base', valor: normalizarValorDanoDados(dadoDoEfeito(b)), ...nome, ...(quando ? { quando } : {}) };
}

export const TIPOS_ESCUDO_SUPORTE = ['escudo', 'vidaTemporaria'];

// Escudo/Vida temporária que o suporte dá a cada destinatário: { valor (fixo), percVida (% da Vida máxima do alvo, 0 a 1000), tipo } ou null (sem valor).
export function normalizarEscudoSuporte(e) {
    if (!e || typeof e !== 'object') return null;
    const valor = Math.floor(Math.max(0, Math.min(LIMITE_VALOR_ESCUDO, numero(e.valor))));
    const percVida = Math.max(0, Math.min(1000, numero(e.percVida)));
    if (valor <= 0 && percVida <= 0) return null;
    return { valor, percVida, tipo: TIPOS_ESCUDO_SUPORTE.includes(e.tipo) ? e.tipo : 'escudo' };
}

// Pontos de escudo (escala exibida) para um alvo: valor fixo + % da Vida máxima EXIBIDA dele, inteiro, no máximo LIMITE_VALOR_ESCUDO.
export function calcularEscudoSuporte(suporte, vidaMaxExibida = 0) {
    const s = normalizarSuporte(suporte);
    if (!s || !s.escudo) return { total: 0, tipo: 'escudo', detalhe: '' };
    const porVida = Math.floor(Math.max(0, Number(vidaMaxExibida) || 0) * (s.escudo.percVida / 100));
    const total = Math.min(LIMITE_VALOR_ESCUDO, s.escudo.valor + porVida);
    const partes = [];
    if (s.escudo.valor > 0) partes.push(`${s.escudo.valor}`);
    if (s.escudo.percVida > 0) partes.push(`${s.escudo.percVida}% da Vida = ${porVida}`);
    return { total, tipo: s.escudo.tipo, detalhe: partes.join(' + ') };
}

// Energias que o uso ativo devolve ("1d12+4 de Aura", "300 de todas as Energias") ou null (sem valor ou sem energia escolhida).
export function normalizarRestauraSuporte(r) {
    if (!r || typeof r !== 'object') return null;
    const energias = ENERGIAS_REGENERAVEIS_SUPORTE.filter(k => Array.isArray(r.energias) && r.energias.includes(k));
    const n = {
        dadosQtd: inteiro(r.dadosQtd, 0, LIMITES_SUPORTE.dadosQtd), dadosFaces: inteiro(r.dadosFaces, 2, LIMITES_SUPORTE.dadosFaces, 20),
        fixo: Math.max(0, numero(r.fixo)), perc: Math.max(0, Math.min(100, numero(r.perc))), energias
    };
    return energias.length > 0 && (n.dadosQtd > 0 || n.fixo > 0 || n.perc > 0) ? n : null;
}

// Uma rolagem vale para todas as energias da lista: { fixo } em pontos exibidos (dados + fixo) e `perc` do máximo de cada uma.
export function rolarRestauraSuporte(suporte, rolar = (f) => Math.floor(Math.random() * f) + 1) {
    const s = normalizarSuporte(suporte);
    if (!s || !s.restaura) return null;
    let pontos = s.restaura.fixo;
    for (let i = 0; i < s.restaura.dadosQtd; i++) pontos += rolar(s.restaura.dadosFaces);
    return { pontos, perc: s.restaura.perc, energias: s.restaura.energias };
}

export function normalizarSuporte(s) {
    if (!s || typeof s !== 'object') return null;
    const cura = s.cura && typeof s.cura === 'object' ? {
        dadosQtd: inteiro(s.cura.dadosQtd, 0, LIMITES_SUPORTE.dadosQtd), dadosFaces: inteiro(s.cura.dadosFaces, 2, LIMITES_SUPORTE.dadosFaces, 20),
        fixo: Math.max(0, numero(s.cura.fixo)), percVida: Math.max(0, Math.min(1000, numero(s.cura.percVida)))
    } : null;
    const escalaCura = cura && normalizarEscalaCura(s.cura.escala);
    if (escalaCura) cura.escala = escalaCura;
    // Energias (% do máximo por turno) só valem no passivo; zeros e valores inválidos saem.
    if (cura && s.modo === 'passivo' && s.cura.energias && typeof s.cura.energias === 'object') {
        const energias = {};
        ENERGIAS_REGENERAVEIS_SUPORTE.forEach((k) => { const v = Math.min(100, numero(s.cura.energias[k])); if (v > 0) energias[k] = v; });
        if (Object.keys(energias).length > 0) cura.energias = energias;
    }
    const temCura = cura && (cura.dadosQtd > 0 || cura.fixo > 0 || cura.percVida > 0 || !!cura.energias);
    const buffs = (Array.isArray(s.buffs) ? s.buffs : []).map(converterEfeitoDeCura).filter(buffValido).slice(0, LIMITES_SUPORTE.buffs).map(buffNormalizado);
    const passivo = s.modo === 'passivo';
    // O escudo só vale no uso ativo (o suporte passivo vale só em quem está com o Poder/Item e não cria escudos).
    const escudo = passivo ? null : normalizarEscudoSuporte(s.escudo);
    const restaura = passivo ? null : normalizarRestauraSuporte(s.restaura);
    if (!temCura && buffs.length === 0 && !escudo && !restaura) return null;
    const duracao = inteiro(s.duracao, 0, LIMITES_SUPORTE.duracaoMax, 3);
    // Fichas/pedidos antigos só tinham `duracao` (0 = até remover).
    const duracaoModo = DURACOES_SUPORTE.some(d => d.id === s.duracaoModo) ? s.duracaoModo : (duracao > 0 ? 'turnos' : 'permanente');
    return {
        ...(temCura ? { cura } : {}),
        ...(escudo ? { escudo } : {}),
        ...(restaura ? { restaura } : {}),
        buffs,
        modo: passivo ? 'passivo' : 'uso',
        duracaoModo: passivo ? 'permanente' : duracaoModo,
        duracao: duracaoModo === 'turnos' && !passivo ? Math.max(1, duracao) : 0,
        // Passivo vale só para quem está com o Poder/Item: sem aliados, sem custo e sem Ação (ele só fica ligado).
        alvos: passivo ? 'si' : (MODOS_ALVO_SUPORTE.some(m => m.id === s.alvos) ? s.alvos : 'aliados'),
        maxAlvos: inteiro(s.maxAlvos, 1, LIMITES_SUPORTE.maxAlvos, 3),
        custoPercentual: passivo ? 0 : Math.max(0, Math.min(100, numero(s.custoPercentual))),
        energia: ENERGIAS.includes(s.energia) ? s.energia : 'mana',
        acao: passivo ? 'nenhuma' : (ACOES_SUPORTE.some(a => a.id === s.acao) ? s.acao : 'padrao')
    };
}

// 🧪 Suprimento que se gasta: Consumível/Poção da Mochila. Sem quantidade gravada conta como 1.
export const ehConsumivel = (item) => !!item && item.tipo === 'consumivel';
export const quantidadeDoConsumivel = (item) => {
    const q = item && item.quantidade;
    return q === undefined || q === null || q === '' ? 1 : Math.max(0, Math.floor(Number(q)) || 0);
};

// Suporte normalizado de um Poder/Técnica/Item. O Consumível só tem uso ativo (gasta 1 por vez), mesmo que tenha sido um item passivo antes.
export function suporteDoItem(item) {
    const bruto = item && item.suporte;
    return normalizarSuporte(bruto && ehConsumivel(item) ? { ...bruto, modo: 'uso' } : bruto);
}

// Quantos destinatários o uso permite (eu + aliados escolhidos), e se eu entro.
export function destinatariosPermitidos(suporte, aliadosEscolhidos = []) {
    const s = normalizarSuporte(suporte);
    if (!s) return { eu: false, aliados: [] };
    const aliados = [...new Set((aliadosEscolhidos || []).filter(Boolean))];
    if (s.alvos === 'si') return { eu: true, aliados: [] };
    if (s.alvos === 'aliados') return { eu: false, aliados: aliados.slice(0, s.maxAlvos) };
    return { eu: true, aliados: aliados.slice(0, s.maxAlvos) };
}

// Cura (escala EXIBIDA) para um alvo. `vidaMaxExibida` do alvo, `eficacia` = calcularEficaciaCura(alvo) (1 = sem cortes).
// `fichaDeQuemUsa` = de onde sai o contador que aumenta a cura (cura.escala).
export function calcularCuraSuporte(suporte, { vidaMaxExibida = 0, eficacia = 1, rolar = (f) => Math.floor(Math.random() * f) + 1, fichaDeQuemUsa = null } = {}) {
    const s = normalizarSuporte(suporte);
    if (!s || !s.cura) return { total: 0, base: 0, detalhe: '' };
    const { dadosQtd, dadosFaces, fixo, percVida } = s.cura;
    let dados = 0;
    for (let i = 0; i < dadosQtd; i++) dados += rolar(dadosFaces);
    const porVida = Math.floor(Math.max(0, Number(vidaMaxExibida) || 0) * (percVida / 100));
    const escala = percDaEscalaCura(s.cura.escala, fichaDeQuemUsa);
    const semEscala = dados + fixo + porVida;
    // Multiplica antes de dividir: 100 × 1,15 em ponto flutuante dá 114,99… e perderia 1 no piso.
    const base = escala.perc === 100 ? semEscala : semEscala * escala.perc / 100;
    const f = Math.max(0, Number(eficacia));
    const total = Math.floor(base * (Number.isFinite(f) ? f : 1));
    const partes = [];
    if (dadosQtd > 0) partes.push(`${dadosQtd}d${dadosFaces} = ${dados}`);
    if (fixo > 0) partes.push(`+${fixo}`);
    if (percVida > 0) partes.push(`${percVida}% da Vida = ${porVida}`);
    return { total, base, detalhe: `${partes.join(' ')}${escala.perc !== 100 ? ` × ${Math.round(escala.perc) / 100} (${escala.nome})` : ''}${f !== 1 ? ` × cura ${Math.round(f * 1000) / 10}%` : ''}` };
}

// ---------- Buffs temporários na ficha ----------

export function buffsTemporariosDaFicha(ficha) {
    const lista = Array.isArray(ficha && ficha.buffsTemporarios) ? ficha.buffsTemporarios : [];
    return lista.filter(b => b && Array.isArray(b.efeitos) && b.efeitos.length > 0)
        .map(b => ({ id: String(b.id), nome: String(b.nome || 'Buff'), fonte: String(b.fonte || ''), efeitos: b.efeitos, restantes: Number.isFinite(Number(b.restantes)) ? Math.floor(Number(b.restantes)) : 0, ...(b.ateFimCombate ? { ateFimCombate: true } : {}) }))
        .slice(0, LIMITES_SUPORTE.buffsAtivosPorFicha);
}

// Efeitos de todos os buffs ativos (para getEfeitosDeClasse).
export function efeitosDeBuffsTemporarios(ficha) {
    if (!ficha || !Array.isArray(ficha.buffsTemporarios) || ficha.buffsTemporarios.length === 0) return [];
    return buffsTemporariosDaFicha(ficha).flatMap(b => b.efeitos.map(e => ({ atributo: e.atributo, propriedade: e.propriedade, valor: e.valor, nome: e.nome || b.nome, ...(e.quando ? { quando: e.quando } : {}), ...(e.escopo ? { escopo: e.escopo } : {}) })));
}

// Soma um buff novo à lista (mesma origem + mesmo nome renova em vez de empilhar). Devolve a lista NOVA.
export function somarBuffTemporario(lista, { id, nome, fonte, efeitos, duracao, duracaoModo = 'turnos' }) {
    const atuais = buffsTemporariosDaFicha({ buffsTemporarios: lista });
    const novo = { id: String(id), nome: String(nome || 'Buff').slice(0, 60), fonte: String(fonte || '').slice(0, 60), efeitos, restantes: duracaoModo === 'turnos' ? inteiro(duracao, 0, LIMITES_SUPORTE.duracaoMax, 3) : 0, ...(duracaoModo === 'combate' ? { ateFimCombate: true } : {}) };
    const i = atuais.findIndex(b => b.nome === novo.nome && b.fonte === novo.fonte);
    if (i >= 0) atuais[i] = novo; else atuais.push(novo);
    return atuais.slice(-LIMITES_SUPORTE.buffsAtivosPorFicha);
}

// Início do turno do dono: cada buff com duração perde 1 turno; os que acabam saem. Devolve { lista, expirados }.
export function passarTurnoDosBuffs(ficha) {
    const expirados = [];
    const lista = [];
    buffsTemporariosDaFicha(ficha).forEach((b) => {
        if (b.restantes <= 0) { lista.push(b); return; } // 0 = sem prazo
        if (b.restantes - 1 <= 0) { expirados.push(b.nome); return; }
        lista.push({ ...b, restantes: b.restantes - 1 });
    });
    return { lista, expirados };
}

// Fim do combate: saem os buffs "até o fim do combate" (os por turnos seguem o prazo deles, os permanentes ficam).
export function removerBuffsDoCombate(lista) {
    return buffsTemporariosDaFicha({ buffsTemporarios: lista }).filter(b => !b.ateFimCombate);
}

export function removerBuffTemporario(lista, id) {
    return buffsTemporariosDaFicha({ buffsTemporarios: lista }).filter(b => b.id !== String(id));
}

// ---------- Suporte PASSIVO (sempre ligado) ----------

// Onde há suporte em vigor: Poder Ativo, Técnica/Item Equipados e a Arma Espiritual em uso (estado efetivo).
export function fontesDeSuporte(ficha) {
    if (!ficha) return [];
    const fontes = [];
    (ficha.poderes || []).forEach(p => { if (p && p.ativa && p.suporte && !itemAnulado(ficha, 'poderes', p.id)) fontes.push({ nome: p.nome || 'Poder', suporte: p.suporte }); });
    (ficha.ataquesElementais || []).forEach(m => { if (m && m.equipado && m.suporte && !itemAnulado(ficha, 'ataquesElementais', m.id)) fontes.push({ nome: m.nome || 'Técnica', suporte: m.suporte }); });
    (ficha.inventario || []).forEach(i => { if (i && i.equipado && i.suporte && !ehConsumivel(i)) fontes.push({ nome: i.nome || 'Item', suporte: i.suporte }); });
    const bloco = blocoEfetivoDaArma(ficha);
    if (bloco.suporte) fontes.push({ nome: (reliquiaEmUso(ficha) || {}).nome || nomePadraoReliquia(ficha), suporte: bloco.suporte });
    return fontes;
}

export function suportesPassivos(ficha) {
    return fontesDeSuporte(ficha).map(f => ({ nome: f.nome, suporte: normalizarSuporte(f.suporte) })).filter(f => f.suporte && f.suporte.modo === 'passivo');
}

// Buffs dos suportes passivos, no formato de efeitos (entram em getEfeitosDeClasse; somem quando o Poder/Item desliga).
export function efeitosDeSuportePassivo(ficha) {
    return suportesPassivos(ficha).flatMap(f => f.suporte.buffs.map(b => ({ atributo: b.atributo, propriedade: b.propriedade, valor: b.valor, nome: b.nome || f.nome, ...(b.quando ? { quando: b.quando } : {}) })));
}

// Cura passiva no começo do turno do dono (escala EXIBIDA, antes da Eficácia de Cura): [{ nome, valor, detalhe }] e o total.
export function curaPassivaDoTurno(ficha, { vidaMaxExibida = 0, rolar } = {}) {
    const partes = suportesPassivos(ficha).filter(f => f.suporte.cura).map((f) => {
        const c = calcularCuraSuporte(f.suporte, { vidaMaxExibida, eficacia: 1, rolar, fichaDeQuemUsa: ficha });
        return { nome: f.nome, valor: c.total, detalhe: c.detalhe };
    }).filter(p => p.valor > 0);
    return { total: partes.reduce((s, p) => s + p.valor, 0), partes };
}

// Energias que o suporte passivo regenera no começo do turno do dono: % do máximo de cada uma (soma das fontes).
// { porEnergia: { mana: { pct, fontes: [{ nome, pct }] } }, vazio } — só entram as energias com pct > 0.
export function curaEnergiasPassivaDoTurno(ficha) {
    const porEnergia = {};
    suportesPassivos(ficha).forEach((f) => {
        const en = f.suporte.cura && f.suporte.cura.energias;
        if (!en) return;
        ENERGIAS_REGENERAVEIS_SUPORTE.forEach((k) => {
            const pct = Number(en[k]) || 0;
            if (pct <= 0) return;
            if (!porEnergia[k]) porEnergia[k] = { pct: 0, fontes: [] };
            porEnergia[k].pct += pct;
            porEnergia[k].fontes.push({ nome: f.nome, pct });
        });
    });
    return { porEnergia, vazio: Object.keys(porEnergia).length === 0 };
}

// ---------- Cura reduzida (efeito "ao acertar" reduzirCuraAlvo) ----------

// Buff temporário de cura reduzida: efeito { atributo: 'cura', propriedade: 'cura_reduzida', valor: fator 0.01..1 }. Não mexe em nenhum atributo
// (getBuffs ignora a propriedade desconhecida); só calcularEficaciaCura lê.
export const NOME_BUFF_CURA_REDUZIDA = 'Cura reduzida';
export const PROPRIEDADE_CURA_REDUZIDA = 'cura_reduzida';

export function fatorDeBuffCura(buff) {
    const ef = buff && Array.isArray(buff.efeitos) ? buff.efeitos.find(e => e && e.propriedade === PROPRIEDADE_CURA_REDUZIDA) : null;
    const f = ef ? Number(ef.valor) : NaN;
    return Number.isFinite(f) && f > 0 && f <= 1 ? f : null;
}

// Algum buff temporário NEGATIVO vigente (conta como debuff em `alvo_com_debuff`): cura reduzida ou um efeito base com valor < 0 (ex.: -3 de Evasiva
// posto por "debuffAlvo" ao acertar). O bônus de dado `dano_dados` nunca conta.
const buffNegativo = (b) => b.efeitos.some(e => e && (
    e.propriedade === PROPRIEDADE_CURA_REDUZIDA || (e.propriedade === 'base' && e.atributo !== 'dano_dados' && Number(e.valor) < 0)
));
export const temBuffNegativo = (ficha) => buffsTemporariosDaFicha(ficha).some(buffNegativo);

// ⏳ Estende em `turnos` os buffs NEGATIVOS com prazo. Devolve { lista, nomes } (nomes vazio = nada a gravar).
export function estenderBuffsNegativos(lista, turnos) {
    const nomes = [];
    const nova = buffsTemporariosDaFicha({ buffsTemporarios: lista }).map((b) => {
        if (!(b.restantes > 0) || !buffNegativo(b)) return b;
        nomes.push(b.nome);
        return { ...b, restantes: Math.min(99, b.restantes + turnos) };
    });
    return { lista: nova, nomes };
}

// Menor fator entre os buffs de cura reduzida vigentes (1 = sem redução). Fatores de fontes diferentes NÃO se multiplicam.
export function menorFatorCuraReduzida(ficha) {
    let menor = 1;
    buffsTemporariosDaFicha(ficha).forEach((b) => { const f = fatorDeBuffCura(b); if (f !== null && f < menor) menor = f; });
    return menor;
}
