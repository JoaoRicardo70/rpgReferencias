// ==========================================
// 👹 NPC SEM A IA — lógica pura. Duas saídas quando a Sexta-Feira não pode usar a IA (sem chave, "Só local" ou a IA não atendeu):
//   1. 📝 Perguntas: ela pergunta uma coisa por vez (ameaça, elementos, raça e classe, técnicas, arma, história) e monta a ficha.
//   2. 📋 Instrução: um texto pronto para colar em qualquer outra IA (que conhece o personagem); a resposta volta colada no chat.
// Nos dois casos sai o mesmo pedido da IA (propor_npc, core/sextaFeiraCriacao.js): números calibrados pelo grupo e um cartão que o
// Mestre confere antes de criar. Nada é gravado aqui.
//
// O andamento vai junto da mensagem da Sexta (msg.criacao = { tipo: 'npc', etapa, dados }), só com textos: sobrevive a fechar o
// app e não depende de memória solta. `dados`: nome, modo, ameaca, elementos, identidade, tecnicas, arma, historia.
// ==========================================
import { AMEACAS_NPC, IDS_AMEACAS_NPC, AMEACA_PADRAO, MAX_LISTA_NPC, MAX_NOME_NPC, ameacaDoNpc } from './npcSexta.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { getNivelLimiteDados, textoLimitesDados } from './limiteDados.js';
import { TIPOS_ARMA } from './requisitosHabilidade.js';
import { CATEGORIAS_PODER } from './categoriasPoder.js';
import { extrairJson } from './importadorIA.js';
import { simplificar } from './sextaLocal.js';
import { dadoPadrao, textoDadoPadrao } from './danoRaridade.js';

export const FORMATO_NPC = 'npc-sexta';
export const LIMITE_COLADO = 60000;
const ETAPAS = ['nome', 'modo', 'ameaca', 'elementos', 'identidade', 'tecnicas', 'arma', 'historia'];
const PULAR = 'pular';
const OPCAO_PERGUNTAS = '📝 Perguntas';
const OPCAO_INSTRUCAO = '📋 Instrução para outra IA';
const OPCAO_CRIAR_JA = '✅ Criar já';
const PALAVRAS_AMEACA = { lacaio: 'lacaio', capanga: 'lacaio', bucha: 'lacaio', fraco: 'lacaio', comum: 'comum', normal: 'comum', forte: 'forte', elite: 'elite', chefe: 'chefe', boss: 'chefe', chefao: 'chefe', calamidade: 'calamidade' };
// Quanto do teto de dados do elemento, quantas técnicas por elemento e a raridade da arma (o dado é o padrão dela), por ameaça.
const POR_AMEACA = {
    lacaio: { teto: 0.3, tecnicas: 1, arma: 'comum' }, comum: { teto: 0.45, tecnicas: 1, arma: 'comum' },
    forte: { teto: 0.6, tecnicas: 2, arma: 'rara' }, elite: { teto: 0.75, tecnicas: 2, arma: 'avançada' },
    chefe: { teto: 0.9, tecnicas: 3, arma: 'lendaria' }, calamidade: { teto: 1, tecnicas: 3, arma: 'lendaria' },
};
const TETO_SEM_LIMITE = 50; // elemento sem teto próprio (ex.: Cinético): o dos Básicos

const cortar = (t, max) => String(t ?? '').trim().slice(0, max);
const separar = (t) => String(t || '').split(/\s*(?:,|;|\n|\/|\s+e\s+)\s*/i).map(x => x.trim()).filter(Boolean);

// "gelo" → "Gelo" · "fogo verdadeiro" → "Fogo Verdadeiro" · desconhecido → null.
export function acharElemento(texto) {
    const t = simplificar(texto).replace(/^(?:elemento|de|do|da) /, '');
    const verdadeiro = / verdadeir[oa]$/.test(t);
    const base = ELEMENTOS_SISTEMA.find(e => simplificar(e.nome) === t.replace(/ verdadeir[oa]$/, ''));
    if (!base) return null;
    if (!verdadeiro) return base.nome;
    return getNivelLimiteDados(`${base.nome} Verdadeiro`) ? `${base.nome} Verdadeiro` : base.nome;
}
const listaDeElementos = (texto) => {
    const partes = separar(texto);
    const nomes = partes.map(acharElemento);
    return { nomes: [...new Set(nomes.filter(Boolean))], desconhecidos: partes.filter((_, i) => !nomes[i]) };
};
const acharAmeaca = (texto) => simplificar(texto).split(/[^a-z]+/).map(p => PALAVRAS_AMEACA[p]).find(Boolean) || null;

// ---------- começar ----------
const TIPO_NPC = /^(?:ficha (?:de|do|da|para) (?:um |uma )?)?(npc|inimigo|inimiga|vil[aã]o?|vil[ãa]|monstro|criatura|chefe|chef[aã]o|boss|capanga|lacaio|personagem)(?![\p{L}])\s*/iu;
const OUTRA_COISA = /^(?:poder(?:es)?|habilidades?|t[eé]cnicas?|magia|item|itens|arma|espada|combo|follow|forma|passiva|hist[oó]ria|texto|cena|mapa|tier|lista|resumo|regra|miss[aã]o|nome|frase|piada|plano|estrat|isso|isto|algo|algum|outr[oa]|mais|meu|minha|tudo|qualquer|coragem|conta|ficha)(?![\p{L}])/iu;

// "crie um npc chefe chamado Shoto Todoroki de gelo e fogo" → { tipo, dados } já com o que deu para entender; null se não é NPC.
// Sem dizer "npc" só vale quando não há IA (`semIA`) e o resto tem jeito de nome ("crie Shoto Todoroki").
export function comecarNpc(texto, { semIA = false } = {}) {
    const original = String(texto || '').trim();
    if (!original || original.length > 200 || /[\n{]/.test(original)) return null;
    const querSemIA = /\bsem (?:a )?ia\b/i.test(original);
    if (!semIA && !querSemIA) return null;
    const limpo = original.replace(/\bsem (?:a )?ia\b/gi, ' ').replace(/^(?:sexta(?:[- ]feira)?|bb(?:[- ]chan)?)[,:!]?\s+/i, '').replace(/[?!.]+$/, '').replace(/\s*,?\s*(?:por favor|pfv)$/i, '').replace(/\s+/g, ' ').trim();
    const m = /^(?:(?:eu )?(?:quero|queria|preciso|vamos|pode|consegue) )?(?:cri(?:e|a|ar)|mont(?:e|a|ar)|faz(?:er)?|faça|ger(?:e|a|ar)|invent(?:e|a|ar)) (?:pra mim |para mim )?(um |uma |o |a )?(?:novo |nova )?(.+)$/iu.exec(limpo);
    if (!m) return null;
    let resto = m[2].trim();
    const tipo = TIPO_NPC.exec(`${resto} `);
    // Sem dizer "npc": só "crie Fulano" ("cria" pede nome com maiúscula). "faz chover", "gera iniciativa" e "crie uma história" não são NPC.
    const soNome = /^(?:(?:eu )?(?:quero|queria|preciso|vamos|pode|consegue) )?cri(?:e|ar) /i.test(limpo) || (/^cria /i.test(limpo) && /^\p{Lu}/u.test(resto));
    if (!tipo && (!soNome || m[1] || /\d/.test(resto) || OUTRA_COISA.test(resto) || resto.split(' ').length > 8)) return null;
    const dados = {};
    if (tipo) {
        const a = acharAmeaca(tipo[1]);
        if (a) dados.ameaca = a;
        resto = resto.slice(tipo[0].trimEnd().length).trim();
    }
    // Elementos no fim: "... de gelo e fogo" (só se TODOS forem elementos do sistema).
    const el = /^(.*?)\s*(?:\bde|\bcom|\busando)\s+(?:elementos? )?([^,]+(?:,[^,]+)*)$/iu.exec(resto);
    if (el) {
        const { nomes, desconhecidos } = listaDeElementos(el[2]);
        // "Homem de Gelo" (um só, com maiúscula) é parte do nome; "Dio de trevas" e "Shoto de Gelo e Fogo" são elementos.
        const soAmeaca = !!PALAVRAS_AMEACA[simplificar(el[1]).replace(/^(?:nivel|ameaca) /, '')]; // "elite de Gelo"
        const doNome = nomes.length === 1 && /^\p{Lu}/u.test(el[2]) && !!el[1].trim() && !soAmeaca;
        if (nomes.length && !desconhecidos.length && !doNome) { dados.elementos = nomes.join(', '); resto = el[1].trim(); }
    }
    // Ameaça antes do nome: "elite chamado X", "nível chefe X".
    const am = /^(?:(?:de |do )?(?:n[ií]vel|amea[cç]a) )?([\p{L}]+)(?:\s+|$)/iu.exec(resto);
    if (tipo && am && PALAVRAS_AMEACA[simplificar(am[1])]) { dados.ameaca = PALAVRAS_AMEACA[simplificar(am[1])]; resto = resto.slice(am[0].length).trim(); }
    const nome = cortar(resto.replace(/^(?:chamad[oa]|de nome|com o nome(?: de)?|nome|que se chama|:)\s*/iu, ''), MAX_NOME_NPC);
    if (nome) dados.nome = nome;
    return { tipo: 'npc', etapa: 'nome', dados };
}

// ---------- andamento ----------
const etapaSeguinte = (dados) => ETAPAS.find(e => !dados[e]) || 'pronto';
// Criação em andamento (NPC ou as de core/criacaoGuiada.js): a da última mensagem da Sexta (recados no meio não contam).
export function criacaoPendente(historico) {
    const lista = Array.isArray(historico) ? historico : [];
    for (let i = lista.length - 1; i >= 0; i--) {
        const m = lista[i];
        if (!m || m.tipo === 'recado') continue;
        return m.role === 'ai' && m.criacao && ['npc', 'magia', 'poder', 'item', 'combo', 'followup'].includes(m.criacao.tipo) && m.criacao.etapa ? { ...m.criacao, dados: { ...(m.criacao.dados || {}) } } : null;
    }
    return null;
}

// 👹 "mais forte", "mais fraco", "ameaça elite" no cartão de NPC que ela montou sem a IA (msg.npcArgs): a mesma ficha em outro nível.
// → { args, substitui } | { aviso } | null.
export function ajusteDoNpc(texto, historico) {
    const t = simplificar(texto);
    const pedido = /^(?:(?:deixa|deixe|faz|quero) (?:ele |ela |o npc )?)?mais (forte|poderos[oa]|frac[oa]|leve)$|^(?:(?:muda|mude|troca|troque|coloca) )?(?:a )?ameaca (?:para |pra |de )?(.+)$/.exec(t);
    if (!pedido) return null;
    const ultima = [...(Array.isArray(historico) ? historico : [])].reverse().find(m => m && m.role === 'ai' && m.tipo !== 'recado');
    const cartao = ultima && ultima.npcArgs && (ultima.propostas || []).find(p => p && p.tipo === 'npc' && p.estado === 'nova');
    if (!cartao) return null;
    const ids = AMEACAS_NPC.map(a => a.id);
    const hoje = ids.indexOf(ultima.npcArgs.ameaca);
    const nova = pedido[2] ? ids.indexOf(PALAVRAS_AMEACA[pedido[2]]) : hoje + (/^(?:forte|poderos)/.test(pedido[1]) ? 1 : -1);
    if (pedido[2] && nova < 0) return { aviso: `As ameaças são: ${AMEACAS_NPC.map(a => a.rotulo).join(', ')}.` };
    if (nova < 0 || nova >= ids.length) return { aviso: `**${ultima.npcArgs.nome}** já está na ${nova < 0 ? 'menor' : 'maior'} ameaça.` };
    return { args: { ...ultima.npcArgs, ameaca: ids[nova] }, substitui: cartao.id };
}

// A pergunta da etapa: { texto, fala, opcoes }.
export function perguntaDoNpc(criacao) {
    const d = criacao.dados || {};
    const nome = d.nome || 'esse NPC';
    const fim = d.ameaca ? [OPCAO_CRIAR_JA] : [];
    switch (etapaSeguinte(d)) {
        case 'nome': return { texto: 'Qual o nome do NPC?', opcoes: [] };
        case 'modo': return {
            texto: `**${nome}**, certo. Sem a IA eu não sei quem é, então tem dois caminhos:\n- **Perguntas:** você me conta o básico e eu monto a ficha.\n- **Instrução para outra IA:** você cola um texto pronto em qualquer IA que conheça o personagem e me traz a resposta.`,
            fala: `${nome}. Quer responder perguntas ou levar a instrução para outra IA?`, opcoes: [OPCAO_PERGUNTAS, OPCAO_INSTRUCAO],
        };
        case 'ameaca': return { texto: 'Qual a ameaça? Os números saem da média do grupo vezes o nível. (Dá para dizer "voltar" ou "cancelar" quando quiser.)', opcoes: AMEACAS_NPC.map(a => a.rotulo) };
        case 'elementos': return { texto: 'Quais elementos ele usa? Pode ser mais de um, separado por vírgula.', opcoes: ['Nenhum', 'Fogo', 'Água', 'Raio', 'Gelo', 'Trevas', 'Luz', ...fim] };
        case 'identidade': return { texto: 'Raça e classe? Ex.: "Humano, Espadachim".', opcoes: ['Pular', ...fim] };
        case 'tecnicas': return { texto: 'Nomes das técnicas, separados por vírgula? Ou deixa que eu invento umas simples, com dados dentro do limite do elemento.', opcoes: ['Inventa você', 'Nenhuma', ...fim] };
        case 'arma': return { texto: 'Ele usa arma?', opcoes: ['Desarmado', 'Espada', 'Arco', 'Lança', 'Adaga', 'Cajado', ...fim] };
        case 'historia': return { texto: 'Por último: conta um pouco da história ou do jeito dele, com as suas palavras.', opcoes: ['Pular'] };
        default: return { texto: '', opcoes: [] };
    }
}

// Lê a resposta da pessoa. Devolve { criacao } (segue), { criacao, aviso } (não entendi, a mesma pergunta), { cancelado },
// { instrucao, criacao } (mostrar o texto para copiar) ou { pronto: args de propor_npc }.
export function avancarNpc(criacao, resposta) {
    const t = simplificar(resposta).replace(/^[^a-z0-9]+/, '');
    const dados = { ...(criacao.dados || {}) };
    if (/^(?:cancela|cancelar|cancele|deixa pra la|deixa para la|esquece|esqueca|para|parar|sair|desisto)$/.test(t)) return { cancelado: true };
    if (/^(?:volta|voltar|volte|anterior)$/.test(t)) {
        // Só o que foi RESPONDIDO (o que veio no pedido, como "crie um chefe X", fica).
        const feitas = String(criacao.feitas || '').split(',').filter(Boolean);
        const ultima = feitas.pop();
        if (!ultima) return { criacao, aviso: 'Já estamos no começo.' };
        delete dados[ultima];
        return { criacao: { ...criacao, etapa: etapaSeguinte(dados), dados, feitas: feitas.join(',') } };
    }
    if (criacao.etapa === 'colar') {
        if (/^(?:perguntas|responder perguntas)$/.test(t)) { const novos = { ...dados, modo: 'perguntas' }; return { criacao: { ...criacao, etapa: etapaSeguinte(novos), dados: novos } }; }
        const lida = lerNpcColado(resposta, dados.nome);
        return lida.ok ? { pronto: lida.args } : { criacao, aviso: lida.erro };
    }
    const etapa = etapaSeguinte(dados);
    if (dados.ameaca && etapa !== 'nome' && /^(?:criar ja|cria ja|crie ja|pronto|termina|terminar|finaliza|finalizar)$/.test(t)) return { pronto: argsDoNpc(dados) };
    const feitas = [criacao.feitas, etapa].filter(Boolean).join(','); // texto: sobrevive ao banco (lista vazia some)
    const pulou = /^(?:pular|pula|nao sei|tanto faz|nada)$/.test(t);
    const seguir = (valor) => {
        dados[etapa] = valor;
        const proxima = etapaSeguinte(dados);
        return proxima === 'pronto' ? { pronto: argsDoNpc(dados) } : { criacao: { ...criacao, etapa: proxima, dados, feitas } };
    };
    switch (etapa) {
        case 'nome': {
            const nome = cortar(String(resposta || '').replace(/\s+/g, ' '), MAX_NOME_NPC);
            return nome && !pulou ? seguir(nome) : { criacao, aviso: 'Preciso de um nome para a ficha.' };
        }
        case 'modo':
            if (/instru|outra ia|copiar/.test(t)) return { instrucao: true, criacao: { ...criacao, etapa: 'colar', dados: { ...dados, modo: 'instrucao' }, feitas } };
            if (/pergunt|guiad|voce|responder/.test(t)) return seguir('perguntas');
            return { criacao, aviso: 'Escolha um dos dois: perguntas ou instrução.' };
        case 'ameaca': {
            const a = acharAmeaca(resposta) || (pulou ? AMEACA_PADRAO : null);
            return a ? seguir(a) : { criacao, aviso: `Não conheço essa ameaça. Use ${AMEACAS_NPC.map(x => x.rotulo).join(', ')}.` };
        }
        case 'elementos': {
            if (pulou || /^(?:nenhum|sem elemento|nao|nao tem)$/.test(t)) return seguir('nenhum');
            const { nomes, desconhecidos } = listaDeElementos(resposta);
            if (!nomes.length) return { criacao, aviso: `"${cortar(resposta, 40)}" não é um elemento do sistema.` };
            const r = seguir(nomes.join(', '));
            return desconhecidos.length ? { ...r, aviso: `Deixei de fora o que não é elemento do sistema: ${desconhecidos.join(', ').slice(0, 80)}.` } : r;
        }
        case 'identidade': return seguir(pulou ? PULAR : cortar(resposta, 160));
        case 'tecnicas':
            if (/^(?:nenhuma|sem tecnicas?|nao)$/.test(t)) return seguir('nenhuma');
            return seguir(pulou || /^(?:inventa|invente|voce|gera|gere|pode inventar)/.test(t) ? 'inventar' : cortar(resposta, 500));
        case 'arma': {
            if (pulou || /^(?:desarmad[oa]|nenhuma|nao|sem arma)$/.test(t)) return seguir('nenhuma');
            const tipo = TIPOS_ARMA.find(x => ` ${t} `.includes(` ${simplificar(x.id)} `));
            const nome = cortar(String(resposta).replace(/\|/g, ' '), 60);
            return seguir(tipo ? `${tipo.id}|${t === simplificar(tipo.id) ? '' : nome}` : `|${nome}`); // "Espada Flamejante" guarda o nome também
        }
        case 'historia': return seguir(pulou ? PULAR : cortar(resposta, 2500));
        default: return { pronto: argsDoNpc(dados) };
    }
}

// ---------- montar ----------
const MODELOS_TECNICA = [
    { nome: 'Golpe de', alcanceQuad: 1, areaQuad: 0 }, { nome: 'Rajada de', alcanceQuad: 8, areaQuad: 0 }, { nome: 'Explosão de', alcanceQuad: 6, areaQuad: 2 },
];
// Dados dentro do teto do elemento, na fração da ameaça: sempre d10.
function dadosDaTecnica(elemento, ameaca) {
    const limite = (getNivelLimiteDados(elemento) || {}).limite || TETO_SEM_LIMITE;
    return { dadosExtraQtd: Math.max(1, Math.floor((limite * POR_AMEACA[ameaca].teto) / 10)), dadosExtraFaces: 10 };
}

// Respostas → args de propor_npc.
export function argsDoNpc(dados) {
    const d = dados || {};
    const ameaca = IDS_AMEACAS_NPC.includes(d.ameaca) ? d.ameaca : AMEACA_PADRAO;
    const cfg = POR_AMEACA[ameaca];
    const elementos = d.elementos && d.elementos !== 'nenhum' ? listaDeElementos(d.elementos).nomes : [];
    const args = { nome: cortar(d.nome, MAX_NOME_NPC), ameaca };
    if (elementos.length) args.elemento = elementos[0];
    if (d.identidade && d.identidade !== PULAR) {
        const [raca, classe] = d.identidade.split(/\s*[,;/]\s*/);
        if (raca) args.raca = raca;
        if (classe) args.classe = classe;
    }
    if (d.historia && d.historia !== PULAR) args.historia = d.historia;
    const escritas = d.tecnicas && !['inventar', 'nenhuma'].includes(d.tecnicas) ? String(d.tecnicas).split(/\s*[,;\n]\s*/).filter(Boolean) : [];
    if (escritas.length) {
        args.magias = escritas.slice(0, MAX_LISTA_NPC).map((bruto, i) => {
            const p = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(bruto);
            const nome = cortar(p ? p[1] : bruto, 120);
            // O elemento entre parênteses, o que aparece no nome ("Muro de Gelo") ou um dos dele, em rodízio.
            const noNome = elementos.find(e => simplificar(nome).split(' ').includes(simplificar(e).split(' ')[0]));
            const elemento = (p && acharElemento(p[2])) || noNome || (elementos.length ? elementos[i % elementos.length] : 'Cinético');
            return { nome, elemento, tipoMecanica: 'ataque', alcanceQuad: 6, ...dadosDaTecnica(elemento, ameaca) };
        });
    } else if (d.tecnicas !== 'nenhuma' && elementos.length) {
        args.magias = elementos.flatMap(e => MODELOS_TECNICA.slice(0, cfg.tecnicas).map(({ nome, ...m }) => ({ nome: `${nome} ${e}`, elemento: e, tipoMecanica: 'ataque', ...m, ...dadosDaTecnica(e, ameaca) }))).slice(0, MAX_LISTA_NPC);
    }
    if (d.arma && d.arma !== 'nenhuma') {
        const [id, nomeArma] = String(d.arma).split('|');
        const tipo = TIPOS_ARMA.find(t => t.id === id);
        const raridade = cfg.arma;
        const { qtd: dadosQtd, faces: dadosFaces } = dadoPadrao(raridade);
        args.itens = [{ nome: nomeArma || `${(tipo && tipo.id.charAt(0).toUpperCase() + tipo.id.slice(1)) || 'Arma'} de ${args.nome}`, tipo: 'arma', ...(tipo ? { armaTipo: tipo.id } : {}), raridade, dadosQtd, dadosFaces }];
    }
    return args;
}

// ---------- instrução para outra IA ----------
export function montarPromptNpc(dados = {}) {
    const d = dados || {};
    const ja = [d.ameaca ? `Ameaça: ${d.ameaca} (não mude).` : '', d.elementos && d.elementos !== 'nenhum' ? `Elementos: ${d.elementos}.` : ''].filter(Boolean).join(' ');
    return `Crie a ficha de um NPC para o meu RPG de anime: **${cortar(d.nome, MAX_NOME_NPC) || '(escreva o nome aqui)'}**. ${ja}
Se for um personagem conhecido, seja fiel a ele (poderes, personalidade, aparência); se não, invente com coerência. Escreva em português do Brasil.

Responda SÓ com um JSON, sem nada antes ou depois, neste formato:
{
  "formato": "${FORMATO_NPC}",
  "nome": "até ${MAX_NOME_NPC} caracteres",
  "ameaca": "${IDS_AMEACAS_NPC.join(' | ')}",
  "raca": "", "classe": "", "afiliacao": "", "apelido": "", "idade": "", "fisico": "", "alinhamento": "",
  "aparencia": "2 a 4 frases", "historia": "1 a 3 parágrafos curtos, com motivação e ganchos",
  "elemento": "elemento principal (ou vazio)",
  "magias": [{ "nome": "", "elemento": "", "descricao": "o que faz", "tipoMecanica": "ataque", "dadosExtraQtd": 3, "dadosExtraFaces": 10, "alcanceQuad": 6, "areaQuad": 0 }],
  "poderes": [{ "nome": "", "categoria": "${CATEGORIAS_PODER.map(c => c.id).join(' | ')}", "descricao": "o que faz", "dadosQtd": 0, "dadosFaces": 10, "custoPercentual": 10, "tipoAcao": "acao | bonus | reacao | movimento | livre" }],
  "itens": [{ "nome": "", "tipo": "arma | armadura | artefato", "armaTipo": "${TIPOS_ARMA.map(t => t.id).join(' | ')}", "raridade": "comum | rara | avançada | lendaria", "dadosQtd": 50, "dadosFaces": 4 }]
}

Regras:
- No máximo ${MAX_LISTA_NPC} técnicas ("magias"), ${MAX_LISTA_NPC} poderes e ${MAX_LISTA_NPC} itens.
- "magias" são golpes de um elemento; "poderes" são formas, passivas e habilidades sem elemento.
- Elementos que existem: ${ELEMENTOS_SISTEMA.map(e => e.nome).join(', ')}.
- Dano máximo só dos dados (quantidade x faces) por elemento: ${textoLimitesDados()}. Lacaio usa perto de 30% do limite, chefe perto de 90%.
- Dano padrão das armas por raridade: comum ${textoDadoPadrao('comum')}, rara ${textoDadoPadrao('rara')}, avançada ${textoDadoPadrao('avançada')}, lendaria ${textoDadoPadrao('lendaria')}.
- NÃO mande atributos, vida nem mana: o meu sistema calcula pela ameaça.`;
}

// JSON.parse que perdoa a vírgula sobrando antes de } ou ] (erro comum das IAs).
function lerSolto(bruto) {
    try { return JSON.parse(bruto); } catch (e) { /* tenta sem a vírgula sobrando */ }
    try { return JSON.parse(bruto.replace(/,(\s*[}\]])/g, '$1')); } catch (e) { return null; }
}

// A resposta colada → { ok, args } ou { ok: false, erro }.
export function lerNpcColado(texto, nomePadrao = '') {
    const s = String(texto || '');
    if (s.length > LIMITE_COLADO) return { ok: false, erro: 'Essa resposta é grande demais para uma ficha. Cole só o JSON.' };
    if (/Responda SÓ com um JSON|Crie a ficha de um NPC para o meu RPG/.test(s)) return { ok: false, erro: 'Isso é a instrução, não a resposta. Cole ela na outra IA e traga aqui o que ela responder.' };
    // O primeiro bloco que for uma ficha de verdade: um "[Shoto]" no texto antes do JSON não atrapalha.
    let dados = null;
    let achouBloco = false;
    for (let pos = 0, i = 0; i < 20; i++) {
        const inicio = s.slice(pos).search(/[{[]/);
        if (inicio < 0) break;
        pos += inicio;
        const bruto = extrairJson(s.slice(pos));
        if (bruto) {
            achouBloco = true;
            let v = lerSolto(bruto);
            if (Array.isArray(v)) v = v[0];
            if (v && typeof v === 'object' && v.npc && typeof v.npc === 'object') v = v.npc;
            if (v && typeof v === 'object' && !Array.isArray(v)) { dados = v; break; }
            pos += bruto.length; // bloco inválido: pula INTEIRO (nunca lê uma técnica de dentro como se fosse o NPC)
        } else if (s[pos] === '{') break; // cortado no meio
        else pos += 1;
    }
    if (!dados) {
        return { ok: false, erro: achouBloco ? 'O JSON veio com erro de escrita. Peça para a outra IA corrigir e mandar só o JSON.'
            : /[{[]/.test(s) ? 'O JSON veio cortado. Peça para a outra IA mandar de novo, inteiro.' : 'Não achei a ficha nessa mensagem. Cole a resposta inteira da outra IA (o texto com { }).' };
    }
    const nome = cortar(typeof dados.nome === 'string' ? dados.nome : '', MAX_NOME_NPC) || cortar(nomePadrao, MAX_NOME_NPC);
    if (!nome || /^até \d+ caracteres$/i.test(nome)) return { ok: false, erro: 'A ficha veio sem nome.' };
    // Só os campos de propor_npc, no tipo certo (o resto é ignorado); os números ficam com o app.
    const args = { nome, ameaca: (typeof dados.ameaca === 'string' && acharAmeaca(dados.ameaca)) || AMEACA_PADRAO };
    ['raca', 'classe', 'afiliacao', 'apelido', 'idade', 'fisico', 'alinhamento', 'aparencia', 'historia', 'elemento'].forEach((k) => { if (['string', 'number'].includes(typeof dados[k]) && String(dados[k]).trim()) args[k] = String(dados[k]).trim(); });
    [['magias', ['magias', 'tecnicas', 'técnicas']], ['poderes', ['poderes', 'habilidades']], ['itens', ['itens']]].forEach(([k, chaves]) => {
        const lista = chaves.map(c => dados[c]).find(Array.isArray);
        const validos = (lista || []).filter(x => x && typeof x === 'object' && typeof x.nome === 'string' && x.nome.trim());
        if (validos.length) args[k] = validos;
    });
    return { ok: true, args };
}
// Mensagem que já é uma ficha colada (com a marca do formato): vale mesmo sem uma criação em andamento.
export const ehNpcColado = (texto) => new RegExp(`"formato"\\s*:\\s*"${FORMATO_NPC}"`).test(String(texto || ''));
export const resumoDaCriacao = (args) => `${ameacaDoNpc(args.ameaca).rotulo}${args.elemento ? ` · ${args.elemento}` : ''}`;
