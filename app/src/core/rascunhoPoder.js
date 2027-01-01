// ==========================================
// RASCUNHO DO FORMULÁRIO DO "LIVRO DOS PODERES" — lógica pura.
//
// O formulário de Habilidade/Forma/Poder tem ~40 campos. O rascunho é um objeto PLANO (JSON puro) com
// todos eles + `poderEditandoId` + `abertas` (quais seções do acordeão estão abertas). Ele vive na store
// (stores/useStore.js > rascunhosPoder, só em memória: NÃO vai pro Firebase nem pro localStorage da ficha),
// chaveado por dono da ficha + categoria, para sobreviver a trocar de página do livro e de aba.
// ==========================================
import { lerSemDefesa, textoSemDefesa } from './semDefesa.js';
import { normalizarTipoAcao } from './acoesTecnica';
import { normalizarCustosPorTurno } from './custoPorTurno';
import { normalizarEscudoAoLigar } from './escudos';
import { normalizarRecargaConfig } from './recargaPoder';
import { normalizarGatilhos } from './gatilhos';
import { contadoresDoPoder, normalizarContadorRascunho } from './contadores';
import { normalizarDadosExtra, normalizarStatusFatores } from './danoDados';
import { reutilizacaoFormVazio, reutilizacaoParaForm } from './reutilizacao';
import { ESTAGIOS_PADRAO, normalizarEstagios, temEstagios, marcoParaRascunho } from './estagios';
import { converterListaDeCura } from './curaPercentual.js';

export const SECOES_FORM = ['basico', 'origem', 'combate', 'efeitos', 'gatilhos', 'avancado'];
export const SECOES_PADRAO = Object.freeze({ basico: true, origem: false, combate: false, efeitos: false, gatilhos: false, avancado: false });

const estagiosVazio = () => ({ ...ESTAGIOS_PADRAO, nomes: '' });

// Chave do rascunho: um por dono da ficha e por categoria (habilidade | forma | poder).
export const chaveRascunhoPoder = (dono, categoria) => `${dono || '_'}|${categoria || 'habilidade'}`;
// Chave que lembra qual categoria estava aberta no livro.
export const chaveAbaRascunhoPoder = (dono) => `${dono || '_'}|_aba`;

export function rascunhoVazio() {
    return {
        poderEditandoId: null,
        nome: '', descricao: '', vertente: '', elemento: '', elementosAfetados: '', imagemUrl: '',
        dadosQtd: 0, dadosFaces: 20, dadosExtra: [], statusFatores: {}, custoPercentual: 0, custoPercentualMax: 0,
        semComoPoder: false, danoVerdadeiro: false, semDefesa: {}, tipoAcao: '', uso: 'ligar',
        usosMax: '', usosPor: 'cena',
        custoTurno: { modo: 'fixo', valor: '', energia: 'mana' },
        custoTurnoExtras: [],
        cobrarAoAtivar: false,
        recargaTurnos: '',
        reutilizacao: reutilizacaoFormVazio(),
        escudo: { nome: '', valor: '', tipo: 'escudo' },
        gatilhos: [], gatilhosDescartados: [],
        contadoresRascunho: [],
        alcance: 1, area: 0, arma: '', empurrao: '', arremesso: null,
        nasceDe: null, requisitos: [],
        maestria: 0, fadigaPorUso: 15, maestriaRequerida: 0,
        maestriaMexida: false, // só grava a Maestria se ela foi mudada aqui: um Treino pode tê-la subido com o formulário aberto
        pasta: '',
        estagios: estagiosVazio(),
        efeitos: [], efeitosPassivos: [],
        nomeEfeito: '', novoAtr: 'forca', novoProp: 'base', novoVal: '', novoQuando: '', novoEscopo: '',
        nomeEfeitoPassivo: '', novoAtrPassivo: 'evasiva', novoPropPassivo: 'base', novoValPassivo: '', novoQuandoPassivo: '', novoEscopoPassivo: '',
        // Escala do efeito em edição (core/escalaEfeito.js): por contador, por aliado em campo e "vale para aliados".
        novoEscala: { contadorId: '', fator: '', aliFator: '', aliTipo: '', aliValor: '', paraAliados: false, paraInimigos: false, movFator: '', movMax: '' },
        novoEscalaPassivo: { contadorId: '', fator: '', aliFator: '', aliTipo: '', aliValor: '', paraAliados: false, paraInimigos: false, movFator: '', movMax: '' },
        abertas: { ...SECOES_PADRAO },
    };
}

const clonar = (v) => JSON.parse(JSON.stringify(v));

// Campos que NÃO contam como "o jogador escreveu alguma coisa" (seletores com valor padrão e estado de UI).
const IGNORADOS_NO_CONTEUDO = ['abertas', 'novoAtr', 'novoProp', 'novoAtrPassivo', 'novoPropPassivo'];

// true se o rascunho difere do formulário vazio (ou se está reescrevendo um poder existente).
export function rascunhoTemConteudo(r) {
    if (!r || typeof r !== 'object') return false;
    const vazio = rascunhoVazio();
    return Object.keys(vazio).some(k => {
        if (IGNORADOS_NO_CONTEUDO.includes(k) || k === 'poderEditandoId') return false;
        return JSON.stringify(r[k]) !== JSON.stringify(vazio[k]);
    });
}

// Completa um rascunho vindo da store com os padrões (campos que não existiam) — nunca devolve algo parcial.
export function completarRascunho(r) {
    const vazio = rascunhoVazio();
    const base = r && typeof r === 'object' ? clonar(r) : {};
    const out = { ...vazio, ...base };
    out.abertas = { ...SECOES_PADRAO, ...(base.abertas || {}) };
    out.estagios = { ...vazio.estagios, ...(base.estagios || {}) };
    out.custoTurno = { ...vazio.custoTurno, ...(base.custoTurno || {}) };
    out.escudo = { ...vazio.escudo, ...(base.escudo || {}) };
    out.reutilizacao = { ...vazio.reutilizacao, ...(base.reutilizacao && typeof base.reutilizacao === 'object' ? base.reutilizacao : {}) };
    out.novoEscala = { ...vazio.novoEscala, ...(base.novoEscala || {}) };
    out.novoEscalaPassivo = { ...vazio.novoEscalaPassivo, ...(base.novoEscalaPassivo || {}) };
    out.dadosExtra = normalizarDadosExtra(out.dadosExtra).lista;
    out.statusFatores = normalizarStatusFatores(out.statusFatores).fatores;
    ['gatilhos', 'gatilhosDescartados', 'contadoresRascunho', 'efeitos', 'efeitosPassivos', 'custoTurnoExtras'].forEach(k => { if (!Array.isArray(out[k])) out[k] = []; });
    // 💚 Multiplicador de cura antigo (efetividade_cura) vira % direta (core/curaPercentual.js) dos dois lados da comparação de rascunho:
    // abrir um poder antigo não conta como alteração.
    out.efeitos = converterListaDeCura(out.efeitos);
    out.efeitosPassivos = converterListaDeCura(out.efeitosPassivos);
    return out;
}

// Rascunho preenchido a partir de um poder já gravado (✎ na lista). Não altera `p`.
// `contadoresDaFicha` (ficha.contadores): os que têm poderId = p.id entram em `contadoresRascunho` para editar junto.
export function rascunhoDoPoder(p, contadoresDaFicha) {
    const r = rascunhoVazio();
    const custosSalvos = normalizarCustosPorTurno(p.custoPorTurno);
    const custoSalvo = custosSalvos[0] || null;
    const normG = normalizarGatilhos(p.gatilhos);
    r.poderEditandoId = p.id;
    r.nome = p.nome || '';
    r.descricao = p.descricao || '';
    r.vertente = p.vertente || '';
    r.elemento = p.elemento || '';
    r.elementosAfetados = p.elementosAfetados || '';
    r.imagemUrl = p.imagemUrl || '';
    r.dadosQtd = p.dadosQtd || 0;
    r.dadosFaces = p.dadosFaces || 20;
    r.dadosExtra = clonar(normalizarDadosExtra(p.dadosExtra).lista);
    r.statusFatores = clonar(normalizarStatusFatores(p.statusFatores).fatores);
    r.custoPercentual = p.custoPercentual || 0;
    r.custoPercentualMax = p.custoPercentualMax || 0;
    r.semComoPoder = !!p.semComoPoder;
    r.danoVerdadeiro = p.danoVerdadeiro === true;
    r.semDefesa = lerSemDefesa(p);
    r.tipoAcao = normalizarTipoAcao(p.tipoAcao);
    r.uso = p.uso === 'ataque' || p.uso === 'infusao' || p.uso === 'direto' ? p.uso : 'ligar';
    r.usosMax = p.usosMax || '';
    r.usosPor = p.usosPor || 'cena';
    r.custoTurno = custoSalvo ? { modo: custoSalvo.modo, valor: custoSalvo.valor, energia: custoSalvo.energia } : r.custoTurno;
    // Custos por turno em outras energias (o primeiro fica no campo principal).
    r.custoTurnoExtras = custosSalvos.slice(1).map(c => ({ modo: c.modo, valor: c.valor, energia: c.energia }));
    r.cobrarAoAtivar = p.cobrarAoAtivar === true;
    r.recargaTurnos = p.recargaTurnos || '';
    r.reutilizacao = reutilizacaoParaForm(p.reutilizacao);
    r.escudo = normalizarEscudoAoLigar(p.escudoAoLigar) || r.escudo;
    r.gatilhos = clonar(normG.gatilhos);
    r.gatilhosDescartados = clonar(normG.descartados);
    r.contadoresRascunho = contadoresDoPoder({ contadores: contadoresDaFicha }, p.id).map(normalizarContadorRascunho).filter(Boolean);
    r.alcance = p.alcance || 1;
    r.empurrao = p.empurrao || '';
    r.arremesso = p.arremesso || null;
    r.nasceDe = p.nasceDe && typeof p.nasceDe === 'object' ? clonar(p.nasceDe) : null;
    r.requisitos = p.requisitos && typeof p.requisitos === 'object' ? clonar(Object.values(p.requisitos)) : [];
    r.area = p.area || 0;
    r.arma = p.armaVinculada || '';
    r.maestria = p.maestria || 0;
    r.fadigaPorUso = p.fadigaPorUso !== undefined ? p.fadigaPorUso : 15;
    r.maestriaRequerida = p.maestriaRequerida || 0;
    r.pasta = p.pasta || '';
    if (temEstagios(p)) {
        const cfg = normalizarEstagios(p.estagios);
        r.estagios = clonar({ ...cfg, nomes: cfg.nomes.join('\n'), marcos: cfg.marcos.map(marcoParaRascunho) });
    }
    r.efeitos = clonar(p.efeitos || []);
    r.efeitosPassivos = clonar(p.efeitosPassivos || []);
    // Seções com conteúdo já abrem sozinhas ao editar um poder existente.
    const sec = resumirSecoes(r);
    r.abertas = { basico: true, combate: !!sec.combate.resumo, efeitos: !!sec.efeitos.resumo, gatilhos: !!sec.gatilhos.resumo, avancado: !!sec.avancado.resumo };
    return r;
}

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const num = (v) => parseFloat(v) || 0;

// Resumo curto (e aviso, se houver) de cada seção do formulário, para o cabeçalho do acordeão.
export function resumirSecoes(r) {
    const c = completarRascunho(r);
    const basico = [c.uso === 'ataque' ? '⚔️ Ataque' : c.uso === 'infusao' ? '✨ Infusão' : c.uso === 'direto' ? '🎯 Uso direto' : '', c.vertente, (c.vertente || '').toLowerCase().includes('elemental') ? c.elemento : ''].filter(Boolean).join(' · ');

    const combate = [];
    if (num(c.dadosQtd) > 0) combate.push(`${num(c.dadosQtd)}d${num(c.dadosFaces) || 20}`);
    if (c.dadosExtra.length > 0) combate.push(`+${c.dadosExtra.map(d => `${d.qtd}d${d.faces}`).join('+')}`);
    if (Object.keys(c.statusFatores).length > 0) combate.push(`fatores ${Object.keys(c.statusFatores).map(k => `${c.statusFatores[k]}x${k}`).join(' ')}`);
    if (num(c.custoPercentual) > 0 || num(c.custoPercentualMax) > 0) {
        combate.push(num(c.custoPercentualMax) > num(c.custoPercentual) ? `custo ${num(c.custoPercentual)}–${num(c.custoPercentualMax)}%` : `custo ${num(c.custoPercentual)}%`);
    }
    if (c.semComoPoder) combate.push('sem Como Poder');
    if (c.danoVerdadeiro) combate.push('dano verdadeiro');
    if (textoSemDefesa(c.semDefesa)) combate.push(textoSemDefesa(c.semDefesa).toLowerCase());
    if (c.tipoAcao) combate.push('ação definida');
    if (num(c.area) > 0) combate.push(`área ${num(c.area)}Q`);
    if (num(c.alcance) > 1) combate.push(`alcance ${num(c.alcance)}Q`);
    if (c.arma) combate.push('arma vinculada');

    const efeitos = [];
    if (c.efeitos.length) efeitos.push(plural(c.efeitos.length, 'efeito', 'efeitos'));
    if (c.efeitosPassivos.length) efeitos.push(plural(c.efeitosPassivos.length, 'passivo', 'passivos'));
    const pendente = !!(String(c.nomeEfeito).trim() || String(c.novoVal).trim() || String(c.nomeEfeitoPassivo).trim() || String(c.novoValPassivo).trim());

    const avancado = [];
    if (num(c.usosMax) > 0) avancado.push(plural(num(c.usosMax), 'uso', 'usos'));
    if (num(c.custoTurno.valor) > 0 || c.custoTurnoExtras.some(x => x && num(x.valor) > 0)) avancado.push(c.cobrarAoAtivar ? 'custo por turno e ao ativar' : 'custo por turno');
    if (normalizarRecargaConfig(c.recargaTurnos)) avancado.push(`recarga ${normalizarRecargaConfig(c.recargaTurnos)}`);
    if (c.reutilizacao && c.reutilizacao.modo) avancado.push('reutilização');
    if (num(c.escudo.valor) > 0) avancado.push('escudo');
    if (c.estagios.habilitado) avancado.push('Estágios ativos');
    if (num(c.maestria) > 0) avancado.push(`maestria ${num(c.maestria)}%`);
    if (num(c.maestriaRequerida) > 0) avancado.push(`exige ${num(c.maestriaRequerida)}%`);
    if (String(c.pasta).trim()) avancado.push(`pasta ${String(c.pasta).trim()}`);

    const origem = [];
    if (c.nasceDe && c.nasceDe.tipo) origem.push('nasce de outra');
    const nReq = Array.isArray(c.requisitos) ? c.requisitos.length : 0;
    if (nReq) origem.push(plural(nReq, 'requisito', 'requisitos'));

    return {
        basico: { resumo: basico, erro: '' },
        origem: { resumo: origem.join(' · '), erro: '' },
        combate: { resumo: combate.join(' · '), erro: '' },
        efeitos: { resumo: efeitos.join(' · '), erro: pendente ? 'efeito digitado e não adicionado' : '' },
        gatilhos: { resumo: [c.contadoresRascunho.length ? plural(c.contadoresRascunho.length, 'contador', 'contadores') : '', c.gatilhos.length ? plural(c.gatilhos.length, 'gatilho', 'gatilhos') : ''].filter(Boolean).join(' · '), erro: c.gatilhosDescartados.length ? plural(c.gatilhosDescartados.length, 'gatilho inválido', 'gatilhos inválidos') : '' },
        avancado: { resumo: avancado.join(' · '), erro: '' },
    };
}

// true se `atual` tem alguma diferença de CONTEÚDO em relação a `original` (ignora o estado de UI do acordeão
// e a Maestria que ninguém mudou no formulário: um Treino pode tê-la subido na ficha enquanto isso).
export function rascunhoDifere(atual, original) {
    const a = completarRascunho(atual);
    const o = completarRascunho(original);
    const fora = ['abertas', 'poderEditandoId', 'maestriaMexida', ...(a.maestriaMexida ? [] : ['maestria'])];
    return Object.keys(rascunhoVazio()).some(k => !fora.includes(k) && JSON.stringify(a[k]) !== JSON.stringify(o[k]));
}

// true se descartar/sobrescrever o rascunho `r` perderia trabalho: reescrevendo um poder existente, só se mudou
// em relação ao gravado (em `poderes`); sem poder original, se há qualquer conteúdo.
export function rascunhoTemAlteracao(r, poderes, contadores) {
    if (!r || typeof r !== 'object') return false;
    const original = r.poderEditandoId ? (poderes || []).find(po => po && po.id === r.poderEditandoId) : null;
    return original ? rascunhoDifere(r, rascunhoDoPoder(original, contadores)) : rascunhoTemConteudo(r);
}
