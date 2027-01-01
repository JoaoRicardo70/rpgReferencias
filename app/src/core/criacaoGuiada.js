// ==========================================
// 🛠️ TÉCNICA E PODER SEM A IA — lógica pura. A pessoa diz o que quer ("crie uma técnica de fogo que queima, forte"), a Sexta-Feira
// lê as mecânicas do texto (core/mecanicasTexto.js), pergunta só o que faltou e monta o mesmo pedido da IA (propor_magia ou
// propor_habilidade, core/sextaFeiraCriacao.js): dados dentro do teto do elemento, custo padrão, estados e bônus da lista do app. Sai
// um cartão para conferir; nada é gravado aqui. Também lê a resposta colada de outra IA e ajusta um cartão aberto ("mais forte").
//
// O andamento vai na mensagem dela (msg.criacao = { tipo: 'magia' | 'poder', etapa, dados, feitas }), como no NPC (core/npcGuiado.js):
// só textos. `dados`: nome, alvo, pedido (a frase do começo) e a resposta de cada etapa.
// ==========================================
import { lerMecanicas, juntarMecanicas, elementoDaResposta, normal, FORCAS } from './mecanicasTexto.js';
import { getNivelLimiteDados, textoLimitesDados } from './limiteDados.js';
import { custoPadraoDaTecnica, faixaCustoDoElemento } from './custoPadrao.js';
import { DECLARACOES_CRIACAO, ELEMENTOS_CONHECIDOS } from './sextaFeiraCriacao.js';
import { IDS_CATEGORIA_PODER, CATEGORIAS_PODER } from './categoriasPoder.js';
import { ESTADOS, nomeDoEstado } from './condicoes.js';
import { extrairJson } from './importadorIA.js';
import { simplificar, acharPessoa } from './sextaLocal.js';

export const FORMATOS = { magia: 'tecnica-sexta', poder: 'poder-sexta' };
export const FERRAMENTA = { magia: 'propor_magia', poder: 'propor_habilidade' };
export const MAX_COLADOS = 10;
const LIMITE_COLADO = 80000;
const MAX_NOME = 80;
const PULAR = 'pular';
const OPCAO_INSTRUCAO = '📋 Instrução para outra IA';
const OPCAO_CRIAR_JA = '✅ Criar já';
const cortar = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

// ---------- começar ----------
const TIPOS_PEDIDO = [
    ['magia', /^(?:t[eé]cnicas?(?: elementa(?:l|is))?|magias?|jutsus?|ninjutsus?|feiti[cç]os?|golpes?|ataques?|respira[cç](?:[aã]o|[oõ]es)|kata)(?![\p{L}])/iu],
    ['poder', /^(?:poder(?:es)? ocular(?:es)?|habilidades?|poder(?:es)?|passivas?|formas?|transforma[cç](?:[aã]o|[oõ]es)|olhos?|dojutsu)(?![\p{L}])/iu],
];
const CATEGORIA_DO_PEDIDO = [['ocular', /\b(?:ocular(?:es)?|olhos?|dojutsu)\b/], ['forma', /\b(?:forma|transformacao)\b/], ['habilidade', /\b(?:habilidade|passiva)\b/], ['poder', /\bpoder\b/]];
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
    const tipo = TIPOS_PEDIDO.find(([, re]) => re.test(resto));
    if (!tipo) return null;
    const palavra = tipo[1].exec(resto)[0];
    resto = resto.slice(palavra.length).trim();
    const dados = {};
    // "... para o Bruno": quem recebe (o Mestre; jogador só cria para si, e a ferramenta recusa o resto).
    const para = /\s*\b(?:para|pra|pro)\s+(?:o |a )?(\p{Lu}[\p{L}\d' -]{1,60}?)\s*(?=[,.;]|$)/u.exec(resto);
    const pessoa = para && acharPessoa(nomes, para[1]);
    if (pessoa) { dados.alvo = pessoa; resto = resto.replace(para[0], ' ').trim(); }
    const achado = separarNome(resto);
    if (achado.nome) dados.nome = achado.nome;
    // O nome também conta como pista ("Punho de Fogo" é de Fogo; "Muralha de Gelo" é escudo), mas o que foi dito depois manda.
    const pedido = achado.resto.replace(/\s+/g, ' ').replace(/ +([,;.])/g, '$1').replace(/^[,;. ]+/, '').trim();
    if (pedido) dados.pedido = pedido.slice(0, 500);
    if (tipo[0] === 'poder') {
        const categoria = (CATEGORIA_DO_PEDIDO.find(([, re]) => re.test(normal(palavra))) || ['habilidade'])[0];
        dados.categoria = categoria;
        if (/passiva/i.test(palavra) || /^passiva/i.test(resto)) dados.funcao = 'reforco';
    }
    const criacao = { tipo: tipo[0], dados, feitas: '' };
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
    return r;
}

// ---------- andamento ----------
export function etapaSeguinte(criacao) {
    const { tipo, dados = {} } = criacao;
    const m = mecanicasDaCriacao(criacao);
    const falta = (k) => dados[k] === undefined;
    const fere = ['ataque', 'teste'].includes(m.funcao);
    if (tipo === 'magia' && falta('elemento') && !m.elemento) return 'elemento';
    if (falta('funcao') && !m.funcao) return 'funcao';
    if (falta('nome')) return 'nome';
    if (m.funcao !== 'reforco' && falta('forca') && !m.forca && !m.dados && m.percentual === undefined && m.valor === undefined) return 'forca';
    if (m.funcao === 'reforco' && falta('bonus') && !(m.bonus || []).length) return 'bonus';
    if (fere && falta('alcance') && m.alcance === undefined && m.area === undefined) return 'alcance';
    if (fere && falta('efeitos') && !(m.estados || []).length) return 'efeitos';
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

const NOME_TIPO = { magia: 'técnica', poder: 'poder' };
const rotulo = (criacao) => (criacao.tipo === 'magia' ? 'técnica' : criacao.dados.categoria === 'forma' ? 'Forma' : criacao.dados.categoria === 'poder' || criacao.dados.categoria === 'ocular' ? 'poder' : 'habilidade');
const artigo = (criacao) => (rotulo(criacao) === 'poder' ? 'o' : 'a');
const podeCriarJa = (criacao, m) => !!m.funcao && (criacao.tipo === 'poder' || !!m.elemento) && !(m.funcao === 'reforco' && !(m.bonus || []).length);

// A pergunta da etapa: { texto, fala?, opcoes }. Na primeira ela também diz o que já entendeu.
export function perguntaDaCriacao(criacao, { semResumo = false } = {}) {
    const m = mecanicasDaCriacao(criacao);
    const etapa = etapaSeguinte(criacao);
    const primeira = !criacao.feitas;
    const entendido = primeira && !semResumo ? resumoDoEntendido(criacao, m) : '';
    const fim = podeCriarJa(criacao, m) ? [OPCAO_CRIAR_JA] : [];
    const outra = primeira ? [OPCAO_INSTRUCAO] : [];
    const montar = (texto, opcoes, fala = texto) => ({ texto: [entendido, texto].filter(Boolean).join('\n\n'), fala, opcoes: [...opcoes, ...fim, ...outra] });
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
        case 'efeitos': return montar('Deixa algum estado em quem for atingido? Pode dizer os turnos (ex.: "queimado por 2 turnos").', ['Nenhum', ...estadosSugeridos(m.elemento).map(nomeDoEstado)]);
        case 'custo': return montar(m.funcao === 'reforco' ? 'Gasta energia? Ex.: "10% de aura por turno" ou "20% de mana".' : 'Quanto gasta ao usar? Ex.: "10% de mana".', ['Sem custo', '5% de mana', '10% de mana', ...(m.funcao === 'reforco' ? ['5% de aura por turno'] : ['20% de mana'])]);
        case 'descricao': return montar('Como é em cena? Conte com as suas palavras, ou deixa que eu escrevo.', ['Escreve você']);
        default: return { texto: '', opcoes: [] };
    }
}

const ROTULO_FUNCAO = { ataque: 'ataque', teste: 'ataque com teste de resistência', cura: 'cura', escudo: 'escudo', reforco: 'reforço' };
function textoDoBonus(b) {
    const nome = { poder_direto: 'Poder', todas_energias: 'redução de custo', vida: 'cura recebida', dano_dados: 'dano extra', reducao_dano: 'redução de dano', ca: 'CA' }[b.atributo] || b.atributo.replace(/_/g, ' ');
    if (b.dado) return `${nome} +${b.dado}`;
    if (b.atributo === 'poder_direto') return `${nome} x${b.valor}`;
    return `${nome} ${b.valor >= 0 ? '+' : ''}${b.valor}${['todas_energias', 'vida', 'reducao_dano'].includes(b.atributo) ? '%' : ''}`;
}
function resumoDoEntendido(criacao, m) {
    const partes = [
        m.elemento, ROTULO_FUNCAO[m.funcao], m.dados ? `${m.dados.qtd}d${m.dados.faces}` : m.forca ? { leve: 'leve', media: 'média', forte: 'forte', maxima: 'no máximo' }[m.forca] : '',
        m.percentual !== undefined ? `${m.percentual}%` : '', m.alcance !== undefined ? `alcance ${m.alcance}` : '', m.area ? `área ${m.area}` : '',
        ...(m.estados || []).map(e => `${nomeDoEstado(e.id)}${e.duracao ? ` por ${e.duracao} turno(s)` : ''}`), ...(m.bonus || []).map(textoDoBonus), m.custo !== undefined ? `custo ${m.custo}%` : '',
    ].filter(Boolean);
    const titulo = criacao.dados.nome ? `**${criacao.dados.nome}**` : `${artigo(criacao) === 'o' ? 'um' : 'uma'} ${rotulo(criacao)}`;
    return `🛠️ Certo: ${titulo}${partes.length ? ` (${partes.join(' · ')})` : ''}${criacao.dados.alvo ? ` para ${criacao.dados.alvo}` : ''}.`;
}

// Lê a resposta. Mesmo retorno do NPC: { criacao, aviso? } | { cancelado } | { instrucao, criacao } | { pronto: true, criacao }.
export function avancarCriacao(criacao, resposta) {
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
        return { criacao: nova(dados, feitas.join(',')) };
    }
    if (criacao.etapa === 'colar') {
        if (/^(?:perguntas|responder perguntas)$/.test(t)) return { criacao: nova(dados) };
        const lida = lerCriacaoColada(resposta, criacao.tipo);
        return lida.ok ? { colado: lida } : { criacao, aviso: lida.erro };
    }
    if (/^(?:instrucao(?: para outra ia)?|outra ia|copiar(?: instrucao)?)$/.test(t)) return { instrucao: true, criacao: { ...criacao, etapa: 'colar' } };
    const etapa = etapaSeguinte(criacao);
    const atuais = mecanicasDaCriacao(criacao);
    if (podeCriarJa(criacao, atuais) && /^(?:criar ja|cria ja|crie ja|pronto|termina|terminar|finaliza|finalizar)$/.test(t)) return { pronto: true, criacao };
    const feitas = [criacao.feitas, etapa].filter(Boolean).join(',');
    const pulou = /^(?:pular|pula|nao sei|tanto faz|nada)$/.test(t);
    const seguir = (valor, aviso) => {
        dados[etapa] = valor;
        const c = nova(dados, feitas);
        return c.etapa === 'pronto' ? { pronto: true, criacao: c } : { criacao: c, ...(aviso ? { aviso } : {}) };
    };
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
            return seguir(cortar(resposta, 400), (lido.avisos || []).join(' '));
        }
        case 'alcance':
            if (pulou) return seguir(PULAR);
            if (/^\d{1,4}$/.test(t)) return seguir(`alcance ${t}`);
            return lido.alcance !== undefined || lido.area !== undefined ? seguir(cortar(resposta, 120)) : { criacao, aviso: 'Diga em casas ou metros (ex.: "alcance 8" ou "12 metros").' };
        case 'efeitos':
            if (pulou || /^(?:nenhum|nenhuma|nao|sem(?: estado| efeito)?s?)$/.test(t)) return seguir('nenhum');
            return (lido.estados || []).length ? seguir(cortar(resposta, 300)) : { criacao, aviso: `Não conheço esse estado. Alguns que existem: ${['sangrando', 'queimado', 'paralisado', 'atordoado', 'lento', 'cego'].map(nomeDoEstado).join(', ')}.` };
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
// Respostas → { ferramenta, args, avisos }. `ficha`: a de quem recebe (régua dos dados de um poder).
export function argsDaCriacao(criacao, { ficha = null } = {}) {
    const { tipo, dados = {} } = criacao;
    const m = mecanicasDaCriacao(criacao);
    if (!m.funcao) m.funcao = 'ataque';
    const nome = cortar(dados.nome, MAX_NOME) || nomeInventado(criacao, m);
    const avisos = [...(m.avisos || [])];
    const escrita = dados.descricao && dados.descricao !== 'escrever' ? dados.descricao : '';
    const semMec = [...(m.semMecanica || []), ...((m.debuffs || []).length && !(tipo === 'poder' && ['ataque', 'teste'].includes(m.funcao)) ? ['diminuir a defesa ou o acerto do alvo (em Poder dá)'] : [])];
    if (semMec.length) avisos.push(`Ainda não tem mecânica aqui para ${semMec.join(', ')}: ficou escrito na descrição, para o Mestre resolver na mesa.`);
    const descricao = [escrita || escreverDescricao(nome, m, tipo), semMec.length ? `Na mesa: ${cortar(dados.pedido, 300) || semMec.join(', ')}.` : ''].filter(Boolean).join('\n\n');
    const base = { nome, descricao, ...(dados.alvo ? { alvo: dados.alvo } : {}), ...camposComuns(m) };
    const fere = ['ataque', 'teste'].includes(m.funcao);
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
        // 🔻 "o alvo perde 3 de resistência": debuff ao acertar (CA = Evasiva e Resistência).
        const debuffs = (m.debuffs || []).flatMap(b => (b.atributo === 'ca' ? ['evasiva', 'resistencia'] : [b.atributo]).map(atributo => ({ tipo: 'debuffAlvo', atributo, valor: b.valor, duracao: m.duracao || Number(DURACAO_PADRAO) })));
        if (debuffs.length) args.aoAcertar = debuffs.slice(0, 6);
    } else if (m.funcao === 'reforco') {
        const padraoMult = categoria === 'forma' ? 'mformas' : 'mgeral';
        args.efeitos = (m.bonus || []).slice(0, 12).map(b => ({ nome: cortar(textoDoBonus(b), 60), ...b, propriedade: b.propriedade === 'mult' ? padraoMult : b.propriedade }));
        if (custo > 0 && m.porTurno) args.custoPorTurno = [{ modo: 'percMax', valor: custo, energia }];
        else if (custo > 0) args.custoPercentual = custo;
    } else {
        args.suporte = suporteDe(m, custo, energia);
    }
    return { ferramenta: FERRAMENTA.poder, args, avisos };
}

// ---------- ajustar um cartão aberto ou algo da ficha ----------
const PASSO = { mais: 1.3, menos: 0.75 };
const MUDAR = /^(?:agora )?(?:muda|mude|mudar|troca|troque|coloca|coloque|bota|bote|poe|ponha|deixa|deixe|aumenta|aumente|diminui|diminua|reduz|reduza|tira|tire|remove|remova|adiciona|adicione|acrescenta|faz|faca|sem|com|mais|menos|dano|alcance|area|em area|corpo a corpo|custo|nome|descricao|\d{1,3}d\d{1,4})\b|^(?:[+-] ?\d|(?:acerto|evasiva|esquiva|resistencia|ca|poder|vantagem) (?:[+-]|x) ?\d)/;
const OUTRO_ASSUNTO = /^com sono$|\b(?:mapa|clima|cena|feed|ficha|musica|volume|de mim|em mim|comigo|minha vida|meu personagem)\b/;
const OUTRA_CRIACAO = /\b(?:uma?|outr[oa]|nov[oa]) (?:nov[oa] )?(?:tecnica|magia|jutsu|feitico|golpe|ataque|poder|habilidade|forma|npc|item|arma)\b/; // "faz uma técnica de gelo" não é ajuste
// Botões que fazem sentido para o cartão que acabou de sair.
export function ajustesRapidos(tipo, objeto) {
    const o = objeto || {};
    const fere = (Number(tipo === 'magia' ? o.dadosExtraQtd : o.dadosQtd) || 0) > 0;
    const temNumero = fere || !!(o.suporte && (o.suporte.cura || o.suporte.escudo)) || listaDe(o.efeitos).length > 0;
    return [...(temNumero ? ['Mais forte', 'Mais fraca'] : []), ...(fere ? ['Mais alcance', Number(tipo === 'magia' ? o.areaQuad : o.area) > 0 ? 'Sem área' : 'Em área'] : [])];
}

// "mais forte", "alcance 10", "adiciona queimado por 2 turnos", "muda o nome para X" → args do que muda (sem `editar`), ou null se não é
// um ajuste. `tipo`: 'magia' | 'poder'; `objeto`: como está hoje. { aviso } = entendeu, mas não dá.
export function lerAjuste(texto, tipo, objeto) {
    const original = String(texto || '').trim();
    if (!objeto || !FERRAMENTA[tipo] || !original || original.length > 400 || /\?\s*$/.test(original)) return null;
    const t = normal(original).replace(/[.!]+$/, '').replace(/^(?:sexta(?:[- ]feira)?|bb)[, ]+/, '');
    if (!MUDAR.test(t) || OUTRA_CRIACAO.test(t) || OUTRO_ASSUNTO.test(t)) return null;
    const nome = /^(?:agora )?(?:muda|mude|troca|troque|coloca|coloque|bota|bote|p[oõ]e)?\s*(?:o\s+)?nome\s*(?:para|pra|por|:|é|de)?\s+["“]?(.+?)["”]?[.!]*$/iu.exec(original.replace(/^(?:sexta(?:[- ]feira)?|bb)[, ]+/i, ''));
    if (nome) return { args: { nome: cortar(nome[1], MAX_NOME) } };
    const desc = /^(?:agora )?(?:muda|mude|troca|troque|coloca|coloque)?\s*(?:a\s+)?descri[cç][aã]o\s*(?:para|pra|por|:)?\s+(.+)$/isu.exec(original);
    if (desc) return { args: { descricao: desc[1].trim().slice(0, 2000) } };
    const magia = tipo === 'magia';
    const [kQtd, kFaces, kAlc, kArea, kCusto] = magia ? ['dadosExtraQtd', 'dadosExtraFaces', 'alcanceQuad', 'areaQuad', 'custoValor'] : ['dadosQtd', 'dadosFaces', 'alcance', 'area', 'custoPercentual'];
    const atual = (k) => Number(objeto[k]) || 0;
    const args = {};
    // "troca 4d10 por 6d10": vale o segundo.
    const m = lerMecanicas(t.replace(/^(?:troca|troque|muda|mude|substitui|substitua) (?:os? |de )?\d{1,3} ?d ?\d{1,4} (?:por|para|pra) /, 'dano '));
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
        } else if (!magia && listaDe(objeto.efeitos).length) {
            args.efeitos = listaDe(objeto.efeitos).map((e) => {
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
            const hoje = [...listaDe(objeto.efeitos), ...listaDe(suporte && suporte.buffs)];
            m.bonus = m.bonus.map((b) => {
                const tem = b.dado || b.atributo === 'poder_direto' ? null : hoje.find(e => e.atributo === b.atributo && e.propriedade === b.propriedade);
                return tem ? { ...b, valor: (Number(tem.valor) || 0) + sinal * Math.abs(b.valor) } : b;
            });
        }
        if (magia) {
            const buffs = m.bonus.filter(b => b.atributo !== 'poder_direto');
            if (!buffs.length) return { aviso: 'Multiplicador de Poder só existe em Poder ou Forma, não em técnica.' };
            const base = suporte || suporteDe({ funcao: 'reforco' }, atual(kCusto));
            args.suporte = { ...base, buffs: [...listaDe(base.buffs).filter(b => !buffs.some(n => n.atributo === b.atributo && n.propriedade === b.propriedade)), ...buffs] };
        } else {
            const padraoMult = objeto.categoria === 'forma' ? 'mformas' : 'mgeral';
            const novos = m.bonus.map(b => ({ nome: cortar(textoDoBonus(b), 60), ...b, propriedade: b.propriedade === 'mult' ? padraoMult : b.propriedade }));
            args.efeitos = [...listaDe(objeto.efeitos).filter(e => !novos.some(n => n.atributo === e.atributo && n.propriedade === e.propriedade)), ...novos];
        }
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
    if (!magia && m.verdadeiro) args.danoVerdadeiro = true;
    if (!magia && m.recarga) args.recargaTurnos = String(m.recarga);
    if (!magia && m.usosMax) { args.usosMax = m.usosMax; args.usosPor = m.usosPor; }
    if (m.elemento && (/\belemento\b/.test(t) || /^(?:agora )?(?:muda|mude|troca|troque|passa|faz|deixa)(?: ela| ele| a tecnica| o poder)? (?:para|pra|de) \S+(?: verdadeir[oa])?$/.test(t)) && m.elemento !== objeto.elemento) { args.elemento = m.elemento; if (!magia) args.vertente = 'Elemental'; }
    return Object.keys(args).length ? { args } : null;
}

// O cartão aberto que dá para ajustar (técnica ou poder), se ainda é o assunto: nas últimas respostas dela.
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
    const todos = [['magia', ficha.ataquesElementais], ['poder', ficha.poderes]].flatMap(([tipo, l]) => listaDe(l).filter(i => normal(i.nome).length >= 4).map(item => ({ tipo, item, n: normal(item.nome) })));
    const achado = todos.filter(x => new RegExp(`(^|[^a-z0-9])${x.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(t)).sort((a, b) => b.n.length - a.n.length)[0];
    if (!achado) return null;
    const pos = t.indexOf(achado.n);
    const resto = `${t.slice(0, pos).replace(/\b(?:d[aeo]|[ao]|na|no|minha|meu|tecnica|poder|habilidade|magia|forma) *$/g, '').replace(/\b(?:d[aeo]|[ao]|na|no|minha|meu|tecnica|poder|habilidade|magia|forma) *$/g, '')} ${t.slice(pos + achado.n.length)}`.replace(/\s+/g, ' ').trim();
    return { tipo: achado.tipo, item: achado.item, texto: resto };
}

// ---------- outra IA ----------
const IDS_ESTADOS = () => ESTADOS.map(e => e.id).join(', ');
export function montarPromptCriacao({ tipo = 'magia', dados = {} } = {}) {
    const m = mecanicasDaCriacao({ tipo, dados });
    const pedido = [dados.nome ? `chamad${tipo === 'magia' ? 'a' : 'o'} "${dados.nome}"` : '', m.elemento ? `de ${m.elemento}` : '', dados.pedido ? `com esta ideia: ${dados.pedido}` : ''].filter(Boolean).join(', ');
    const comum = `Se for de um personagem ou obra conhecida, seja fiel; se não, invente com coerência. Escreva em português do Brasil. Pode criar mais de uma se fizer sentido para a ideia (até ${MAX_COLADOS}).

Responda SÓ com um JSON, sem nada antes ou depois, neste formato:`;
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
    ${suporte}
  }]
}

Regras:
- Elementos que existem: ${ELEMENTOS_CONHECIDOS.join(', ')}.
- Dano máximo dos dados (quantidade x faces) por nível: ${textoLimitesDados()}. Técnica leve usa perto de 25% do limite; a mais forte, o limite.
- NÃO mande custo: o meu sistema calcula pela força. Alcance e área em casas de 1,5 m.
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
    ${suporte}
  }]
}

Regras:
- "uso": "ligar" = bônus enquanto ligado ("efeitos"); "ataque" = um golpe (dados e custo). Forma é sempre "ligar".
- NÃO existe multiplicador de dano, de Vida nem de Status. Multiplicador é só de Poder: { "atributo": "poder_direto", "propriedade": "mbase | mgeral | mformas | mabs | munico", "valor": 10 } (10 = x10). Em Forma use "mformas".
- Custo em % da energia (5 a 30 é comum). Alcance e área em casas de 1,5 m. Tire os campos que não usar.
- Estados que existem (use o id): ${IDS_ESTADOS()}.
- O que não couber nestes campos, escreva em "notasIA".`;
}

const CONTROLE = new Set(['alvo', 'substitui', 'editar', 'removerHabilidades']);
const CAMPOS = Object.fromEntries(Object.entries(FERRAMENTA).map(([tipo, nome]) => [tipo, new Set(Object.keys((DECLARACOES_CRIACAO.find(d => d.name === nome) || { parameters: { properties: {} } }).parameters.properties).filter(k => !CONTROLE.has(k)))]));
export const ehCriacaoColada = (texto) => { const m = /"formato"\s*:\s*"(tecnica-sexta|poder-sexta)"/.exec(String(texto || '')); return m ? Object.keys(FORMATOS).find(k => FORMATOS[k] === m[1]) : null; };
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
        const lista = Array.isArray(v) ? v : v && typeof v === 'object' ? (['itens', 'tecnicas', 'magias', 'poderes', 'habilidades'].map(k => v[k]).find(Array.isArray) || (typeof v.nome === 'string' ? [v] : [])) : [];
        const validos = lista.map(x => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([k, val]) => !['nome', 'descricao', 'elemento', 'categoria', 'tipoMecanica', 'notasIA'].includes(k) || typeof val !== 'object')) : x)).filter(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.nome === 'string' && x.nome.trim());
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
