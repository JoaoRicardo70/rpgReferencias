// ==========================================
// 🛠️ CRIAR SEM A IA — lógica pura. A pessoa diz o que quer ("crie uma técnica de fogo que queima, forte"), a Sexta-Feira
// lê as mecânicas do texto (core/mecanicasTexto.js), pergunta só o que faltou e monta o mesmo pedido da IA (propor_magia ou
// propor_habilidade, core/sextaFeiraCriacao.js): dados dentro do teto do elemento, custo padrão, estados e bônus da lista do app. Sai
// um cartão para conferir; nada é gravado aqui. Também lê a resposta colada de outra IA e ajusta um cartão aberto ("mais forte").
// Item do Arsenal (core/criacaoItem.js), Combo e Follow Up (core/criacaoCombo.js) seguem o mesmo caminho, cada um com as suas etapas.
//
// O andamento vai na mensagem dela (msg.criacao = { tipo: 'magia' | 'poder' | 'item' | 'combo' | 'followup', etapa, dados, feitas }), como no NPC (core/npcGuiado.js):
// só textos. `dados`: nome, alvo, pedido (a frase do começo) e a resposta de cada etapa.
// ==========================================
import { lerMecanicas, juntarMecanicas, elementoDaResposta, normal, textoDoBonus, textoDoBonusInteiro, textoAoAcertar, textoDoEmpurrao, mesmoBonus, FORCAS } from './mecanicasTexto.js';
import { criacaoDeItem, PALAVRAS_DE_ITEM, NAO_E_ITEM, tipoDoTexto, pecaDoTexto, raridadeDoTexto, efeitoDoItem, juntarEfeitos } from './criacaoItem.js';
import { dadoAoTrocarRaridade } from './danoRaridade.js';
import { criacaoDeCombo, criacaoDeFollowUp, ajustarCombo, lerGolpes } from './criacaoCombo.js';
import { getNivelLimiteDados, textoLimitesDados } from './limiteDados.js';
import { custoPadraoDaTecnica, faixaCustoDoElemento } from './custoPadrao.js';
import { DECLARACOES_CRIACAO, ELEMENTOS_CONHECIDOS } from './sextaFeiraCriacao.js';
import { IDS_CATEGORIA_PODER, CATEGORIAS_PODER } from './categoriasPoder.js';
import { ESTADOS, nomeDoEstado } from './condicoes.js';
import { extrairJson } from './importadorIA.js';
import { simplificar, acharPessoa } from './sextaLocal.js';
import { LIMITE_AO_ACERTAR } from './aoAcertar.js';

export const FORMATOS = { magia: 'tecnica-sexta', poder: 'poder-sexta', item: 'item-sexta', combo: 'combo-sexta', followup: 'followup-sexta' };
export const FERRAMENTA = { magia: 'propor_magia', poder: 'propor_habilidade', item: 'propor_item', combo: 'propor_combo', followup: 'propor_follow_up' };
const MODULOS = { item: criacaoDeItem, combo: criacaoDeCombo, followup: criacaoDeFollowUp }; // as que têm etapas próprias
const COM_GOLPES = ['combo', 'followup'];
export const MAX_COLADOS = 10;
const LIMITE_COLADO = 80000;
const MAX_NOME = 80;
const PULAR = 'pular';
const OPCAO_INSTRUCAO = '📋 Instrução para outra IA';
const OPCAO_CRIAR_JA = '✅ Criar já';
const OPCAO_TECNICA = '✨ É uma técnica'; // "uma lâmina de vento", "um manto de sombras": pode ser a peça ou o golpe
const cortar = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

// ---------- começar ----------
const TIPOS_PEDIDO = [
    ['magia', /^(?:t[eé]cnicas?(?: elementa(?:l|is))?|magias?|jutsus?|ninjutsus?|feiti[cç]os?|golpes?|ataques?|respira[cç](?:[aã]o|[oõ]es)|kata)(?![\p{L}])/iu],
    ['followup', /^follow[ -]?ups?(?![\p{L}])/iu], ['combo', /^(?:combos?|sequ[eê]ncias? de golpes)(?![\p{L}])/iu],
    ['poder', /^(?:poder(?:es)? ocular(?:es)?|habilidades?|poder(?:es)?|passivas?|formas?|transforma[cç](?:[aã]o|[oõ]es)|olhos?|dojutsu)(?![\p{L}])/iu],
];
const CATEGORIA_DO_PEDIDO = [['ocular', /\b(?:ocular(?:es)?|olhos?|dojutsu)\b/], ['forma', /\b(?:forma|transformacao)\b/], ['habilidade', /\b(?:habilidade|passiva)\b/], ['poder', /\bpoder\b/]];
const RE_ITEM = new RegExp(`^(?:${PALAVRAS_DE_ITEM})(?![a-z])`);
const VERBO = /^(?:me )?(?:(?:eu )?(?:quero|queria|preciso|vamos|pode|consegue)(?: que voc[eê])? )?(?:cri(?:e|a|ar)|mont(?:e|a|ar)|faz(?:er)?|faça|ger(?:e|a|ar)|invent(?:e|a|ar)|bol(?:e|a|ar)) (?:pra mim |para mim )?(?:(uma|um|a|o|minha|meu|outra|outro) )?(?:nov[ao] )?/iu;
// Onde o nome acaba: "Punho de Brasa que queima", "Muralha, alcance 5", "Lótus com 3d10".
const FIM_DO_NOME = /\s*(?:[,;:(\n]|\.(?:\s|$)|\s(?:que|com|alcance|custo|custando|para|pra|por|em [aá]rea|usando|forte|fraca|leve|m[aá]xima|cura|causa|deixa|\d+d\d+)(?=\s|$))/iu;
const CONECTIVOS = '(?:d[aeo]s?|e|em|no|na|das|dos|of|the|no)';
const NOME_PROPRIO = new RegExp(`^\\p{Lu}[\\p{L}\\d'’-]*(?:[ -]+(?:${CONECTIVOS} )*\\p{Lu}[\\p{L}\\d'’-]*)*`, 'u');

// Nome escrito no pedido e o resto do texto: 'chamada X', "X" entre aspas ou maiúsculas logo no começo ("crie a técnica Punho de Brasa").
function separarNome(resto) {
    const aspas = /["“]([^"”]{2,80})["”]/.exec(resto);
    if (aspas) return { nome: cortar(aspas[1], MAX_NOME), resto: resto.replace(aspas[0], ' ').replace(/\b(?:chamad[oa]|de nome|com o nome(?: de)?)\s*(?=[,;.]|\s|$)/iu, ' ') };
    const marca = /(?:^|\s)(?:chamad[oa]|de nome|com o nome(?: de)?|que se chama|nome:?)\s+/iu.exec(resto);
    if (marca) {
        const depois = resto.slice(marca.index + marca[0].length);
        const fim = FIM_DO_NOME.exec(depois);
        return { nome: cortar(fim ? depois.slice(0, fim.index) : depois, MAX_NOME), resto: `${resto.slice(0, marca.index)} ${fim ? depois.slice(fim.index) : ''}` };
    }
    const proprio = NOME_PROPRIO.exec(resto);
    return proprio && !elementoDaResposta(proprio[0]) ? { nome: cortar(proprio[0], MAX_NOME), resto: resto.slice(proprio[0].length) } : { nome: '', resto };
}

// "crie uma técnica de fogo chamada Punho de Brasa que queima" → { tipo, etapa, dados }; null se não é isto.
// `ficha`: "faz um ataque com a Bola Ardente" é usar o que já existe, não criar.
export function comecarCriacao(texto, { semIA = false, nomes = [], ficha = null } = {}) {
    const original = String(texto || '').trim();
    if (!original || original.length > 600 || /[{]/.test(original)) return null;
    const querSemIA = /\bsem (?:a )?ia\b/i.test(original);
    if (!semIA && !querSemIA) return null;
    const limpo = original.replace(/\bsem (?:a )?ia\b/gi, ' ').replace(/^(?:sexta(?:[- ]feira)?|bb(?:[- ]chan)?)[,:!]?\s+/i, '').replace(/\s*,?\s*(?:por favor|pfv)\s*[.!?]*$/i, '').replace(/\s+/g, ' ').trim();
    const v = VERBO.exec(limpo);
    if (!v) return null;
    if (/\bfaz(?:er)?\b|\bfaça\b/iu.test(v[0]) && (!/^(?:uma?|outr[oa])$/i.test(v[1] || '') || itemCitado(limpo, ficha))) return null;
    let resto = limpo.slice(v[0].length);
    let tipo = TIPOS_PEDIDO.find(([, re]) => re.test(resto));
    let palavra = tipo ? tipo[1].exec(resto)[0] : '';
    const inteiro = resto;
    if (!tipo) {
        // 🗡️ "uma espada", "um anel", "um item". Tirar o acento não muda o tamanho do texto (NFC), então o corte vale no original.
        const achado = RE_ITEM.exec(normal(resto));
        if (!achado || NAO_E_ITEM.test(normal(resto))) return null;
        // "um escudo de gelo que absorve 20%" é técnica de proteção; "um escudo" sozinho é a peça do Arsenal.
        const protecao = /^escudos?$/.test(achado[0]) && (elementoDaResposta(resto.slice(achado[0].length).replace(/^\s*(?:de|do|da)\s+/iu, '').split(/[\s,]/)[0] || '') || /\babsorve|\d ?%/.test(normal(resto)));
        tipo = protecao ? TIPOS_PEDIDO[0] : ['item'];
        palavra = protecao ? '' : resto.slice(0, achado[0].length);
    }
    resto = resto.slice(palavra.length).trim();
    const dados = {};
    // "... para o Bruno": quem recebe (o Mestre; jogador só cria para si, e a ferramenta recusa o resto).
    const para = /\s*\b(?:para|pra|pro)\s+(?:o |a )?(\p{Lu}[\p{L}\d' -]{1,60}?)\s*(?=[,.;:]|$|\s(?:com|que|chamad[oa])\s)/u.exec(resto);
    const pessoa = para && acharPessoa(nomes, para[1]);
    if (pessoa) { dados.alvo = pessoa; resto = resto.replace(para[0], ' ').trim(); }
    if (COM_GOLPES.includes(tipo[0])) return comecarGolpes(tipo[0], resto, dados, ficha);
    // "a Espada do Rei Demônio": a palavra do item faz parte do nome.
    const nomeInteiro = tipo[0] === 'item' && /^\p{Lu}/u.test(palavra) ? NOME_PROPRIO.exec(inteiro) : null;
    const achado = nomeInteiro && nomeInteiro[0].length > palavra.length && !pessoa ? { nome: cortar(nomeInteiro[0], MAX_NOME), resto: inteiro.slice(nomeInteiro[0].length) } : separarNome(resto);
    if (achado.nome && !(tipo[0] === 'item' && raridadeDoTexto(achado.nome) && !/\s/.test(achado.nome))) dados.nome = achado.nome;
    // O nome também conta como pista ("Punho de Fogo" é de Fogo; "Muralha de Gelo" é escudo), mas o que foi dito depois manda.
    const pedido = achado.resto.replace(/\s+/g, ' ').replace(/ +([,;.])/g, '$1').replace(/^[,;. ]+/, '').trim();
    if (pedido) dados.pedido = pedido.slice(0, 500);
    if (tipo[0] === 'poder') {
        const categoria = (CATEGORIA_DO_PEDIDO.find(([, re]) => re.test(normal(palavra))) || ['habilidade'])[0];
        dados.categoria = categoria;
        if (/passiva/i.test(palavra) || /^passiva/i.test(resto)) dados.funcao = 'reforco';
    }
    const criacao = { tipo: tipo[0], dados: tipo[0] === 'item' ? criacaoDeItem.completar({ ...dados, ...tipoDoTexto(palavra), ...pecaDoTexto(palavra) }) : dados, feitas: '' };
    return { ...criacao, etapa: etapaSeguinte(criacao) };
}
// "chamado Tempestade: Soco, Chute → Final": aqui a maiúscula do começo é um golpe, não o nome.
function comecarGolpes(tipo, texto, dados, ficha) {
    let resto = texto.replace(/^[:,.\s]+/, '');
    const titulo = /^(?:chamad[oa]|de nome|com o nome(?: de)?|nome:?)?\s*["“]?([^:"”,;→>]{2,60}?)["”]?\s*:\s*(?=\S)/iu.exec(resto);
    if (titulo) { dados.nome = cortar(titulo[1], MAX_NOME); resto = resto.slice(titulo[0].length); } else {
        const marca = /^(?:chamad[oa]|de nome|com o nome(?: de)?)\s+["“]?(.+?)["”]?(?=\s+(?:com|que|gastando|usando)\s|\s*[,;→>]|$)/iu.exec(resto) || /^["“]([^"”]{2,60})["”]/.exec(resto);
        if (marca) { dados.nome = cortar(marca[1], MAX_NOME); resto = resto.slice(marca[0].length).replace(/^[\s,;]+/, ''); } else if (tipo === 'followup') {
            const proprio = NOME_PROPRIO.exec(resto);
            if (proprio) { dados.nome = cortar(proprio[0], MAX_NOME); resto = resto.slice(proprio[0].length).replace(/^[\s,;]+/, ''); }
        }
    }
    // "forte de fogo com Punho Rubro e Chute": o que vem antes não é golpe (se o que vem depois tem cara de nome).
    resto = resto.replace(/^(?:(?:\p{Ll}[\p{L}]*\s+){1,4}(?:com|usando|que usa)\s+(?=(?:os? |as? )?\p{Lu})|(?:com|usando|que usa)\s+(?:os golpes\s+)?|de\s+)/u, '').trim();
    if (tipo === 'combo' && resto && lerGolpes(resto, ficha).golpes.length >= 2) dados.golpes = resto;
    else if (resto) dados.pedido = resto.slice(0, 500);
    const criacao = { tipo, dados: MODULOS[tipo].completar(dados), feitas: '' };
    return { ...criacao, etapa: etapaSeguinte(criacao) };
}

// ---------- o que já se sabe ----------
const FUNCAO_DA_RESPOSTA = [['cura', /cura/], ['escudo', /escudo|barreira|protecao|defesa/], ['teste', /resist|teste/], ['reforco', /reforc|bonus|ligad|buff/], ['ataque', /ataque|golpe|dano/]];
// "15%" e "500" só fazem sentido sabendo o que é: cura em %, escudo em % ou em pontos.
function lerForca(resposta, funcao) {
    const t = normal(resposta).replace(/[.!]+$/, '');
    const n = /^\d{1,7}$/.test(t) ? Number(t) : null;
    const frase = funcao === 'cura' ? `cura ${n !== null ? `${n}%` : t}` : funcao === 'escudo' ? `escudo ${n !== null ? (n > 100 ? `de ${n}` : `${n}%`) : /^\d+ ?(?:pontos?|de vida)/.test(t) ? `de ${t}` : t}` : t;
    const m = lerMecanicas(frase);
    const r = { ...(m.forca ? { forca: m.forca } : {}), ...(m.dados ? { dados: m.dados } : {}), ...(['cura', 'escudo'].includes(funcao) && m.percentual !== undefined ? { percentual: m.percentual } : {}), ...(funcao === 'escudo' && m.valor !== undefined ? { valor: m.valor } : {}) };
    return Object.keys(r).length ? r : null;
}
function respostaDeForca(dados, doPedido) {
    if (!dados.forca || dados.forca === PULAR) return null;
    return lerForca(dados.forca, dados.funcao || doPedido || (lerMecanicas(dados.nome || '').funcao));
}
const semCondicaoNoSuporte = (b) => !!b.quando && b.atributo !== 'dano_dados';
// O tipo de cada resposta na hora de ler: o texto do pedido, e depois cada etapa por cima.
export function mecanicasDaCriacao({ tipo, dados = {} }) {
    const doNome = lerMecanicas(dados.nome || '');
    const leituras = [
        // Do nome só valem as pistas de tema (elemento e para que serve).
        { ...(doNome.elemento ? { elemento: doNome.elemento } : {}), ...(doNome.funcao && ['escudo', 'cura'].includes(doNome.funcao) ? { funcao: doNome.funcao } : {}) },
        lerMecanicas(dados.pedido || ''),
        dados.elemento && dados.elemento !== PULAR ? { elemento: dados.elemento } : null,
        dados.funcao ? { funcao: dados.funcao } : null,
        respostaDeForca(dados, lerMecanicas(dados.pedido || '').funcao),
        ...['alcance', 'efeitos', 'bonus', 'custo'].map((k) => {
            if (!dados[k] || dados[k] === PULAR || dados[k] === 'nenhum') return null;
            const { funcao, elemento, ...resto } = lerMecanicas(dados[k]); // resposta de uma etapa não muda o que a criação é
            return resto;
        }),
    ];
    const r = juntarMecanicas(...leituras);
    if (tipo === 'poder' && dados.categoria === 'forma') r.funcao = 'reforco';
    // O reforço de Suporte não guarda condição (core/suporte.js): valeria sempre, então o bônus condicionado fica de fora, com aviso.
    if (tipo === 'magia' || ['cura', 'escudo'].includes(r.funcao)) {
        const fora = (r.bonus || []).filter(semCondicaoNoSuporte);
        if (fora.length) { r.bonusFora = fora; r.bonus = r.bonus.filter(b => !semCondicaoNoSuporte(b)); if (!r.bonus.length) delete r.bonus; }
    }
    return r;
}

// ---------- andamento ----------
const temEfeitoNoAlvo = (m) => !!((m.estados || []).length || (m.aoAcertar || []).length || (m.debuffs || []).length || m.empurrao);
export function etapaSeguinte(criacao) {
    const { tipo, dados = {} } = criacao;
    if (MODULOS[tipo]) return MODULOS[tipo].etapa({ ...criacao, dados });
    const m = mecanicasDaCriacao(criacao);
    const falta = (k) => dados[k] === undefined;
    const fere = ['ataque', 'teste'].includes(m.funcao);
    if (tipo === 'magia' && falta('elemento') && !m.elemento) return 'elemento';
    if (falta('funcao') && !m.funcao) return 'funcao';
    if (falta('nome')) return 'nome';
    if (m.funcao !== 'reforco' && falta('forca') && !m.forca && !m.dados && m.percentual === undefined && m.valor === undefined) return 'forca';
    if (m.funcao === 'reforco' && falta('bonus') && !(m.bonus || []).length) return 'bonus';
    if (fere && falta('alcance') && m.alcance === undefined && m.area === undefined) return 'alcance';
    if (fere && falta('efeitos') && !temEfeitoNoAlvo(m)) return 'efeitos';
    if (tipo === 'poder' && falta('custo') && m.custo === undefined) return 'custo';
    if (falta('descricao')) return 'descricao';
    return 'pronto';
}

const ESTADOS_DO_ELEMENTO = [
    [/fogo|solar|lava|igneo|calor/, ['queimado', 'vulneravel']], [/gelo/, ['criogenia', 'lento']], [/raio|tempestade|energia/, ['paralisado', 'eletrizado']], [/agua|vapor|nevoa/, ['lento', 'caido']],
    [/terra|mineral|areia|madeira/, ['imobilizado', 'caido']], [/vento|tufao|vacuo/, ['caido', 'sufocado']], [/veneno|natureza/, ['envenenado', 'fraco']], [/trevas|infernal|morte|caos/, ['amedrontado', 'necrosado']],
    [/luz|celestial/, ['cego', 'vulneravel']], [/som/, ['surdo', 'atordoado']], [/magnetismo|velocidade/, ['lento', 'imobilizado']],
];
const estadosSugeridos = (elemento) => ((ESTADOS_DO_ELEMENTO.find(([re]) => re.test(normal(elemento || ''))) || [null, ['sangrando', 'atordoado']])[1]).filter(id => ESTADOS.some(e => e.id === id));

const NOME_TIPO = { magia: 'técnica', poder: 'poder', item: 'item', combo: 'Combo', followup: 'Follow Up' };
const rotulo = (criacao) => (MODULOS[criacao.tipo] ? MODULOS[criacao.tipo].rotulo(criacao) : criacao.tipo === 'magia' ? 'técnica' : criacao.dados.categoria === 'forma' ? 'Forma' : criacao.dados.categoria === 'poder' || criacao.dados.categoria === 'ocular' ? 'poder' : 'habilidade');
const artigo = (criacao) => ((MODULOS[criacao.tipo] ? !MODULOS[criacao.tipo].feminino(criacao) : rotulo(criacao) === 'poder') ? 'o' : 'a');
const podeCriarJa = (criacao, m) => (MODULOS[criacao.tipo] ? MODULOS[criacao.tipo].podeCriarJa(criacao) : !!m.funcao && (criacao.tipo === 'poder' || !!m.elemento) && !(m.funcao === 'reforco' && !(m.bonus || []).length));

const podeSerTecnica = (c) => c.tipo === 'item' && !!c.dados.peca && !!lerMecanicas(c.dados.pedido || '').elemento;
// A pergunta da etapa: { texto, fala?, opcoes }. Na primeira ela também diz o que já entendeu.
// `ficha`: a de quem recebe (Combo e Follow Up sugerem os golpes dela).
export function perguntaDaCriacao(criacao, { semResumo = false, ficha = null } = {}) {
    const modulo = MODULOS[criacao.tipo];
    const m = modulo ? {} : mecanicasDaCriacao(criacao);
    const etapa = etapaSeguinte(criacao);
    const primeira = !criacao.feitas;
    const entendido = primeira && !semResumo ? resumoDoEntendido(criacao, m, ficha) : '';
    const fim = podeCriarJa(criacao, m) ? [OPCAO_CRIAR_JA] : [];
    const outra = primeira ? [OPCAO_INSTRUCAO] : [];
    const montar = (texto, opcoes, fala = texto) => ({ texto: [entendido, texto].filter(Boolean).join('\n\n'), fala, opcoes: [...opcoes, ...fim, ...outra] });
    if (modulo) {
        const [texto, opcoes, fala] = modulo.pergunta(criacao, { ficha });
        return montar(texto, primeira && podeSerTecnica(criacao) ? [...opcoes, OPCAO_TECNICA] : opcoes, fala);
    }
    const limite = (getNivelLimiteDados(m.elemento) || {}).limite;
    switch (etapa) {
        case 'elemento': return montar('De qual elemento ela é?', ['Fogo', 'Água', 'Raio', 'Vento', 'Terra', 'Gelo', 'Luz', 'Trevas', 'Neutro']);
        case 'funcao': return montar(`O que el${artigo(criacao) === 'o' ? 'e' : 'a'} faz?`, criacao.tipo === 'magia' ? ['⚔️ Ataque', '🎯 O alvo resiste', '💚 Cura', '🛡️ Escudo', '💪 Reforço'] : ['💪 Bônus enquanto ligado', '⚔️ Golpe', '💚 Cura', '🛡️ Escudo']);
        case 'nome': return montar(`Qual o nome d${artigo(criacao)} ${rotulo(criacao)}?`, ['Inventa você']);
        case 'forca': return montar(['cura', 'escudo'].includes(m.funcao)
            ? `Quão forte? Pode dizer em % da Vida do alvo também (ex.: "15%").`
            : `Quão forte? Pode dizer os dados também (ex.: "4d10").${limite && criacao.tipo === 'magia' ? ` O teto de dados de ${m.elemento} é ${limite}.` : ''}`, ['Leve', 'Média', 'Forte', 'Máxima']);
        case 'bonus': return montar('Quais bônus? Escreva do seu jeito, ex.: "acerto +5, evasiva +3, poder x10".', ['Acerto +3', 'Evasiva +3', 'Resistência +3', 'CA +2', ...(criacao.tipo === 'poder' ? ['Poder x2'] : [])]);
        case 'alcance': return montar('De que distância? Se pegar mais gente, diga a área (ex.: "alcance 8, área 2").', ['Corpo a corpo', 'Alcance 6', 'Alcance 12', 'Alcance 6, área 2']);
        case 'efeitos': return montar(`Acontece algo com quem for atingido? Um estado ("queimado por 2 turnos"), roubar vida ou energia, executar${criacao.tipo === 'poder' ? ', empurrar' : ''}...`, ['Nenhum', ...estadosSugeridos(m.elemento).map(nomeDoEstado), 'Rouba vida', ...(criacao.tipo === 'poder' ? ['Empurra 3 casas'] : [])]);
        case 'custo': return montar(m.funcao === 'reforco' ? 'Gasta energia? Ex.: "10% de aura por turno" ou "20% de mana".' : 'Quanto gasta ao usar? Ex.: "10% de mana".', ['Sem custo', '5% de mana', '10% de mana', ...(m.funcao === 'reforco' ? ['5% de aura por turno'] : ['20% de mana'])]);
        case 'descricao': return montar('Como é em cena? Conte com as suas palavras, ou deixa que eu escrevo.', ['Escreve você']);
        default: return { texto: '', opcoes: [] };
    }
}

const ROTULO_FUNCAO = { ataque: 'ataque', teste: 'ataque com teste de resistência', cura: 'cura', escudo: 'escudo', reforco: 'reforço' };
function resumoDoEntendido(criacao, m, ficha = null) {
    const partes = (MODULOS[criacao.tipo] ? MODULOS[criacao.tipo].resumo(criacao, { ficha }) : [
        m.elemento, ROTULO_FUNCAO[m.funcao], m.dados ? `${m.dados.qtd}d${m.dados.faces}` : m.forca ? { leve: 'leve', media: 'média', forte: 'forte', maxima: 'no máximo' }[m.forca] : '',
        m.percentual !== undefined ? `${m.percentual}%` : '', m.alcance !== undefined ? `alcance ${m.alcance}` : '', m.area ? `área ${m.area}` : '',
        ...(m.estados || []).map(e => `${nomeDoEstado(e.id)}${e.duracao ? ` por ${e.duracao} turno(s)` : ''}`), ...(m.bonus || []).map(textoDoBonusInteiro), ...(m.aoAcertar || []).map(textoAoAcertar), m.empurrao ? textoDoEmpurrao(m.empurrao) : '', m.custo !== undefined ? `custo ${m.custo}%` : '',
    ]).filter(Boolean);
    const titulo = criacao.dados.nome ? `**${criacao.dados.nome}**` : `${artigo(criacao) === 'o' ? 'um' : 'uma'} ${rotulo(criacao)}`;
    return `🛠️ Certo: ${titulo}${partes.length ? ` (${partes.join(' · ')})` : ''}${criacao.dados.alvo ? ` para ${criacao.dados.alvo}` : ''}.`;
}

// Lê a resposta. Mesmo retorno do NPC: { criacao, aviso? } | { cancelado } | { instrucao, criacao } | { pronto: true, criacao }.
export function avancarCriacao(criacao, resposta, { ficha = null } = {}) {
    const t = simplificar(resposta).replace(/^[^a-z0-9+]+/, '');
    const dados = { ...(criacao.dados || {}) };
    const nova = (d, feitas = criacao.feitas) => { const c = { ...criacao, dados: d, feitas: feitas || '' }; return { ...c, etapa: etapaSeguinte(c) }; };
    if (/^(?:cancela|cancelar|cancele|deixa pra la|deixa para la|esquece|esqueca|para|parar|sair|desisto)$/.test(t)) return { cancelado: true };
    if (/^(?:volta|voltar|volte|anterior)$/.test(t)) {
        if (criacao.etapa === 'colar') return { criacao: nova(dados) };
        const feitas = String(criacao.feitas || '').split(',').filter(Boolean);
        const ultima = feitas.pop();
        if (!ultima) return { criacao, aviso: 'Já estamos no começo.' };
        delete dados[ultima];
        if (['tipoItem', 'armaTipo'].includes(ultima)) { delete dados.armaTipo; delete dados.peca; } // "espada" respondeu as duas de uma vez
        return { criacao: nova(dados, feitas.join(',')) };
    }
    if (criacao.etapa === 'colar') {
        if (/^(?:perguntas|responder perguntas)$/.test(t)) return { criacao: nova(dados) };
        const lida = lerCriacaoColada(resposta, criacao.tipo);
        return lida.ok ? { colado: lida } : { criacao, aviso: lida.erro };
    }
    if (/^(?:instrucao(?: para outra ia)?|outra ia|copiar(?: instrucao)?)$/.test(t)) return { instrucao: true, criacao: { ...criacao, etapa: 'colar' } };
    const etapa = etapaSeguinte(criacao);
    if (podeSerTecnica(criacao) && /^(?:e |quero )?uma tecnica$/.test(t)) {
        const c = { tipo: 'magia', dados: { ...(dados.nome ? { nome: dados.nome } : {}), ...(dados.alvo ? { alvo: dados.alvo } : {}), pedido: `${dados.peca} ${dados.pedido}` }, feitas: '' };
        return { criacao: { ...c, etapa: etapaSeguinte(c) } };
    }
    const modulo = MODULOS[criacao.tipo];
    const atuais = modulo ? {} : mecanicasDaCriacao(criacao);
    if (podeCriarJa(criacao, atuais) && /^(?:criar ja|cria ja|crie ja|pronto|termina|terminar|finaliza|finalizar)$/.test(t)) return { pronto: true, criacao };
    const feitas = [criacao.feitas, etapa].filter(Boolean).join(',');
    const pulou = /^(?:pular|pula|nao sei|tanto faz|nada)$/.test(t);
    const seguir = (valor, aviso) => {
        dados[etapa] = valor;
        const c = nova(dados, feitas);
        return c.etapa === 'pronto' ? { pronto: true, criacao: c } : { criacao: c, ...(aviso ? { aviso } : {}) };
    };
    if (modulo) {
        const r = modulo.responder(criacao, resposta, { t, pulou, ficha });
        if (r.valor === undefined) return { criacao, aviso: r.aviso };
        Object.assign(dados, r.extras || {});
        return seguir(r.valor, r.aviso);
    }
    const lido = lerMecanicas(resposta);
    switch (etapa) {
        case 'elemento': {
            const el = elementoDaResposta(resposta) || lido.elemento || (pulou ? 'Neutro' : null);
            return el ? seguir(el) : { criacao, aviso: `"${cortar(resposta, 40)}" não é um elemento do sistema.` };
        }
        case 'funcao': {
            const f = (FUNCAO_DA_RESPOSTA.find(([, re]) => re.test(t)) || [])[0] || lido.funcao || (pulou ? 'ataque' : null);
            // "ataque forte com alcance 8": o resto da frase também vale.
            if (f && t.split(' ').length > 3) dados.pedido = [dados.pedido, cortar(resposta, 300)].filter(Boolean).join(', ').slice(0, 800);
            return f ? seguir(f) : { criacao, aviso: 'Não entendi o que ela faz. Escolha uma das opções.' };
        }
        case 'nome': {
            if (pulou || /^(?:inventa|invente|voce|escolhe|gera|qualquer)/.test(t)) return seguir(nomeInventado(criacao, atuais));
            const nome = cortar(String(resposta || '').replace(/^["“]|["”]$/g, ''), MAX_NOME);
            return nome ? seguir(nome) : { criacao, aviso: 'Preciso de um nome.' };
        }
        case 'forca': {
            if (pulou) return seguir('media');
            return lerForca(resposta, atuais.funcao) ? seguir(cortar(resposta, 120)) : { criacao, aviso: `Diga leve, média, forte, máxima ou ${['cura', 'escudo'].includes(atuais.funcao) ? 'a % da Vida (ex.: "15%")' : 'os dados (ex.: "4d10")'}.` };
        }
        case 'bonus': {
            if (!(lido.bonus || []).length) return { criacao, aviso: 'Não achei um bônus que o app conheça. Ex.: "acerto +5", "evasiva +3", "poder x10".' };
            if (criacao.tipo === 'magia' && lido.bonus.every(semCondicaoNoSuporte)) return { criacao, aviso: 'Reforço de técnica não guarda condição: diga um bônus que valha sempre, ou crie como poder.' };
            return seguir(cortar(resposta, 400), (lido.avisos || []).join(' '));
        }
        case 'alcance':
            if (pulou) return seguir(PULAR);
            if (/^\d{1,4}$/.test(t)) return seguir(`alcance ${t}`);
            return lido.alcance !== undefined || lido.area !== undefined ? seguir(cortar(resposta, 120)) : { criacao, aviso: 'Diga em casas ou metros (ex.: "alcance 8" ou "12 metros").' };
        case 'efeitos':
            if (pulou || /^(?:nenhum|nenhuma|nao|sem(?: estado| efeito)?s?)$/.test(t)) return seguir('nenhum');
            return temEfeitoNoAlvo(lido) ? seguir(cortar(resposta, 300)) : { criacao, aviso: `Não conheço esse efeito. Dá para dizer "rouba 5% de vida", "executa abaixo de 10%" ou um estado. Alguns que existem: ${['sangrando', 'queimado', 'paralisado', 'atordoado', 'lento', 'cego'].map(nomeDoEstado).join(', ')}.` };
        case 'custo':
            if (pulou) return seguir(PULAR);
            if (/^\d{1,3}$/.test(t)) return seguir(`custo ${t}%`);
            if (/^(?:nenhum|nao|zero|nada|gratis)$/.test(t)) return seguir('sem custo');
            return lido.custo !== undefined ? seguir(cortar(resposta, 120)) : /\d{1,3} ?%/.test(resposta) ? seguir(`custo ${cortar(resposta, 110)}`) : { criacao, aviso: 'Diga em % da energia (ex.: "10% de mana") ou "sem custo".' };
        case 'descricao':
            return seguir(pulou || /^(?:escreve|escreva|inventa|invente|voce|gera)/.test(t) ? 'escrever' : String(resposta || '').trim().slice(0, 2000));
        default: return { pronto: true, criacao };
    }
}

// ---------- montar ----------
const MODELOS_NOME = {
    ataque: ['Golpe de', 'Rajada de', 'Lâmina de', 'Presa de'], area: ['Explosão de', 'Tempestade de', 'Julgamento de'], teste: ['Maldição de', 'Abraço de', 'Prisão de'],
    cura: ['Bênção de', 'Sopro de', 'Lágrima de'], escudo: ['Muralha de', 'Égide de', 'Casulo de'], reforco: ['Manto de', 'Espírito de', 'Coroa de'],
};
const sementeDe = (t) => [...String(t || '')].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
function nomeInventado(criacao, m) {
    const lista = MODELOS_NOME[m.funcao === 'ataque' && m.area ? 'area' : m.funcao] || MODELOS_NOME.ataque;
    const tema = m.elemento && m.elemento !== 'Neutro' ? m.elemento : 'Aço';
    return `${lista[sementeDe(JSON.stringify(criacao.dados)) % lista.length]} ${tema}`;
}

const FRACAO = { leve: 0.25, media: 0.5, forte: 0.8, maxima: 1 };
const TETO_SEM_LIMITE = 150; // elemento sem teto de dados (Ki, Nen, Neutro...): uma régua comum
// Dados da força pedida, entre o piso e o teto do nível do elemento (core/limiteDados.js).
export function dadosDaForca(elemento, forca) {
    const nivel = getNivelLimiteDados(elemento) || { piso: 10, limite: TETO_SEM_LIMITE };
    const alvo = nivel.piso + (nivel.limite - nivel.piso) * (FRACAO[forca] ?? FRACAO.media);
    const faces = nivel.limite > 1000 ? 50 : nivel.limite > 400 ? 20 : 10;
    return { qtd: Math.max(1, Math.floor(alvo / faces)), faces };
}
// Poder não tem teto de elemento: a régua é o que o personagem já tem ("forte" = o golpe mais forte dele hoje).
const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');
function dadosDoPoder(ficha, forca) {
    const maior = Math.max(0, ...listaDe(ficha && ficha.poderes).filter(p => p.categoria !== 'forma').map(p => (Number(p.dadosQtd) || 0) * (Number(p.dadosFaces) || 0)));
    const total = (maior >= 20 ? Math.min(maior, 2000) : 80) * ({ leve: 0.4, media: 0.7, forte: 1, maxima: 1.25 }[forca] || 0.7);
    const faces = total > 600 ? 20 : 10;
    return { qtd: Math.max(1, Math.round(total / faces)), faces };
}
const PERC_CURA = { leve: 5, media: 10, forte: 20, maxima: 30 };
const PERC_ESCUDO = { leve: 10, media: 20, forte: 30, maxima: 50 };
const CUSTO_LIVRE = { leve: 5, media: 10, forte: 20, maxima: 35 };
const forcaDoPercentual = (v, regua) => FORCAS.reduce((melhor, f) => (Math.abs(regua[f] - v) < Math.abs(regua[melhor] - v) ? f : melhor), 'leve');
const DURACAO_PADRAO = '2';
const LIMITE_CASAS = 200;

function suporteDe(m, custo, energia, { duracaoPadrao = 3 } = {}) {
    const duracao = m.duracao || (m.funcao === 'reforco' ? duracaoPadrao : 0);
    const alvos = m.alvos === 'aliados' ? 'ambos' : m.area ? 'ambos' : m.funcao === 'reforco' ? 'si' : 'ambos';
    const s = { alvos, maxAlvos: m.area ? 6 : 1, custoPercentual: custo, acao: { bonus: 'bonus', reacao: 'reacao', livre: 'nenhuma' }[m.acao] || 'padrao', modo: 'uso', ...(energia ? { energia } : {}) };
    if (m.funcao === 'cura') s.cura = m.dados ? { dadosQtd: m.dados.qtd, dadosFaces: m.dados.faces } : { percVida: Math.min(100, m.percentual ?? PERC_CURA[m.forca || 'media']) };
    if (m.funcao === 'escudo') s.escudo = { tipo: 'escudo', ...(m.valor ? { valor: m.valor } : { percVida: Math.min(1000, m.percentual ?? PERC_ESCUDO[m.forca || 'media']) }) };
    // Poder Direto não existe em buff de Suporte (só em Poderes e Itens).
    const buffs = (m.bonus || []).filter(b => b.atributo !== 'poder_direto').slice(0, 6);
    if (buffs.length) s.buffs = buffs;
    if (duracao) s.duracao = duracao;
    return s;
}
const estadosDe = (m) => (m.estados || []).slice(0, 6).map(e => ({ stacks: 1, ...e, duracao: e.duracao || DURACAO_PADRAO }));
const casas = (v, padrao) => Math.max(0, Math.min(LIMITE_CASAS, v ?? padrao));

// Descrição simples, no clima do elemento, só com o que a criação realmente faz.
const CENA = [
    [/fogo|solar|lava|igneo|calor/, 'O ar treme de calor e as chamas tomam forma'], [/gelo/, 'O frio se espalha e o gelo cresce em silêncio'], [/raio|tempestade|energia/, 'Faíscas estalam antes do clarão'],
    [/agua|vapor|nevoa/, 'A água se ergue e obedece'], [/terra|mineral|areia|lava/, 'O chão racha e responde ao chamado'], [/vento|tufao|vacuo/, 'O vento some por um instante e volta cortando'],
    [/trevas|infernal|morte|caos/, 'As sombras se esticam e engolem a luz'], [/luz|celestial/, 'Um brilho limpo corta a cena'], [/veneno|natureza|madeira/, 'A vida ao redor se contorce e ataca junto'], [/som/, 'Uma nota única vibra até doer'],
];
function escreverDescricao(nome, m, tipo) {
    const cena = (CENA.find(([re]) => re.test(normal(m.elemento || ''))) || [null, 'A energia se concentra num ponto só'])[1];
    const faz = {
        ataque: m.area ? `atinge tudo em volta do ponto escolhido${m.alvos === 'inimigos' ? ', poupando os aliados' : ''}` : m.alcance === 1 || m.alcance === undefined ? 'acerta o alvo de perto' : 'atravessa o campo até o alvo',
        teste: 'obriga o alvo a resistir ou ceder', cura: 'fecha feridas e devolve o fôlego', escudo: 'forma uma proteção em volta de quem recebe',
        reforco: tipo === 'poder' ? 'fortalece quem usa enquanto durar' : 'fortalece quem recebe',
    }[m.funcao] || 'muda o rumo da luta';
    const estados = (m.estados || []).map(e => nomeDoEstado(e.id));
    return `${cena}: ${nome} ${faz}.${estados.length ? ` Quem é atingido fica ${estados.join(' e ')}.` : ''}`;
}

const camposComuns = (m) => ({
    ...(m.indesviavel ? { indesviavel: true } : {}), ...(m.imbloqueavel ? { imbloqueavel: true } : {}),
});
// Tudo o que acontece ao acertar: "o alvo perde 3 de resistência" (CA = Evasiva e Resistência) e o roubo de vida, execução...
function aoAcertarDe(m) {
    const debuffs = (m.debuffs || []).flatMap(b => (b.atributo === 'ca' ? ['evasiva', 'resistencia'] : [b.atributo]).map(atributo => ({ tipo: 'debuffAlvo', atributo, valor: b.valor, duracao: m.duracao || Number(DURACAO_PADRAO) })));
    return [...(m.aoAcertar || []), ...debuffs].slice(0, LIMITE_AO_ACERTAR);
}
const efeitoDoPoder = (b, categoria) => ({ nome: cortar(textoDoBonus(b), 60), ...b, propriedade: b.propriedade === 'mult' ? (categoria === 'forma' ? 'mformas' : 'mgeral') : b.propriedade });
// Respostas → { ferramenta, args, avisos }. `ficha`: a de quem recebe (régua dos dados de um poder).
export function argsDaCriacao(criacao, { ficha = null } = {}) {
    const { tipo, dados = {} } = criacao;
    if (MODULOS[tipo]) return { ferramenta: FERRAMENTA[tipo], ...MODULOS[tipo].args(criacao, { ficha, suporteDe, estadosDe, aoAcertarDe }) };
    const m = mecanicasDaCriacao(criacao);
    if (!m.funcao) m.funcao = 'ataque';
    const nome = cortar(dados.nome, MAX_NOME) || nomeInventado(criacao, m);
    const avisos = [...(m.avisos || [])];
    if (m.bonusFora) avisos.push(`Cura, escudo e reforço de técnica não guardam bônus com condição (${m.bonusFora.map(textoDoBonusInteiro).join(', ')}): ficou de fora. Para ter, crie como poder.`);
    const escrita = dados.descricao && dados.descricao !== 'escrever' ? dados.descricao : '';
    const fere = ['ataque', 'teste'].includes(m.funcao);
    // Poder ligado também soma o que acontece ao acertar; cura e escudo não acertam ninguém.
    const acerta = fere || (tipo === 'poder' && m.funcao === 'reforco');
    const semMec = [...(m.semMecanica || []), ...(!acerta && ((m.debuffs || []).length || (m.aoAcertar || []).length) ? ['efeitos ao acertar (só em golpe)'] : []), ...(m.empurrao && !(tipo === 'poder' && acerta) ? ['empurrar ou puxar (em Poder dá)'] : [])];
    if (semMec.length) avisos.push(`Ainda não tem mecânica aqui para ${semMec.join(', ')}: ficou escrito na descrição, para o Mestre resolver na mesa.`);
    const descricao = [escrita || escreverDescricao(nome, m, tipo), semMec.length ? `Na mesa: ${cortar(dados.pedido, 300) || semMec.join(', ')}.` : ''].filter(Boolean).join('\n\n');
    const base = { nome, descricao, ...(dados.alvo ? { alvo: dados.alvo } : {}), ...camposComuns(m) };
    const aoAcertar = acerta ? aoAcertarDe(m) : [];
    if (tipo === 'magia') {
        const elemento = m.elemento || 'Neutro';
        const astral = (faixaCustoDoElemento(elemento) || {}).id === 'astrais';
        // A força vira custo mesmo quando a técnica não causa dano (cura e escudo): a mesma régua dos dados.
        const regua = m.funcao === 'cura' ? PERC_CURA : PERC_ESCUDO;
        const forca = m.forca || (m.percentual !== undefined ? forcaDoPercentual(m.percentual, regua) : 'media');
        const d = (fere && m.dados) || dadosDaForca(elemento, forca);
        const padrao = custoPadraoDaTecnica({ elemento, dadosExtraQtd: d.qtd, dadosExtraFaces: d.faces });
        const custo = padrao ? padrao.custo : m.custo ?? CUSTO_LIVRE[forca];
        const args = {
            ...base, elemento, tipoMecanica: { ataque: 'ataque', teste: 'saving' }[m.funcao] || 'suporte',
            ...(m.energia && !astral ? { energiaCombustao: m.energia } : astral ? { energiaCombustao: m.energia === 'corpo' ? 'pontosMortais' : 'pontosVitais' } : {}),
            alcanceQuad: Math.max(1, casas(m.alcance, fere ? 6 : 1)), areaQuad: casas(m.area, 0),
            ...(m.alvos ? { alvosAfetados: m.alvos } : {}), ...(padrao ? {} : { custoValor: custo }),
        };
        if (fere) {
            args.dadosExtraQtd = d.qtd; args.dadosExtraFaces = d.faces;
            if (m.funcao === 'teste' && m.savingAttr) args.savingAttr = m.savingAttr;
            if ((m.estados || []).length) args.aplicaEstados = estadosDe(m);
            if (aoAcertar.length) args.aoAcertar = aoAcertar;
            if ((m.bonus || []).length) avisos.push(`Técnica de ataque não guarda bônus próprio (${m.bonus.map(textoDoBonusInteiro).join(', ')}): para ter os dois, crie como poder.`);
        } else {
            args.suporte = suporteDe(m, custo, m.energia);
            if ((m.bonus || []).some(b => b.atributo === 'poder_direto')) avisos.push('Multiplicador de Poder só existe em Poder ou Forma, não em técnica: ele ficou de fora. Para ter, crie como poder ou Forma.');
        }
        return { ferramenta: FERRAMENTA.magia, args, avisos };
    }
    const categoria = IDS_CATEGORIA_PODER.includes(dados.categoria) ? dados.categoria : 'habilidade';
    const args = { ...base, categoria };
    if (m.elemento && m.elemento !== 'Neutro') { args.vertente = 'Elemental'; args.elemento = m.elemento; }
    const energia = m.energia || 'mana';
    const custo = m.custo ?? (m.funcao === 'reforco' ? 0 : CUSTO_LIVRE[m.forca || 'media']);
    if (m.acao) args.tipoAcao = m.acao;
    if (m.usosMax) { args.usosMax = m.usosMax; args.usosPor = m.usosPor; }
    if (m.recarga) args.recargaTurnos = String(m.recarga);
    if (fere) {
        const d = m.dados || dadosDoPoder(ficha, m.forca || 'media');
        Object.assign(args, { uso: 'ataque', dadosQtd: d.qtd, dadosFaces: d.faces, custoPercentual: custo, alcance: Math.max(1, casas(m.alcance, 1)), area: casas(m.area, 0) });
        if (m.verdadeiro) args.danoVerdadeiro = true;
        if ((m.estados || []).length) args.aplicaEstados = estadosDe(m);
        if ((m.bonus || []).length) args.efeitos = m.bonus.slice(0, 12).map(b => efeitoDoPoder(b, categoria)); // valem no próprio golpe
    } else if (m.funcao === 'reforco') {
        args.efeitos = (m.bonus || []).slice(0, 12).map(b => efeitoDoPoder(b, categoria));
        if (custo > 0 && m.porTurno) args.custoPorTurno = [{ modo: 'percMax', valor: custo, energia }];
        else if (custo > 0) args.custoPercentual = custo;
    } else {
        args.suporte = suporteDe(m, custo, energia);
    }
    if (aoAcertar.length) args.aoAcertar = aoAcertar;
    if (m.empurrao && acerta) { args.empurrao = m.empurrao.casas; if (m.empurrao.puxa) args.arremesso = { puxa: true }; }
    return { ferramenta: FERRAMENTA.poder, args, avisos };
}

// ---------- ajustar um cartão aberto ou algo da ficha ----------
const PASSO = { mais: 1.3, menos: 0.75 };
const MUDAR = /^(?:agora )?(?:muda|mude|mudar|troca|troque|coloca|coloque|bota|bote|poe|ponha|deixa|deixe|aumenta|aumente|diminui|diminua|reduz|reduza|tira|tire|remove|remova|adiciona|adicione|acrescenta|faz|faca|sem|com|mais|menos|dano|alcance|area|em area|corpo a corpo|custo|nome|descricao|raridade|tipo|transforma|vira|vampirico|(?:empurra|puxa)(?=$| (?:(?:o |os )?(?:alvos?|inimigos?)|(?:em |por |ate )?\d))|(?:rouba|suga|drena)(?= (?:\d|(?:a )?(?:vida|mana|aura|chakra|corpo|energia)))|executa(?= (?:\d|abaixo|quem|(?:o )?(?:alvo|inimigo)))|\d{1,3}d\d{1,4}|\d{1,4} (?:casas?|metros?|m|quadrados?|de (?:alcance|area|custo)))\b|^(?:[+-] ?\d|(?:acerto|evasiva|esquiva|resistencia|ca|poder|vantagem) (?:[+-]|x) ?\d)/;
const OUTRO_ASSUNTO = /^com sono$|\b(?:mapa|clima|cena|feed|ficha|musica|volume|de mim|em mim|comigo|minha vida|meu personagem)\b/;
const OUTRA_CRIACAO = /\b(?:uma?|outr[oa]|nov[oa]) (?:nov[oa] )?(?:tecnica|magia|jutsu|feitico|golpe|ataque|poder|habilidade|forma|npc|item|arma|combo|follow ?up)\b/; // "faz uma técnica de gelo" não é ajuste
// Botões que fazem sentido para o cartão que acabou de sair.
export function ajustesRapidos(tipo, objeto) {
    const o = objeto || {};
    if (tipo === 'combo') return ['Adiciona Golpe Final (acerto +2)', 'Tira o último golpe'];
    if (tipo === 'followup') return [];
    const fere = (Number(tipo === 'magia' ? o.dadosExtraQtd : o.dadosQtd) || 0) > 0;
    const temNumero = fere || !!(o.suporte && (o.suporte.cura || o.suporte.escudo)) || [...listaDe(o.efeitos), ...(tipo === 'item' ? listaDe(o.efeitosPassivos) : [])].length > 0;
    return [...(temNumero ? ['Mais forte', 'Mais fraca'] : []), ...(fere && tipo === 'item' ? ['Mais alcance', 'Sangrando'] : fere ? ['Mais alcance', Number(tipo === 'magia' ? o.areaQuad : o.area) > 0 ? 'Sem área' : 'Em área'] : [])];
}

// "mais forte", "alcance 10", "adiciona queimado por 2 turnos", "muda o nome para X" → args do que muda (sem `editar`), ou null se não é
// um ajuste. `tipo`: 'magia' | 'poder'; `objeto`: como está hoje. { aviso } = entendeu, mas não dá.
export function lerAjuste(texto, tipo, objeto, { ficha = null } = {}) {
    const original = String(texto || '').trim();
    if (!objeto || !FERRAMENTA[tipo] || !original || original.length > 400 || /\?\s*$/.test(original)) return null;
    const t = normal(original).replace(/[.!]+$/, '').replace(/^(?:sexta(?:[- ]feira)?|bb)[, ]+/, '');
    if (!MUDAR.test(t) || OUTRA_CRIACAO.test(t) || OUTRO_ASSUNTO.test(t)) return null;
    const nome = /^(?:agora )?(?:muda|mude|troca|troque|coloca|coloque|bota|bote|p[oõ]e)?\s*(?:o\s+)?nome\s*(?:para|pra|por|:|é|de)?\s+["“]?(.+?)["”]?[.!]*$/iu.exec(original.replace(/^(?:sexta(?:[- ]feira)?|bb)[, ]+/i, ''));
    if (nome) return { args: { nome: cortar(nome[1], MAX_NOME) } };
    const desc = /^(?:agora )?(?:muda|mude|troca|troque|coloca|coloque)?\s*(?:a\s+)?descri[cç][aã]o\s*(?:para|pra|por|:)?\s+(.+)$/isu.exec(original);
    if (desc) return { args: { descricao: desc[1].trim().slice(0, 2000) } };
    if (tipo === 'combo') return ajustarCombo(original.replace(/^(?:sexta(?:[- ]feira)?|bb)[, ]+/i, ''), objeto, ficha);
    if (tipo === 'followup') return null;
    const magia = tipo === 'magia';
    const item = tipo === 'item';
    const kEfeitos = item ? 'efeitosPassivos' : 'efeitos'; // no item, o que ela põe vale com ele equipado
    const [kQtd, kFaces, kAlc, kArea, kCusto] = magia ? ['dadosExtraQtd', 'dadosExtraFaces', 'alcanceQuad', 'areaQuad', 'custoValor'] : ['dadosQtd', 'dadosFaces', 'alcance', 'area', 'custoPercentual'];
    const atual = (k) => Number(objeto[k]) || 0;
    const args = {};
    // "troca 4d10 por 6d10": vale o segundo.
    const m = lerMecanicas(t.replace(/^(?:troca|troque|muda|mude|substitui|substitua) (?:os? |de )?\d{1,3} ?d ?\d{1,4} (?:por|para|pra) /, 'dano '));
    if ((m.semMecanica || []).includes('um bônus que só vale em certa situação')) return { aviso: 'Essa condição o app não tem, e sem ela o bônus valeria sempre. As que existem: em combate, empunhando uma arma, alvo com um estado, alvo com a Vida abaixo de X%, primeiro ataque do turno.' };
    const suporte = objeto.suporte && typeof objeto.suporte === 'object' ? objeto.suporte : null;
    const mais = /\b(?:mais|aumenta|aumente)\b/.test(t);
    const menos = /\b(?:menos|diminui|diminua|reduz|reduza)\b|\bmais (?:fraca|fraco|leve|curt[oa]|barat[oa])\b/.test(t);
    const passo = menos ? PASSO.menos : PASSO.mais;
    const valorFinal = /\b(?:para|pra|ate)\b/.test(t); // "aumenta para 3d10" diz onde chega, não quanto soma
    const somar = !valorFinal && /\b(?:aumenta|aumente|mais|soma|some|adiciona|adicione|acrescenta)\b/.test(t);
    const subtrair = !valorFinal && /\b(?:menos|diminui|diminua|reduz|reduza|tira|tire)\b/.test(t);
    // "aumenta o alcance em 2", "mais 2 de acerto": a partir de quanto tem hoje.
    const relativo = (somar || subtrair) && /\bem \d|\b(?:mais|menos|tira|tire|soma|some|adiciona|adicione) \d/.test(t);
    const sinal = subtrair ? -1 : 1;
    // "aumenta o dano em 2d10" soma; "4d10" ou "dano 4d10" troca.
    if (m.dados && (somar || subtrair) && atual(kQtd) > 0 && !suporte && !(m.bonus || []).some(b => b.dado)) {
        const limite = magia ? (getNivelLimiteDados(objeto.elemento) || {}).limite : null;
        const passos = Math.max(1, Math.round((m.dados.qtd * m.dados.faces) / atual(kFaces)));
        const qtd = Math.max(1, atual(kQtd) + (subtrair ? -passos : passos));
        const cabe = limite ? Math.max(1, Math.floor(limite / atual(kFaces))) : qtd;
        if (!subtrair && atual(kQtd) >= cabe) return { aviso: `**${objeto.nome}** já está no teto de dados de ${objeto.elemento} (${limite}).` };
        return { args: { [kQtd]: Math.min(qtd, cabe), [kFaces]: atual(kFaces) } };
    }
    if (!m.dados && /\bdano\b/.test(t) && /\d/.test(t) && !(m.bonus || []).length && !m.estados && m.alcance === undefined && m.area === undefined && m.custo === undefined) return { aviso: 'O dano daqui é em dados. Diga quantos somar ou quantos ficam (ex.: "aumenta o dano em 2d10" ou "dano 6d10").' };
    // Força: "mais forte", "aumenta o dano", "4d10".
    if (m.dados && !(m.bonus || []).some(b => b.dado)) {
        if (suporte && suporte.cura) args.suporte = { ...suporte, cura: { ...suporte.cura, dadosQtd: m.dados.qtd, dadosFaces: m.dados.faces } };
        else { args[kQtd] = m.dados.qtd; args[kFaces] = m.dados.faces; }
    } else if ((mais || menos) && /\bfort\w*|\bfrac\w*|\bdano\b|\bdados?\b|\bforca\b|\bpoderos\w*|\bleve\b|\bcura\b|\bescudo\b|\bbarat\w*|\bcar[oa]\b/.test(t) && !(m.bonus || []).length) {
        const soCusto = /\bbarat\w*|\bcar[oa]\b/.test(t) && !(magia && faixaCustoDoElemento(objeto.elemento));
        const fator = (v) => Math.max(1, menos ? Math.floor(v * passo) : Math.max(v + 1, Math.round(v * passo)));
        if (soCusto) {
            if (suporte && Number(suporte.custoPercentual) > 0) args.suporte = { ...suporte, custoPercentual: Math.min(100, fator(Number(suporte.custoPercentual))) };
            else if (atual(kCusto) > 0) args[kCusto] = Math.min(100, fator(atual(kCusto)));
            else return { aviso: `**${objeto.nome}** já não gasta energia ao usar.` };
            return { args };
        }
        if (suporte && (suporte.cura || suporte.escudo)) {
            const escalar = (bloco) => (bloco ? Object.fromEntries(Object.entries(bloco).map(([k, v]) => [k, ['dadosQtd', 'fixo', 'percVida', 'valor'].includes(k) && Number(v) > 0 ? fator(Number(v)) : v])) : bloco);
            // O custo acompanha a força, dentro da faixa da categoria.
            const faixa = magia ? faixaCustoDoElemento(objeto.elemento) : null;
            const custoHoje = Number(suporte.custoPercentual) || 0;
            const custoNovo = custoHoje ? Math.max(faixa ? faixa.min : 1, Math.min(faixa ? faixa.max : 100, fator(custoHoje))) : 0;
            args.suporte = { ...suporte, custoPercentual: custoNovo, ...(suporte.cura ? { cura: escalar(suporte.cura) } : {}), ...(suporte.escudo ? { escudo: escalar(suporte.escudo) } : {}) };
        } else if (atual(kQtd) > 0) {
            const limite = magia ? (getNivelLimiteDados(objeto.elemento) || {}).limite : null;
            const qtd = menos ? Math.max(1, Math.floor(atual(kQtd) * passo)) : Math.max(atual(kQtd) + 1, Math.round(atual(kQtd) * passo));
            const cabe = limite ? Math.max(1, Math.floor(limite / atual(kFaces))) : qtd;
            if (!menos && atual(kQtd) >= cabe) return { aviso: `**${objeto.nome}** já está no teto de dados de ${objeto.elemento} (${limite}). Para ir além, só com a versão Verdadeira do elemento ou um elemento mais alto.` };
            if (menos && qtd === atual(kQtd)) return { aviso: `**${objeto.nome}** já está no mínimo de dados.` };
            args[kQtd] = Math.min(qtd, cabe); args[kFaces] = atual(kFaces);
        } else if (!magia && listaDe(objeto[kEfeitos]).length) {
            args[kEfeitos] = listaDe(objeto[kEfeitos]).map((e) => {
                const v = Number(e.valor);
                if (!Number.isFinite(v) || v <= 0 || e.atributo === 'dano_dados') return e;
                const novo = fator(v);
                const daSexta = e.nome === cortar(textoDoBonus({ ...e, valor: v }), 60); // o nome que ela mesma deu acompanha o número
                return { ...e, valor: novo, ...(daSexta ? { nome: cortar(textoDoBonus({ ...e, valor: novo }), 60) } : {}) };
            });
        } else return { aviso: `**${objeto.nome}** não tem dados de dano para aumentar ou diminuir. Diga quantos (ex.: "3d10").` };
    }
    if (m.alcance !== undefined) args[kAlc] = Math.max(1, casas(relativo ? (atual(kAlc) || 1) + sinal * m.alcance : m.alcance, 1));
    else if ((mais || menos) && /\balcance\b|\blonge\b|\bdistancia\b|\bcurt\w*/.test(t)) args[kAlc] = menos ? Math.max(1, Math.floor((atual(kAlc) || 1) * 0.6)) : (atual(kAlc) || 1) + 4;
    if (/\b(?:sem|tira|tire|remove|remova) (?:a )?area\b/.test(t)) args[kArea] = 0;
    else if (/^(?:com |faz |deixa )?em area$/.test(t)) args[kArea] = Math.max(2, atual(kArea));
    else if ((mais || menos) && /\barea\b/.test(t) && !/\barea(?: de| para)? \d/.test(t)) args[kArea] = menos ? Math.max(0, atual(kArea) - 1) : atual(kArea) + 1;
    else if (m.area !== undefined) args[kArea] = casas(relativo && m.area ? atual(kArea) + sinal * m.area : m.area, 0);
    // Estados: soma aos que já tem, ou tira.
    if (m.estados && item && objeto.tipo !== 'arma') return { aviso: `**${objeto.nome}** não é arma: estado em quem é atingido só vale em arma.` };
    if (m.estados || m.tirarEstados) {
        const hoje = listaDe(objeto.aplicaEstados);
        // "troca o queimado por sangrando": o primeiro sai.
        const troca = /\b(?:troca|troque|substitui|substitua|muda|mude) (?:o |a )?(.+?) (?:por|para|pra) (.+)$/.exec(t);
        const saem = troca ? (lerMecanicas(troca[1]).estados || []).map(e => e.id) : [];
        if (saem.length) m.estados = (m.estados || []).filter(e => !saem.includes(e.id));
        const ficam = saem.length ? hoje.filter(e => !saem.includes(e.id)) : m.tirarEstados ? (m.tirarEstados.includes('todos') ? [] : hoje.filter(e => !m.tirarEstados.includes(e.id))) : hoje;
        const novos = estadosDe(m);
        if (!novos.length && ficam.length === hoje.length) return { aviso: hoje.length ? `**${objeto.nome}** não aplica esse estado. Hoje aplica: ${hoje.map(e => nomeDoEstado(e.id)).join(', ')}.` : `**${objeto.nome}** não aplica nenhum estado.` };
        args.aplicaEstados = [...ficam.filter(e => !novos.some(n => n.id === e.id)), ...novos];
    }
    if ((m.bonus || []).length) {
        if (relativo) {
            const hoje = [...listaDe(objeto[kEfeitos]), ...listaDe(suporte && suporte.buffs)];
            m.bonus = m.bonus.map((b) => {
                const tem = b.dado || b.atributo === 'poder_direto' ? null : hoje.find(e => mesmoBonus(e, b));
                return tem ? { ...b, valor: (Number(tem.valor) || 0) + sinal * Math.abs(b.valor) } : b;
            });
        }
        if (magia) {
            const buffs = m.bonus.filter(b => b.atributo !== 'poder_direto');
            if (buffs.some(semCondicaoNoSuporte)) return { aviso: 'Reforço de técnica não guarda condição: o bônus valeria sempre. Diga sem a condição, ou crie como poder.' };
            if (!buffs.length) return { aviso: 'Multiplicador de Poder só existe em Poder ou Forma, não em técnica.' };
            const base = suporte || suporteDe({ funcao: 'reforco' }, atual(kCusto));
            args.suporte = { ...base, buffs: [...listaDe(base.buffs).filter(b => !buffs.some(n => n.atributo === b.atributo && n.propriedade === b.propriedade)), ...buffs] };
        } else {
            args[kEfeitos] = juntarEfeitos(listaDe(objeto[kEfeitos]), m.bonus.map(b => (item ? efeitoDoItem(b) : efeitoDoPoder(b, objeto.categoria))));
        }
    }
    // 💥 "rouba 5% de vida", "tira a execução", "empurra 4 casas".
    const tirar = /^(?:agora )?(?:tira|tire|remove|remova|sem)\b/.test(t);
    const acertos = aoAcertarDe(m);
    if (acertos.length) {
        const podeAcertar = atual(kQtd) > 0 || (!magia && !item && listaDe(objeto.efeitos).length > 0);
        const hoje = listaDe(objeto.aoAcertar);
        const mesmo = (a, b) => a.tipo === b.tipo && (a.atributo || '') === (b.atributo || '');
        if (tirar) {
            const ficam = hoje.filter(e => !acertos.some(a => a.tipo === e.tipo || (/Energia/.test(a.tipo) && /Energia/.test(e.tipo))));
            if (ficam.length === hoje.length) return { aviso: `**${objeto.nome}** não tem isso ao acertar.` };
            args.aoAcertar = ficam;
        } else if (!podeAcertar) return { aviso: `**${objeto.nome}** não é um golpe: efeito ao acertar só vale em algo que ataca.` };
        else args.aoAcertar = [...hoje.filter(e => !acertos.some(a => mesmo(a, e))), ...acertos].slice(0, LIMITE_AO_ACERTAR);
    }
    if (m.empurrao) {
        if (magia || item) return { aviso: 'Empurrar e puxar só existem em Poder e habilidade.' };
        if (tirar) args.empurrao = 0;
        else { args.empurrao = m.empurrao.casas; args.arremesso = m.empurrao.puxa ? { puxa: true } : null; }
    }
    // "tira o bônus de acerto": sai pelo nome do atributo.
    const sai = /^(?:agora )?(?:tira|tire|remove|remova) (?:(?:o|a|os|as) )?(?:bonus )?(?:d[aeo] )?([a-z ]+)$/.exec(t);
    const alvoDoTirar = sai && !Object.keys(args).length ? (lerMecanicas(`${sai[1]} +1`).bonus || [])[0] : null;
    if (alvoDoTirar) {
        const hoje = listaDe(objeto[kEfeitos]);
        const ficam = hoje.filter(e => e.atributo !== alvoDoTirar.atributo);
        if (ficam.length === hoje.length) return { aviso: `**${objeto.nome}** não dá esse bônus.` };
        return { args: { [kEfeitos]: ficam } };
    }
    if (item) {
        const novoTipo = objeto.tipo === 'arma' && /\b(?:tipo|transforma|vira)\b/.test(t) ? tipoDoTexto(t).armaTipo : '';
        if (novoTipo && novoTipo !== objeto.armaTipo) args.armaTipo = novoTipo;
        const raridade = raridadeDoTexto(t);
        if (raridade && raridade !== objeto.raridade) {
            args.raridade = raridade;
            // O dado padrão acompanha a raridade; um dado escolhido à mão fica.
            if (objeto.tipo === 'arma' && args.dadosQtd === undefined && args.dadosFaces === undefined) {
                const d = dadoAoTrocarRaridade({ qtd: objeto.dadosQtd, faces: objeto.dadosFaces, nova: raridade });
                if (d.qtd !== Number(objeto.dadosQtd) || d.faces !== Number(objeto.dadosFaces)) { args.dadosQtd = d.qtd; args.dadosFaces = d.faces; }
            }
        }
        const servem = semCampos(args, ['area', 'custoPercentual']);
        if (m.area !== undefined || m.custo !== undefined) return Object.keys(servem).length ? { args: servem } : { aviso: 'Item não tem área nem custo de energia no app.' };
    }
    if (m.custo !== undefined && m.custo > 0 && relativo) m.custo = Math.max(0, Math.min(100, (Number(suporte ? suporte.custoPercentual : atual(kCusto)) || 0) + sinal * m.custo));
    if (m.custo !== undefined) {
        if (magia && faixaCustoDoElemento(objeto.elemento)) { if (!Object.keys(args).length) return { aviso: `O custo de ${objeto.elemento} sai sozinho pela força dos dados (é o custo padrão da mesa). Deixe mais fraca para baratear.` }; } else if (suporte) args.suporte = { ...(args.suporte || suporte), custoPercentual: m.custo };
        else args[kCusto] = m.custo;
    }
    if (m.indesviavel) args.indesviavel = true;
    if (m.imbloqueavel) args.imbloqueavel = true;
    if (m.acao) { if (suporte) args.suporte = { ...(args.suporte || suporte), acao: { bonus: 'bonus', reacao: 'reacao', livre: 'nenhuma' }[m.acao] }; else if (!magia) args.tipoAcao = m.acao; }
    if (m.alvos && magia && (m.alvos === 'inimigos' || /\b(?:so|apenas) aliados\b/.test(t))) args.alvosAfetados = m.alvos;
    if (item) return Object.keys(args).length ? { args } : null;
    if (!magia && m.verdadeiro) args.danoVerdadeiro = true;
    if (!magia && m.recarga) args.recargaTurnos = String(m.recarga);
    if (!magia && m.usosMax) { args.usosMax = m.usosMax; args.usosPor = m.usosPor; }
    if (m.elemento && (/\belemento\b/.test(t) || /^(?:agora )?(?:muda|mude|troca|troque|passa|faz|deixa)(?: ela| ele| a tecnica| o poder)? (?:para|pra|de) \S+(?: verdadeir[oa])?$/.test(t)) && m.elemento !== objeto.elemento) { args.elemento = m.elemento; if (!magia) args.vertente = 'Elemental'; }
    return Object.keys(args).length ? { args } : null;
}

const semCampos = (o, campos) => Object.fromEntries(Object.entries(o).filter(([k]) => !campos.includes(k)));

// O cartão aberto que dá para ajustar, se ainda é o assunto: nas últimas respostas dela.
const RESPOSTAS_ATRAS = 3;
export function cartaoParaAjustar(historico) {
    const lista = (Array.isArray(historico) ? historico : []).filter(m => m && m.role === 'ai' && m.tipo !== 'recado').slice(-RESPOSTAS_ATRAS);
    for (let i = lista.length - 1; i >= 0; i--) {
        // Com a IA ligada, uma resposta dela no meio já mudou o assunto.
        const abertos = (Array.isArray(lista[i] && lista[i].propostas) ? lista[i].propostas : []);
        if (!abertos.length) continue;
        const ultimo = [...abertos].reverse().find(p => p && p.estado === 'nova' && FERRAMENTA[p.tipo] && p.objeto);
        return ultimo ? { cartao: ultimo, local: lista.slice(i).every(m => m.local) } : null;
    }
    return null;
}

// "deixa a Bola Ardente mais forte" → { tipo, item, texto: 'deixa mais forte' }: algo que já está na ficha, citado pelo nome.
export function itemCitado(texto, ficha) {
    const original = String(texto || '').trim();
    if (!ficha || !original || original.length > 400) return null;
    const t = normal(original);
    const todos = [['magia', ficha.ataquesElementais], ['poder', ficha.poderes], ['item', ficha.inventario], ['combo', ficha.combos], ['followup', ficha.followUps]].flatMap(([tipo, l]) => listaDe(l).filter(i => normal(i.nome).length >= 4).map(item => ({ tipo, item, n: normal(item.nome) })));
    const achado = todos.filter(x => new RegExp(`(^|[^a-z0-9])${x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(t)).sort((a, b) => b.n.length - a.n.length)[0];
    if (!achado) return null;
    const pos = t.indexOf(achado.n);
    const resto = `${t.slice(0, pos).replace(/\b(?:d[aeo]|[ao]|na|no|minha|meu|tecnica|poder|habilidade|magia|forma) *$/g, '').replace(/\b(?:d[aeo]|[ao]|na|no|minha|meu|tecnica|poder|habilidade|magia|forma) *$/g, '')} ${t.slice(pos + achado.n.length)}`.replace(/\s+/g, ' ').trim();
    return { tipo: achado.tipo, item: achado.item, texto: resto };
}

// ---------- outra IA ----------
const REGRA_AO_ACERTAR = '- "aoAcertar" (só em golpe): curarAtacante (rouba vida), energiaAtacante e drenarEnergiaAlvo ("energia": mana | aura | chakra | corpo; "roubar": true passa para quem usa), debuffAlvo ("atributo": evasiva | resistencia | acerto | cd, "valor", "duracao"), executarAlvo e repetirDanoAlvo ("valor" em %), reduzirCuraAlvo ("fator": 0.5, "duracao").';
const IDS_ESTADOS = () => ESTADOS.map(e => e.id).join(', ');
export function montarPromptCriacao({ tipo = 'magia', dados = {} } = {}) {
    const modulo = MODULOS[tipo];
    const m = modulo ? {} : mecanicasDaCriacao({ tipo, dados });
    const pedido = [dados.nome ? `chamad${tipo === 'magia' ? 'a' : 'o'} "${dados.nome}"` : '', m.elemento ? `de ${m.elemento}` : '', dados.pedido ? `com esta ideia: ${dados.pedido}` : ''].filter(Boolean).join(', ');
    const comum = `Se for de um personagem ou obra conhecida, seja fiel; se não, invente com coerência. Escreva em português do Brasil. Pode criar mais de uma se fizer sentido para a ideia (até ${MAX_COLADOS}).

Responda SÓ com um JSON, sem nada antes ou depois, neste formato:`;
    if (modulo) return modulo.instrucao({ formato: FORMATOS[tipo], pedido: [pedido, dados.golpes ? `com os golpes: ${dados.golpes}` : ''].filter(Boolean).join(', '), comum, estados: IDS_ESTADOS(), max: MAX_COLADOS });
    const suporte = '"suporte": { "cura": { "percVida": 10 }, "escudo": { "percVida": 20, "tipo": "escudo" }, "buffs": [{ "atributo": "acerto", "propriedade": "base", "valor": 3 }], "duracao": 3, "alvos": "si | aliados | ambos", "maxAlvos": 1 }';
    if (tipo === 'magia') {
        return `Crie uma técnica elemental para o meu RPG de anime ${pedido || '(escreva a ideia aqui)'}. ${comum}
{
  "formato": "${FORMATOS.magia}",
  "itens": [{
    "nome": "", "descricao": "como ela é em cena, 2 a 4 frases", "elemento": "um da lista",
    "tipoMecanica": "ataque | saving | suporte", "savingAttr": "só em saving: destreza, constituicao, sabedoria...",
    "dadosExtraQtd": 4, "dadosExtraFaces": 10, "alcanceQuad": 6, "areaQuad": 0, "alvosAfetados": "todos | inimigos | aliados",
    "aplicaEstados": [{ "id": "queimado", "stacks": 1, "duracao": "2" }],
    "aoAcertar": [{ "tipo": "curarAtacante", "modo": "percMax", "valor": 5 }],
    ${suporte}
  }]
}

Regras:
- Elementos que existem: ${ELEMENTOS_CONHECIDOS.join(', ')}.
- Dano máximo dos dados (quantidade x faces) por nível: ${textoLimitesDados()}. Técnica leve usa perto de 25% do limite; a mais forte, o limite.
- NÃO mande custo: o meu sistema calcula pela força. Alcance e área em casas de 1,5 m.
${REGRA_AO_ACERTAR}
- "suporte" só para cura, escudo ou reforço (aí "tipoMecanica" é "suporte" e sem dados de dano). Tire os campos que não usar.
- Estados que existem (use o id): ${IDS_ESTADOS()}.`;
    }
    return `Crie um poder ou habilidade para o meu RPG de anime ${pedido || '(escreva a ideia aqui)'}. ${comum}
{
  "formato": "${FORMATOS.poder}",
  "itens": [{
    "nome": "", "descricao": "como é em cena e o que faz", "categoria": "${CATEGORIAS_PODER.map(c => c.id).join(' | ')}",
    "vertente": "Elemental (só se tiver elemento)", "elemento": "",
    "uso": "ligar | ataque", "dadosQtd": 0, "dadosFaces": 10, "custoPercentual": 10, "alcance": 1, "area": 0, "tipoAcao": "acao | bonus | reacao | livre",
    "efeitos": [{ "nome": "", "atributo": "acerto | evasiva | resistencia | ca | forca | destreza | poder_direto...", "propriedade": "base", "valor": 3 }],
    "custoPorTurno": [{ "modo": "percMax", "valor": 5, "energia": "mana | aura | chakra | corpo" }],
    "aplicaEstados": [{ "id": "amedrontado", "stacks": 1, "duracao": "2" }],
    "aoAcertar": [{ "tipo": "curarAtacante", "modo": "percMax", "valor": 5 }], "empurrao": 0,
    ${suporte}
  }]
}

Regras:
- "uso": "ligar" = bônus enquanto ligado ("efeitos"); "ataque" = um golpe (dados e custo). Forma é sempre "ligar".
- NÃO existe multiplicador de dano, de Vida nem de Status. Multiplicador é só de Poder: { "atributo": "poder_direto", "propriedade": "mbase | mgeral | mformas | mabs | munico", "valor": 10 } (10 = x10). Em Forma use "mformas".
${REGRA_AO_ACERTAR} "empurrao": casas que o golpe empurra; para puxar, some "arremesso": { "puxa": true }.
- Custo em % da energia (5 a 30 é comum). Alcance e área em casas de 1,5 m. Tire os campos que não usar.
- Estados que existem (use o id): ${IDS_ESTADOS()}.
- O que não couber nestes campos, escreva em "notasIA".`;
}

const CONTROLE = new Set(['alvo', 'substitui', 'editar', 'removerHabilidades']);
const CAMPOS = Object.fromEntries(Object.entries(FERRAMENTA).map(([tipo, nome]) => [tipo, new Set(Object.keys((DECLARACOES_CRIACAO.find(d => d.name === nome) || { parameters: { properties: {} } }).parameters.properties).filter(k => !CONTROLE.has(k)))]));
export const ehCriacaoColada = (texto) => { const m = /"formato"\s*:\s*"(tecnica-sexta|poder-sexta|item-sexta|combo-sexta|followup-sexta)"/.exec(String(texto || '')); return m ? Object.keys(FORMATOS).find(k => FORMATOS[k] === m[1]) : null; };
function lerSolto(bruto) {
    try { return JSON.parse(bruto); } catch (e) { /* tenta sem a vírgula sobrando */ }
    try { return JSON.parse(bruto.replace(/,(\s*[}\]])/g, '$1')); } catch (e) { return null; }
}
// Resposta colada → { ok, tipo, itens: [args] , deixados } ou { ok: false, erro }. Só entram os campos da ferramenta; quem valida é ela.
export function lerCriacaoColada(texto, tipoPadrao = 'magia') {
    const s = String(texto || '');
    if (s.length > LIMITE_COLADO) return { ok: false, erro: 'Essa resposta é grande demais. Cole só o JSON.' };
    if (/Responda SÓ com um JSON/.test(s)) return { ok: false, erro: 'Isso é a instrução, não a resposta. Cole ela na outra IA e traga aqui o que ela responder.' };
    let achouBloco = false;
    for (let pos = 0, i = 0; i < 20; i++) {
        const inicio = s.slice(pos).search(/[{[]/);
        if (inicio < 0) break;
        pos += inicio;
        const bruto = extrairJson(s.slice(pos));
        if (!bruto) { if (s[pos] === '{') break; pos += 1; continue; }
        achouBloco = true;
        const v = lerSolto(bruto);
        const lista = Array.isArray(v) ? v : v && typeof v === 'object' ? (['itens', 'tecnicas', 'magias', 'poderes', 'habilidades', 'armas', 'combos', 'followUps'].map(k => v[k]).find(Array.isArray) || (typeof v.nome === 'string' ? [v] : [])) : [];
        const validos = lista.map(x => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([k, val]) => !['nome', 'descricao', 'elemento', 'categoria', 'tipoMecanica', 'notasIA', 'tipo', 'armaTipo', 'raridade', 'quando', 'acao'].includes(k) || typeof val !== 'object')) : x)).filter(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.nome === 'string' && x.nome.trim());
        if (validos.length) {
            const tipo = (v && !Array.isArray(v) && Object.keys(FORMATOS).find(k => FORMATOS[k] === v.formato)) || tipoPadrao;
            const itens = validos.slice(0, MAX_COLADOS).map(x => Object.fromEntries(Object.entries(x).filter(([k, val]) => CAMPOS[tipo].has(k) && val !== null && val !== '' && !(Array.isArray(val) && !val.length))));
            return { ok: true, tipo, itens, deixados: validos.length - itens.length };
        }
        pos += bruto.length;
    }
    return { ok: false, erro: achouBloco ? 'O JSON veio com erro ou sem nenhuma criação com nome. Peça para a outra IA corrigir e mandar só o JSON.' : /[{[]/.test(s) ? 'O JSON veio cortado. Peça para a outra IA mandar de novo, inteiro.' : 'Não achei a criação nessa mensagem. Cole a resposta inteira da outra IA (o texto com { }).' };
}
export const nomeDoTipo = (tipo) => NOME_TIPO[tipo] || 'criação';
