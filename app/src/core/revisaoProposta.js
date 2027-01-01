// ==========================================
// ✏️ REVISÃO DE PROPOSTAS DA SEXTA-FEIRA — lógica pura.
//
// Co-criação: quando o Mestre (ou o jogador) pede um ajuste ("aumenta o dano pra 6d8"), a Sexta-Feira não cria um
// cartão novo do zero: ela chama a mesma ferramenta propor_* com `substitui` = id da proposta anterior. O cartão
// novo vira a versão seguinte (v2, v3…), mostra o que mudou e o anterior sai de cena.
// ==========================================

export const SUBSTITUI_SCHEMA = {
    type: 'STRING',
    description: 'Ao AJUSTAR uma proposta que ainda está aberta (cartão "nova"), passe aqui o id dela (ex.: "prop_123_0"): o cartão vira a versão seguinte e mostra o que mudou. Mande a proposta COMPLETA de novo, não só o que mudou. Para algo novo, omita.',
};

// Acrescenta `substitui` às ferramentas propor_* (as outras ficam como estão).
export function comSubstitui(declaracao) {
    if (!declaracao || !String(declaracao.name || '').startsWith('propor_')) return declaracao;
    const parametros = declaracao.parameters || { type: 'OBJECT', properties: {} };
    return { ...declaracao, parameters: { ...parametros, properties: { ...(parametros.properties || {}), substitui: SUBSTITUI_SCHEMA } } };
}

const ROTULOS = {
    nome: 'Nome', descricao: 'Descrição', categoria: 'Categoria', vertente: 'Vertente', elemento: 'Elemento',
    dadosQtd: 'Qtd. de dados', dadosFaces: 'Faces do dado', custoPercentual: 'Custo (%)', energia: 'Energia', acao: 'Ação',
    alcance: 'Alcance', area: 'Área', efeitos: 'Efeitos', efeitosPassivos: 'Efeitos passivos', aplicaEstados: 'Estados aplicados',
    suporte: 'Suporte', reflexo: 'Reflexo', tipoMecanica: 'Mecânica', tipo: 'Tipo', raridade: 'Raridade', passos: 'Passos',
    iniciador: 'Iniciador', niveis: 'Níveis', ranks: 'Ranks', pasta: 'Pasta', multiplicadores: 'Multiplicadores',
    custoValor: 'Custo', grupoExclusivo: 'Grupo (só um por vez)', indesviavel: 'Indesviável', imbloqueavel: 'Imbloqueável', uso: 'Como se usa', direto: 'Efeitos do uso direto', nasceDe: 'Nasce de', requisitos: 'Requisitos', expansao: 'Expansão de Domínio', dominioSimples: 'Domínio Simples', tipoInstinto: 'Tipo de Instinto', habilidades: 'Habilidades de dentro', dadosExtraQtd: 'Dados extras (qtd.)', dadosExtraFaces: 'Dados extras (faces)', dadoPorAlvo: 'Dado por alvo extra', dadoPorCusto: 'Dado por energia extra', bloqueioDepois: 'Bloqueio depois do uso', testeAtivar: 'Teste para ligar', auraTurno: 'Aura por turno', alcanceQuad: 'Alcance', areaQuad: 'Área', alvosAfetados: 'Alvos', savingAttr: 'Atributo do teste', energiaCombustao: 'Energia', tipoAcao: 'Ação', custoPorTurno: 'Custo por turno', danoVerdadeiro: 'Dano Verdadeiro', recargaTurnos: 'Recarga (turnos)', usosMax: 'Usos', usosPor: 'Usos por', duracaoZona: 'Duração da zona', aoAcertar: 'Ao acertar', empurrao: 'Empurra (casas)', arremesso: 'Como empurra', bonusTipo: 'Bônus', bonusValor: 'Valor do bônus', armaTipo: 'Tipo de arma', custoPercentualMax: 'Custo máximo (%)', custoValorMax: 'Custo máximo', quando: 'Quando', acoesPermitidas: 'Ações permitidas',
};
const IGNORAR = new Set(['id', 'naoAplicado', 'notasIA']);
const MAX_TEXTO = 60;

const curto = (v) => {
    if (v === undefined || v === null || v === '') return '—';
    if (typeof v === 'boolean') return v ? 'sim' : 'não';
    if (typeof v === 'number' || typeof v === 'string') {
        const s = String(v);
        return s.length > MAX_TEXTO ? `${s.slice(0, MAX_TEXTO - 1)}…` : s;
    }
    return null; // objeto/lista: tratado à parte
};

const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// 🧩 As habilidades de dentro do Poder ganham id novo a cada versão completa do cartão: o id não conta como mudança.
const comparavel = (k, v) => (k === 'habilidades' && Array.isArray(v) ? v.map(h => (h && typeof h === 'object' ? { ...h, id: undefined } : h)) : v);

const AO_ACERTAR = {
    curarAtacante: 'rouba vida', energiaAtacante: 'recupera energia', drenarEnergiaAlvo: 'drena energia', debuffAlvo: 'enfraquece o alvo', reduzirCuraAlvo: 'corta a cura do alvo',
    estenderDebuffAlvo: 'prolonga debuffs', repetirDanoAlvo: 'repete o dano', executarAlvo: 'executa',
};
// Rótulo de um item de lista (efeito, estado, buff…): nome, id ou atributo.
function rotuloItem(item) {
    if (!item || typeof item !== 'object') return curto(item) || '?';
    if (AO_ACERTAR[item.tipo]) {
        const numero = item.fator ?? item.valor;
        return [AO_ACERTAR[item.tipo], item.energia || item.atributo, numero === undefined ? '' : `${numero}${/^perc/.test(item.modo || '') || ['executarAlvo', 'repetirDanoAlvo'].includes(item.tipo) ? '%' : ''}`].filter(Boolean).join(' ');
    }
    // Um requisito pode não ter nome próprio: o item que precisa estar ligado, os tipos de arma ou "desarmado".
    const base = item.nome || item.id || item.atributo || item.ref?.nome || (Array.isArray(item.valores) && item.valores.join('/')) || item.tipo || '?';
    // "acerto +7" já diz o número: sem repetir "(acerto) = 7".
    if (item.atributo && item.nome && new RegExp(`(?:^|[^\\d])${String(item.dado || Math.abs(Number(item.valor)))}$`).test(item.nome)) return String(item.nome);
    if (item.atributo && item.valor !== undefined) return `${base}${item.nome ? ` (${item.atributo})` : ''} = ${item.dado || item.valor}`;
    if (item.stacks) return `${base} ×${item.stacks}${['string', 'number'].includes(typeof item.duracao) ? ` por ${item.duracao} turno(s)` : ''}`;
    return String(base);
}

// Lista legível do que mudou entre duas versões de uma proposta (só o que é diferente).
export function diferencasProposta(antes, depois) {
    const a = antes && typeof antes === 'object' ? antes : {};
    const d = depois && typeof depois === 'object' ? depois : {};
    const chaves = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(k => !IGNORAR.has(k));
    const linhas = [];
    // Dados juntos ("4d8 → 6d8") em vez de duas linhas.
    const temDados = ['dadosQtd', 'dadosFaces'].some(k => !igual(a[k], d[k]));
    if (temDados && (a.dadosQtd || d.dadosQtd)) {
        const dado = (o) => (o.dadosQtd && o.dadosFaces ? `${o.dadosQtd}d${o.dadosFaces}` : '—');
        linhas.push(`Dados: ${dado(a)} → ${dado(d)}`);
    }
    const temExtras = ['dadosExtraQtd', 'dadosExtraFaces'].some(k => !igual(a[k], d[k])) && !!(a.dadosExtraQtd || d.dadosExtraQtd);
    if (temExtras) {
        const dado = (o) => (o.dadosExtraQtd && o.dadosExtraFaces ? `${o.dadosExtraQtd}d${o.dadosExtraFaces}` : '—');
        linhas.push(`Dados: ${dado(a)} → ${dado(d)}`);
    }
    chaves.forEach((k) => {
        if ((k === 'dadosQtd' || k === 'dadosFaces') && temDados) return;
        if ((k === 'dadosExtraQtd' || k === 'dadosExtraFaces') && temExtras) return;
        if (igual(comparavel(k, a[k]), comparavel(k, d[k]))) return;
        const rotulo = ROTULOS[k] || k;
        const va = a[k];
        const vd = d[k];
        if (Array.isArray(va) || Array.isArray(vd)) {
            const la = (Array.isArray(va) ? va : []).map(rotuloItem);
            const ld = (Array.isArray(vd) ? vd : []).map(rotuloItem);
            const saiu = la.filter(x => !ld.includes(x));
            const entrou = ld.filter(x => !la.includes(x));
            if (entrou.length) linhas.push(`${rotulo}: + ${entrou.join(', ')}`);
            if (saiu.length) linhas.push(`${rotulo}: − ${saiu.join(', ')}`);
            if (!entrou.length && !saiu.length) linhas.push(`${rotulo}: ajustados`);
            return;
        }
        const ca = curto(va);
        const cd = curto(vd);
        if (ca !== null && cd !== null) linhas.push(k === 'descricao' ? `${rotulo}: reescrita` : `${rotulo}: ${ca} → ${cd}`);
        else linhas.push(`${rotulo}: ${vd === undefined || vd === null ? 'removido' : 'ajustado'}`);
    });
    return linhas;
}

// 📝 Regras que não viraram mecânica (objeto.notasIA): uma por linha, sem marcadores de lista.
export function regrasSemMecanica(objeto) {
    return String((objeto && objeto.notasIA) || '').split(/\r?\n/)
        .map(l => l.replace(/^\s*(?:[-•*–]\s*|\d+[.)]\s+)/, '').trim())
        .filter((l, i, todas) => l && todas.indexOf(l) === i)
        .slice(0, 20);
}

// Tira uma dessas regras (pelo texto) e devolve o notasIA novo.
export function semARegra(objeto, regra) {
    return regrasSemMecanica(objeto).filter(l => l !== regra).join('\n');
}

// Pedido para a Sexta-Feira encaixar uma regra como mecânica, no mesmo cartão.
export function pedidoParaEncaixar(proposta, regra) {
    return `Tenta transformar esta regra do cartão ${proposta.id} ("${proposta.objeto?.nome || ''}") em mecânica de verdade, ajustando o MESMO cartão (substitui = ${proposta.id}): "${regra}". Se não houver campo no sistema para isso, me diga qual e deixe como texto.`;
}

// Procura a proposta a ser substituída no histórico: precisa existir, ser do mesmo tipo e ainda estar aberta.
export function acharPropostaAberta(historico, id, tipo) {
    if (!id) return null;
    for (let i = (historico || []).length - 1; i >= 0; i--) {
        const p = (historico[i]?.propostas || []).find(x => x && x.id === id);
        if (p) return p.estado === 'nova' && p.tipo === tipo ? p : null;
    }
    return null;
}

// ✏️ O cartão (rascunho) desta conversa que a Sexta-Feira quer editar por nome ou id: ele ainda não está na ficha, então
// `editar` e ver_item_da_ficha procuram aqui antes. `cartoes` vai do mais antigo ao mais novo; só conta o mesmo tipo e o
// mesmo alvo. Devolve { cartao } (aberto: vira a versão seguinte), { enviado } (já foi para o Mestre aprovar) ou null.
const normalizarNome = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function acharCartaoParaEditar(cartoes, { tipo, alvo, referencia } = {}) {
    const ref = String(referencia ?? '').trim();
    if (!ref || !tipo) return null;
    const todos = (Array.isArray(cartoes) ? cartoes : []).filter(p => p && p.id);
    // Uma versão já ajustada nesta resposta continua 'nova' no histórico até a resposta terminar: fica de fora.
    // (Dois ajustes na mesma resposta trocam a v2 pela v3: a v1 só aparece como `raiz` da v3.)
    const superados = new Set();
    todos.forEach((p) => { if (p.substitui) superados.add(p.substitui); if (p.raiz && p.raiz !== p.id) superados.add(p.raiz); });
    const vivos = todos.filter(p => !superados.has(p.id) && p.tipo === tipo
        && (p.alvo || '') === (alvo || '') && ['nova', 'enviada'].includes(p.estado || 'nova'));
    const doMaisNovo = [...vivos].reverse();
    let achado = doMaisNovo.find(p => p.id === ref || p.raiz === ref || p.substitui === ref);
    if (!achado) {
        const alvoNome = normalizarNome(ref);
        // Mesmo nome em dois cartões: vale o mais novo (é dele que a conversa está falando).
        achado = doMaisNovo.find(p => normalizarNome(p.objeto?.nome) === alvoNome);
        if (!achado && alvoNome) {
            const parciais = doMaisNovo.filter(p => normalizarNome(p.objeto?.nome).includes(alvoNome));
            if (parciais.length === 1) achado = parciais[0];
        }
    }
    if (!achado) return null;
    return (achado.estado || 'nova') === 'nova' ? { cartao: achado } : { enviado: achado };
}

// Uma linha por cartão de uma resposta, para o histórico mandado ao Gemini (assim ela sabe os ids para ajustar).
export function linhaDosCartoes(propostas) {
    const lista = (Array.isArray(propostas) ? propostas : []).filter(p => p && p.id);
    if (!lista.length) return '';
    return `[Cartões desta resposta: ${lista.map(p => `${p.id} = ${p.tipo} "${p.objeto?.nome || 'Tier List'}" v${p.versao || 1} (${p.estado || 'nova'})`).join('; ')}]`;
}
