// ==========================================
// ⚡ HABILIDADES DENTRO DO PODER — lógica pura. Qualquer Poder do Grimório (Habilidade, Forma, Poder, Ocular, Infinity,
// Singularidade...) pode ter várias Habilidades próprias, cada uma com nome, uso, limite, dados, Genjutsu e efeito:
//   poder.habilidades = [{ id, nome, descricao, tipo, dados?, custo?, usosMax?, usosPor?, recargaTurnos?, efeitoMesa?,
//                          semPoderLigado?, secreta?, genjutsu?,
//                          alvo?: 'si'|'um'|'varios', maxAlvos?, dano?, estados?, suporte?, suporteEmMim? }]
// Efeitos automáticos (aplicados por services/habilidadesEfeitos.js): `dano` = { valor: 'NdM+K' ou número, elemento?, tiposDano?,
// verdadeiro? }; `estados` = formato de core/estadosGolpe.js; `suporte` = Cura/Escudo/Bônus de core/suporte.js.
// `efeitoMesa` é o que o app não calcula: sai no aviso de uso para o Mestre resolver.
// O ESTADO (usos gastos e recarga) fica fora do Poder, em ficha.combate, para as cópias (ensinar/dar/modelo) saírem limpas:
//   combate.usosPoderes[chave] (o mesmo dos Poderes: o descanso apaga) e combate.recargasHab[chave] = turnos que faltam.
// ==========================================
import { normalizarAnula } from './anulacao.js';
import { normalizarInvoca } from './invocacao.js';
import { normalizarUsos, usosRestantes, gastarUso, PERIODOS_DE_USO } from './usosPoder';
import { normalizarRecarga, normalizarRecargaConfig, sortearRecarga, descreverRecargaConfig } from './recargaPoder';
import { lerCustosPorTurno, cobrarCustoDeAtivacao, ENERGIAS_CUSTO } from './custoPorTurno';
import { normalizarGenjutsu } from './ilusoes';
import { motivoCustosBloqueados } from './bloqueioDepois.js';
import { poderBloqueado } from './racas';
import { normalizarSuporte } from './suporte';
import { normalizarAplicaEstados } from './estadosGolpe';
import { normalizarTiposDano } from './tiposDano';
import { normalizarEmpurrao, normalizarTecnica } from './empurrao';

export const LIMITE_HABILIDADES = 30;
export const LIMITE_NOME_HABILIDADE = 60;
export const LIMITE_DESCRICAO_HABILIDADE = 2000;
export const LIMITE_EFEITO_MESA = 300;

export const TIPOS_HABILIDADE = [
    { id: 'acao', rotulo: 'Ação' },
    { id: 'bonus', rotulo: 'Ação Bônus' },
    { id: 'reacao', rotulo: 'Reação' },
    { id: 'movimento', rotulo: 'Movimento' },
    { id: 'livre', rotulo: 'Ação Livre' },
    { id: 'passiva', rotulo: 'Passiva' },
];
export const rotuloTipoHabilidade = (id) => (TIPOS_HABILIDADE.find(t => t.id === id) || TIPOS_HABILIDADE[0]).rotulo;

const texto = (v, limite) => String(v ?? '').trim().slice(0, limite).trim();

export const ALVOS_HABILIDADE = [{ id: 'si', rotulo: 'Só em mim' }, { id: 'um', rotulo: 'Um alvo' }, { id: 'varios', rotulo: 'Vários alvos' }];
export const LIMITE_ALVOS_HABILIDADE = 10;
export const LIMITE_DANO_FIXO = 1e12;
export const LIMITE_DADOS_DANO = 999; // dados do dano (os dos testes param em 99)

// '4d10+20' ou '300' limpos; '' se não for um valor de dano.
export function normalizarValorDano(v) {
    const dado = normalizarDados(v, LIMITE_DADOS_DANO);
    if (dado) return dado;
    // "1.000" é mil (ponto de milhar), não um.
    let t = String(v ?? '').trim();
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.split('.').join('');
    t = t.replace(',', '.');
    const n = /^\d+(\.\d+)?$/.test(t) ? Math.floor(Number(t)) : 0;
    return n > 0 ? String(Math.min(LIMITE_DANO_FIXO, n)) : '';
}

export function normalizarDano(bruto) {
    const valor = normalizarValorDano(bruto && bruto.valor);
    if (!valor) return null;
    const elemento = texto(bruto.elemento, 30);
    const tiposDano = normalizarTiposDano(bruto.tiposDano);
    return { valor, ...(elemento ? { elemento } : {}), ...(tiposDano.length ? { tiposDano } : {}), ...(bruto.verdadeiro === true ? { verdadeiro: true } : {}), ...(bruto.proporcional === true && normalizarDados(valor, LIMITE_DADOS_DANO) ? { proporcional: true } : {}) };
}

// { total, texto, ehDado } ou null. O número rolado já é o dano. `ehDado` = a caixa "proporcional à Vida" está marcada (dano.proporcional): cada
// ponto do dado vale uma fração da Vida do alvo (core/danoProporcional.js), para Habilidades de poucos dados.
export function rolarDanoDaHabilidade(dano, rng = Math.random) {
    const valor = normalizarValorDano(dano && dano.valor);
    if (!valor) return null;
    const rolagem = rolarDados(valor, rng, LIMITE_DADOS_DANO);
    return rolagem ? { total: rolagem.total, texto: `${rolagem.dados} = ${rolagem.total}`, ehDado: dano.proporcional === true } : { total: Number(valor), texto: valor, ehDado: false };
}

export const temEfeitosAutomaticos = (h) => !!(h && h.tipo !== 'passiva' && (h.dano || (h.estados && h.estados.length) || h.suporte || h.empurrao || h.anula || h.invoca));
// Precisa perguntar quem são os alvos antes de usar?
// 🚫 Anular pede o alvo; 👥 invocar pede o alvo designado das cópias.
export const precisaDeAlvos = (h) => temEfeitosAutomaticos(h) && h.alvo !== 'si' && !!(h.dano || (h.estados && h.estados.length) || h.empurrao || (h.suporte && !h.suporteEmMim) || h.anula || h.invoca);
export const maximoDeAlvos = (h) => (h && h.alvo === 'varios' ? Math.max(1, Math.min(LIMITE_ALVOS_HABILIDADE, Math.floor(Number(h.maxAlvos)) || LIMITE_ALVOS_HABILIDADE)) : 1);

// "1d4", "2D6+3", "d20" -> "1d4", "2d6+3", "1d20"; '' se não for um dado válido.
export function normalizarDados(v, maximo = 99) {
    const m = String(v ?? '').replace(/\s+/g, '').toLowerCase().match(/^(\d{0,3})d(\d{1,4})(\+\d{1,5})?$/);
    if (!m || Number(m[1]) > maximo) return '';
    const qtd = m[1] === '' ? 1 : Number(m[1]);
    const faces = Number(m[2]);
    if (qtd < 1 || faces < 2) return '';
    return `${qtd}d${faces}${m[3] || ''}`;
}

// Limpa uma Habilidade (sem campos undefined, que o servidor recusa). null se não tiver nome.
export function normalizarHabilidade(bruto) {
    const nome = texto(bruto && bruto.nome, LIMITE_NOME_HABILIDADE);
    if (!nome) return null;
    const h = {
        id: String(bruto.id || `hb_${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`),
        nome,
        descricao: texto(bruto.descricao, LIMITE_DESCRICAO_HABILIDADE),
        tipo: TIPOS_HABILIDADE.some(t => t.id === bruto.tipo) ? bruto.tipo : 'acao',
    };
    const dados = normalizarDados(bruto.dados);
    if (dados) h.dados = dados;
    const custo = lerCustosPorTurno(bruto.custo).custos;
    if (custo.length) h.custo = custo.length === 1 ? custo[0] : custo;
    const usos = normalizarUsos(bruto.usosMax, bruto.usosPor);
    if (usos) { h.usosMax = usos.max; h.usosPor = usos.por; }
    const recarga = normalizarRecargaConfig(bruto.recargaTurnos);
    if (recarga) h.recargaTurnos = recarga;
    const efeitoMesa = texto(bruto.efeitoMesa, LIMITE_EFEITO_MESA);
    if (efeitoMesa) h.efeitoMesa = efeitoMesa;
    if (bruto.semPoderLigado === true) h.semPoderLigado = true;
    if (bruto.secreta === true) h.secreta = true;
    const g = normalizarGenjutsu(bruto.genjutsu);
    if (g) h.genjutsu = g;
    // Efeitos automáticos: Habilidade passiva não tem (nada a "usar").
    if (h.tipo !== 'passiva') {
        const dano = normalizarDano(bruto.dano);
        const estados = normalizarAplicaEstados(bruto.estados).map(({ apenasCritico, ...e }) => e); // não há crítico numa Habilidade
        const suporte = bruto.suporte ? normalizarSuporte({ ...bruto.suporte, modo: 'uso', custoPercentual: 0, acao: 'nenhuma' }) : null;
        if (dano) h.dano = dano;
        if (estados.length) h.estados = estados;
        if (suporte) h.suporte = suporte;
        const empurrao = normalizarEmpurrao(bruto.empurrao);
        if (empurrao) h.empurrao = empurrao;
        const arremesso = empurrao ? normalizarTecnica(bruto.arremesso) : null;
        if (arremesso) h.arremesso = arremesso;
        // 🚫 Anulação (core/anulacao.js) e 👥 invocação de cópias (core/invocacao.js).
        const anula = normalizarAnula(bruto.anula);
        if (anula) h.anula = anula;
        const invoca = normalizarInvoca(bruto.invoca);
        if (invoca) h.invoca = invoca;
        if (dano || estados.length || suporte || empurrao || anula || invoca) {
            h.alvo = ALVOS_HABILIDADE.some(a => a.id === bruto.alvo) ? bruto.alvo : 'um';
            if (h.alvo === 'varios') h.maxAlvos = maximoDeAlvos({ alvo: 'varios', maxAlvos: bruto.maxAlvos || 3 }); // campo apagado = o padrão do formulário
            if (suporte && bruto.suporteEmMim === true) h.suporteEmMim = true;
        }
    }
    return h;
}

export function listarHabilidades(poder) {
    const bruto = poder && poder.habilidades;
    const lista = Array.isArray(bruto) ? bruto : (bruto && typeof bruto === 'object' ? Object.values(bruto) : []);
    return lista.filter(h => h && h.id && String(h.nome || '').trim());
}

// Chave dos contadores desta Habilidade deste Poder (sem caracteres que o servidor recusa).
export const chaveDaHabilidade = (poderId, habId) => `hab_${poderId}_${habId}`.replace(/[.#$[\]/]/g, '-');

const comoUso = (poder, hab) => ({ id: chaveDaHabilidade(poder.id, hab.id), usosMax: hab.usosMax, usosPor: hab.usosPor });

export function recargaDaHabilidade(ficha, poder, hab) {
    return normalizarRecarga(ficha?.combate?.recargasHab?.[chaveDaHabilidade(poder.id, hab.id)]);
}

// Genjutsu nunca é anunciado (o alvo não pode saber); as outras só ficam em segredo se marcadas.
export const habilidadeEhSecreta = (hab) => !!(hab && (hab.secreta === true || normalizarGenjutsu(hab.genjutsu)));

// Cópia das energias para simular a cobrança sem mexer na ficha.
const copiaParaCobrar = (ficha) => {
    const copia = { ...ficha };
    ENERGIAS_CUSTO.forEach((k) => { if (ficha[k]) copia[k] = { ...ficha[k] }; });
    return copia;
};
const cobranca = (ficha, poder, hab) => cobrarCustoDeAtivacao(ficha, { id: poder.id, nome: hab.nome, cobrarAoAtivar: true, custoPorTurno: hab.custo });

// Por que a Habilidade não pode ser usada agora ('' = pode).
export function motivoNaoPodeUsar(ficha, poder, hab, { cenaId = 'default', cenario = null } = {}) {
    if (!ficha || !poder || !hab) return 'Habilidade não encontrada.';
    if (hab.tipo === 'passiva') return 'Habilidade passiva: vale sozinha.';
    if (!hab.semPoderLigado && poder.ativa !== true) return `Ative "${poder.nome}" primeiro.`;
    if (poderBloqueado(cenario, ficha, poder).bloqueado) return `"${poder.nome}" está bloqueada.`;
    const recarga = recargaDaHabilidade(ficha, poder, hab);
    if (recarga > 0) return `Em recarga: falta${recarga === 1 ? '' : 'm'} ${recarga} turno${recarga === 1 ? '' : 's'}.`;
    if (usosRestantes(ficha, comoUso(poder, hab), cenaId) <= 0) return `Sem usos: voltam ao ${hab.usosPor === 'cena' ? 'trocar de cena ou descansar' : 'descansar'}.`;
    const bloqueio = motivoCustosBloqueados(ficha, lerCustosPorTurno(hab.custo).custos);
    if (bloqueio) return bloqueio;
    const c = cobranca(copiaParaCobrar(ficha), poder, hab);
    if (!c.ok) return `Sem ${c.faltou} para o custo.`;
    return '';
}

// Usa a Habilidade NO RASCUNHO da ficha: paga o custo, gasta o uso e começa a recarga.
// { ok, motivo, textoCusto, gastos }. Com ok=false nada muda.
export function usarHabilidade(ficha, poderId, habId, opcoes = {}) {
    const poder = (ficha?.poderes || []).find(p => p && String(p.id) === String(poderId));
    const hab = listarHabilidades(poder).find(h => String(h.id) === String(habId));
    const motivo = motivoNaoPodeUsar(ficha, poder, hab, opcoes);
    if (motivo) return { ok: false, motivo, textoCusto: '', gastos: [] };
    const c = cobranca(ficha, poder, hab);
    gastarUso(ficha, comoUso(poder, hab), opcoes.cenaId || 'default');
    const recarga = sortearRecarga(hab.recargaTurnos);
    if (recarga > 0) {
        if (!ficha.combate) ficha.combate = {};
        if (!ficha.combate.recargasHab) ficha.combate.recargasHab = {};
        ficha.combate.recargasHab[chaveDaHabilidade(poder.id, hab.id)] = recarga;
    }
    return { ok: true, motivo: '', textoCusto: c.texto.replace(/ ao ativar$/, ' ao usar'), gastos: c.gastos };
}

// Selos do cartão: ["Reação", "1/2 usos (por descanso)", "⏳ recarga 2", ...].
export function descreverLimites(ficha, poder, hab, cenaId = 'default') {
    const selos = [rotuloTipoHabilidade(hab.tipo)];
    if (hab.dados) selos.push(`🎲 ${hab.dados}`);
    lerCustosPorTurno(hab.custo).custos.forEach(c => selos.push(`🔋 ${c.valor.toLocaleString('pt-BR')}${c.modo === 'percMax' ? '%' : ''} de ${c.energia}`));
    const usos = normalizarUsos(hab.usosMax, hab.usosPor);
    if (usos) selos.push(`${usosRestantes(ficha, comoUso(poder, hab), cenaId)}/${usos.max} usos (${(PERIODOS_DE_USO.find(p => p.id === usos.por) || {}).rotulo})`);
    const restante = recargaDaHabilidade(ficha, poder, hab);
    if (restante > 0) selos.push(`⏳ recarga ${restante}`);
    else if (normalizarRecargaConfig(hab.recargaTurnos)) selos.push(descreverRecargaConfig(hab.recargaTurnos));
    const g = normalizarGenjutsu(hab.genjutsu);
    if (g) selos.push(`🌀 Genjutsu Rank ${g.rank}`);
    if (temEfeitosAutomaticos(hab)) {
        if (hab.dano) selos.push(`💥 ${hab.dano.valor}`);
        if (hab.estados && hab.estados.length) selos.push('🩸 estado');
        if (hab.suporte) selos.push('✨ cura/escudo/bônus');
        if (hab.suporte && hab.suporte.restaura) selos.push('🔋 energia');
        if (hab.empurrao) selos.push(`👊 ${hab.arremesso?.puxa ? 'puxa' : 'empurra'} ${hab.empurrao}`);
    }
    if (hab.semPoderLigado) selos.push('sem precisar ativar');
    return selos;
}

// Rola o dado da Habilidade: { dados, rolados, total } ou null.
export function rolarDados(dados, rng = Math.random, maximo = 99) {
    const limpo = normalizarDados(dados, maximo);
    if (!limpo) return null;
    const [, qtd, faces, bonus] = limpo.match(/^(\d+)d(\d+)(\+\d+)?$/);
    const rolados = Array.from({ length: Number(qtd) }, () => 1 + Math.floor(rng() * Number(faces)));
    return { dados: limpo, rolados, total: rolados.reduce((s, n) => s + n, 0) + (bonus ? Number(bonus) : 0) };
}
