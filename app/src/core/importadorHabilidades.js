// ==========================================
// 📋 IMPORTAR HABILIDADES DO TEXTO — lógica pura. Transforma o texto de um Poder nas Habilidades dele (core/habilidadesPoder.js):
// o prompt para a IA e a limpeza do que ela devolve. Nada é gravado sem o jogador conferir a prévia.
// Usado pelo botão "Importar do texto" de um Poder e pelas sub-habilidades do importador geral (core/importadorIA.js).
// ==========================================
import { normalizarHabilidade, normalizarDados, normalizarValorDano, descreverLimites, listarHabilidades, LIMITE_HABILIDADES, LIMITE_DESCRICAO_HABILIDADE, LIMITE_EFEITO_MESA } from './habilidadesPoder';
import { ESTADOS } from './condicoes';
import { IDS_DE_TESTE, ehTesteValido } from './listaDeTestes';
import { TIPOS_DANO } from './tiposDano';
import { SENTIDOS } from './ilusoes';
import { ATRIBUTOS_AGRUPADOS } from './efeitos-constants';
import { normalizarSuporte, LIMITES_SUPORTE } from './suporte';
import { normalizarDuracaoSpec } from './duracaoEstados';
import { LIMITES_ESTADOS } from './estadosGolpe';

const minusculo = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const comoLista = (v) => (Array.isArray(v) ? v : (v ? [v] : []));
const textoLista = (v) => [...new Set(comoLista(v).map(s => String(s ?? '').trim()).filter(Boolean))];

const TIPOS = { acao: 'acao', 'acao bonus': 'bonus', bonus: 'bonus', reacao: 'reacao', movimento: 'movimento', livre: 'livre', 'acao livre': 'livre', passiva: 'passiva', passivo: 'passiva' };

// Bônus temporário não leva "escopo": os atributos que precisam dele (imunidades, vantagem, piso do d20) ficam com o Mestre.
const PRECISAM_DE_ESCOPO = ['imune_estado', 'resiste_estado', 'vantagem', 'vantagem_garantida', 'desvantagem', 'piso_d20'];
const ATRIBUTOS_DE_BUFF = ATRIBUTOS_AGRUPADOS.flatMap(g => g.options).filter(a => !PRECISAM_DE_ESCOPO.includes(a));

// Os campos de uma Habilidade, para entrar nos prompts.
export const CAMPOS_HABILIDADE_PROMPT = `"nome", "descricao" (copie o texto original desta habilidade, sem resumir), "tipoAcao" ("acao", "bonus", "reacao", "movimento", "livre" ou "passiva"), "usosMax" e "usosPor" ("cena" ou "descanso"; "por dia" = "descanso"), "recargaTurnos" (turnos de espera), "custo" (energia paga AO USAR: {"modo":"fixo" ou "percMax","valor":N,"energia":"mana" | "aura" | "chakra" | "corpo"}), "dados" (um dado que o texto manda rolar e que NÃO é dano, ex.: "1d4"), "dano" ({"valor":"4d10+20" ou "300","elemento":"","tiposDano":[ids],"verdadeiro":false}; tipos: ${TIPOS_DANO.map(t => t.id).join(', ')}), "estados" ([{"id":"...","stacks":1,"duracao":turnos,"teste":{"atributo":"<teste do alvo>","cd":N}}]; se for um teste contra o outro, no lugar de cd use "contra":"<teste de quem usa>"; ids: ${ESTADOS.map(e => e.id).join(', ')}; testes: ${IDS_DE_TESTE.join(', ')}), "cura" ({"dadosQtd":0,"dadosFaces":8,"fixo":0,"percVida":0}), "escudo" ({"valor":0,"percVida":0,"tipo":"escudo" ou "vidaTemporaria"}), "buffs" ([{"atributo":"...","propriedade":"base","valor":N}], negativo = penalidade; em "dano_dados" o valor é "NdM"; atributos: ${ATRIBUTOS_DE_BUFF.join(', ')}; imunidades e vantagem vão em "efeitoMesa"), "duracaoBuffs" (turnos), "alvo" ("si", "um" ou "varios"), "genjutsu" (SÓ se for ilusão: {"rank":1 a 10,"sentidos":[${SENTIDOS.map(s => `"${s.id}"`).join(', ')}], "concentracao": true só se o texto disser que é sutil e só se percebe com concentração}), "efeitoMesa" (em até 300 letras, o que o Mestre precisa resolver e não cabe nos campos), "semPoderLigado" (true só se o texto disser que funciona sem ativar o Poder)`;

export function montarPromptHabilidades(nomePoder, texto) {
    return `Atue como extrator de dados de um sistema de RPG.
O texto abaixo descreve o poder "${String(nomePoder || 'Poder').replace(/"/g, "'")}". Separe CADA habilidade, técnica ou capacidade com nome próprio que ele concede, UMA por item (não junte, não resuma, não pule).
Bônus numéricos que valem enquanto o poder está ligado e não têm nome próprio NÃO são habilidades: ignore-os.
Nunca invente números: campo que o texto não informa fica de fora.

CAMPOS DE CADA ITEM: ${CAMPOS_HABILIDADE_PROMPT}, "naoAplicado" (lista de frases curtas com o que não coube).

RETORNE SOMENTE UM JSON PURO: { "habilidades": [ { "nome": "X", "descricao": "Y", "tipoAcao": "acao" } ] }

TEXTO:
${String(texto || '').trim()}`;
}

// "1.000" é mil e "0,5" é meio (pt-BR); o que não for número volta como veio.
const numeroPt = (v) => {
    if (typeof v !== 'string') return v;
    let t = v.trim();
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.split('.').join('');
    t = t.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : v;
};
const comNumeros = (obj) => (obj && typeof obj === 'object' && !Array.isArray(obj) ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, numeroPt(v)])) : obj);
const positivo = (v) => parseFloat(numeroPt(v)) > 0;
// Veio alguma coisa de verdade? Zeros, vazios e os campos que só dão forma (faces do dado, tipo, modo, energia) não contam.
const ESTRUTURAIS = ['dadosFaces', 'tipo', 'modo', 'energia', 'propriedade'];
export const temConteudo = (v) => {
    if (v === null || v === undefined || v === false) return false;
    if (Array.isArray(v)) return v.some(temConteudo);
    if (typeof v === 'object') return Object.entries(v).some(([k, x]) => !ESTRUTURAIS.includes(k) && temConteudo(x));
    return !['', '0'].includes(String(v).trim());
};
const curto = (v) => (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 160);
const ATRIBUTO_TESTE_POR_NOME = Object.fromEntries(IDS_DE_TESTE.map(a => [a.toLowerCase(), a]));
const MODO_CUSTO = { fixo: 'fixo', percmax: 'percMax', percentual: 'percMax', '%': 'percMax' };

const arrumarCusto = (c) => {
    if (Array.isArray(c)) return c.map(arrumarCusto);
    return c && typeof c === 'object' ? { valor: numeroPt(c.valor), modo: MODO_CUSTO[minusculo(c.modo)] || c.modo, energia: minusculo(c.energia) } : c;
};
function arrumarEstado(e) {
    const bruto = typeof e === 'string' ? { id: e } : e;
    if (!bruto || typeof bruto !== 'object') return null;
    const estado = { ...bruto, id: minusculo(bruto.id), stacks: bruto.stacks || 1 };
    if (bruto.teste && typeof bruto.teste === 'object') estado.teste = { ...bruto.teste, atributo: ATRIBUTO_TESTE_POR_NOME[minusculo(bruto.teste.atributo)] || bruto.teste.atributo, ...(bruto.teste.contra ? { contra: ATRIBUTO_TESTE_POR_NOME[minusculo(bruto.teste.contra)] || bruto.teste.contra } : {}) };
    return estado;
}

// Um item da IA -> { habilidade (já limpa) ou null, avisos, perdas }. O que não couber vai para a descrição: nada some calado.
export function prepararHabilidadeImportada(bruto) {
    const p = bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? bruto : null;
    if (!p || !String(p.nome ?? '').trim()) return { habilidade: null, avisos: [], perdas: [] };
    const avisos = [];
    const perdas = [];

    const tipoBruto = minusculo(p.tipoAcao ?? p.tipo);
    const tipo = TIPOS[tipoBruto] || 'acao';
    if (tipoBruto && !TIPOS[tipoBruto]) avisos.push(`Tipo de ação "${tipoBruto}" não existe: ficou Ação.`);

    let dano = typeof p.dano === 'object' && p.dano ? { ...p.dano, valor: p.dano.valor ?? p.dano.dados } : (p.dano ? { valor: p.dano } : null);
    // Formato do item principal ("danoQtd"/"danoFaces") também vale.
    if (!dano && positivo(p.danoQtd) && positivo(p.danoFaces)) dano = { valor: `${p.danoQtd}d${p.danoFaces}` };
    if (dano && !normalizarValorDano(dano.valor)) { if (temConteudo(dano.valor)) perdas.push(`Dano: ${curto(dano.valor)}`); dano = null; }
    if (dano) {
        const pedidos = comoLista(dano.tiposDano).map(minusculo);
        pedidos.filter(t => !TIPOS_DANO.some(x => x.id === t)).forEach(t => perdas.push(`Tipo de Dano: ${t}`));
        dano.tiposDano = pedidos;
    }
    if (temConteudo(p.dados) && !normalizarDados(p.dados)) perdas.push(`Dado: ${curto(p.dados)}`);
    if (temConteudo(p.custoPercentual)) perdas.push(`Custo em % das energias: ${curto(p.custoPercentual)}`);

    const estados = [];
    comoLista(p.estados ?? p.aplicaEstados).forEach((original) => {
        const e = arrumarEstado(original);
        if (!e || !ESTADOS.some(s => s.id === e.id)) { perdas.push(`Estado que o sistema não tem: ${curto((e && e.id) || original)}`); return; }
        if (e.teste && !(ehTesteValido(e.teste.atributo) && (ehTesteValido(e.teste.contra) || positivo(e.teste.cd)))) perdas.push(`Teste de resistência não reconhecido no estado ${e.id}: ${curto(e.teste)}`);
        if (temConteudo(e.duracao) && normalizarDuracaoSpec(e.duracao) === null) perdas.push(`Duração do estado ${e.id} não reconhecida (ficou sem prazo): ${curto(e.duracao)}`);
        if (estados.length >= LIMITES_ESTADOS.porFonte) { perdas.push(`Estado além do limite: ${e.id}`); return; }
        estados.push(e);
    });

    const base = p.suporte && typeof p.suporte === 'object' ? p.suporte : {};
    const curaBruta = p.cura ?? base.cura;
    const escudoBruto = p.escudo ?? base.escudo;
    const cura = comNumeros(curaBruta);
    const escudo = comNumeros(escudoBruto);
    const buffs = [];
    comoLista(p.buffs ?? base.buffs).forEach((original) => {
        const b = original && typeof original === 'object' ? { propriedade: 'base', ...original, valor: numeroPt(original.valor) } : null;
        if (b && b.valor === 0) return; // bônus zerado do molde: não diz nada
        if (!b || !ATRIBUTOS_DE_BUFF.includes(b.atributo) || !normalizarSuporte({ buffs: [b] })) { perdas.push(`Bônus: ${curto(original)}`); return; }
        if (buffs.length >= LIMITES_SUPORTE.buffs) { perdas.push(`Bônus além do limite: ${curto(original)}`); return; }
        buffs.push(b);
    });

    let genjutsu = null;
    // Molde zerado ({ rank: 0, sentidos: [] }) não é ilusão.
    if (p.genjutsu && (p.genjutsu === true || temConteudo(p.genjutsu))) {
        const g = typeof p.genjutsu === 'object' ? p.genjutsu : {};
        if (!Number(g.rank)) avisos.push('Genjutsu sem Rank no texto: ficou Rank 1.');
        genjutsu = { rank: Number(g.rank) || 1, sentidos: comoLista(g.sentidos).map(minusculo), ...(g.concentracao === true ? { concentracao: true } : {}) };
    }

    const temSuporte = temConteudo(cura) || temConteudo(escudo) || buffs.length > 0;
    const duracao = Math.floor(Number(p.duracaoBuffs)) || 0;
    const custo = arrumarCusto(p.custo);
    // "1 vez por turno" é recarga de 1 turno; outras contagens por turno ficam anotadas.
    let { usosMax, recargaTurnos } = p;
    if (minusculo(p.usosPor) === 'turno' && temConteudo(usosMax)) {
        if (Number(usosMax) === 1) recargaTurnos = recargaTurnos || 1; else perdas.push(`Usos por turno: ${curto(usosMax)}`);
        usosMax = undefined;
    }
    const dadosDaHabilidade = {
        nome: p.nome,
        tipo,
        dados: p.dados,
        custo,
        usosMax,
        usosPor: minusculo(p.usosPor) === 'cena' ? 'cena' : 'descanso',
        recargaTurnos,
        efeitoMesa: p.efeitoMesa,
        semPoderLigado: p.semPoderLigado === true,
        genjutsu,
        dano,
        estados,
        suporte: temSuporte ? { cura, escudo, buffs, ...(duracao > 0 ? { duracaoModo: 'turnos', duracao } : { duracaoModo: 'combate' }) } : null,
        alvo: p.alvo,
        maxAlvos: p.maxAlvos,
    };
    const limpa = normalizarHabilidade(dadosDaHabilidade);
    const custosPedidos = comoLista(p.custo).filter(temConteudo).length;
    if (custosPedidos > comoLista(limpa.custo).length) perdas.push(`Custo: ${curto(p.custo)}`);
    if (temConteudo(usosMax) && !limpa.usosMax) perdas.push(`Usos: ${curto(usosMax)}`);
    if (temConteudo(recargaTurnos) && !limpa.recargaTurnos) perdas.push(`Recarga: ${curto(recargaTurnos)}`);
    if (tipo !== 'passiva') {
        if (temConteudo(curaBruta) && !limpa.suporte?.cura) perdas.push(`Cura: ${curto(curaBruta)}`);
        if (temConteudo(escudoBruto) && !limpa.suporte?.escudo) perdas.push(`Escudo: ${curto(escudoBruto)}`);
    }
    if (String(p.efeitoMesa ?? '').trim().length > LIMITE_EFEITO_MESA) perdas.push(`Efeito completo para o Mestre: ${String(p.efeitoMesa).trim()}`);
    if (tipo === 'passiva') {
        if (dano) perdas.push(`Passiva não aplica dano sozinha: ${curto(dano.valor)}`);
        estados.forEach(e => perdas.push(`Passiva não aplica estado sozinha: ${e.id}`));
        if (temSuporte) perdas.push(`Passiva não aplica cura, escudo nem bônus sozinha: ${curto({ cura: curaBruta, escudo: escudoBruto, buffs })}`);
    }
    if (perdas.length) avisos.push('Parte do texto não virou efeito automático: veja o fim da descrição.');

    const naoAplicado = textoLista([...textoLista(p.naoAplicado), ...perdas]);
    const notas = naoAplicado.length ? `Não aplicado automaticamente:\n${naoAplicado.map(n => `- ${n}`).join('\n')}`.slice(0, LIMITE_DESCRICAO_HABILIDADE) : '';
    const descricao = String(p.descricao ?? '').trim().slice(0, Math.max(0, LIMITE_DESCRICAO_HABILIDADE - notas.length - 2));
    return { habilidade: normalizarHabilidade({ ...dadosDaHabilidade, id: limpa.id, descricao: [descricao, notas].filter(Boolean).join('\n\n') }), avisos, perdas };
}

// A habilidade limpa tem algo para usar (limite, custo, dado, efeito ou ilusão)?
export const temDadoDeUso = (h) => !!h && ['usosMax', 'recargaTurnos', 'custo', 'dados', 'dano', 'estados', 'suporte', 'genjutsu', 'efeitoMesa'].some(k => !!h[k]);

// Itens da IA -> prévia [{ chave, habilidade, avisos, repetida, marcado }] (repetida = o Poder já tem uma com esse nome).
// `existentes`: as Habilidades que já nascem deste Poder (itens da lista); sem ela, as de dentro do Poder (formato antigo).
export function prepararPreviaHabilidades(itens, poder, existentes = listarHabilidades(poder)) {
    const vistos = new Set((existentes || []).map(h => minusculo(h.nome)));
    return comoLista(itens).reduce((lista, bruto) => {
        const { habilidade, avisos } = prepararHabilidadeImportada(bruto);
        if (!habilidade) return lista;
        const nome = minusculo(habilidade.nome);
        const repetida = vistos.has(nome);
        vistos.add(nome);
        lista.push({ chave: lista.length, habilidade: { ...habilidade, id: `${habilidade.id}_${lista.length}` }, avisos, repetida, marcado: !repetida });
        return lista;
    }, []);
}

// Quantas ainda cabem no Poder.
export const vagasDeHabilidade = (poder, existentes = listarHabilidades(poder)) => Math.max(0, LIMITE_HABILIDADES - (existentes || []).length);

// Selos para a prévia (sem ficha: os usos aparecem cheios).
export const selosDaPrevia = (habilidade) => descreverLimites({}, { id: 'previa' }, habilidade);
