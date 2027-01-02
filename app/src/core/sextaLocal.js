// ==========================================
// ⚡ SEXTA-FEIRA LOCAL (entender) — lógica pura.
//
// Muitas perguntas da mesa ("quanto de vida eu tenho?", "de quem é a vez?", "o que faz a Fênix Verde?", "abre o mapa") não
// precisam de IA: o app já tem o dado e a conta. Aqui o pedido escrito (ou falado) vira um PLANO { id, args }; quem responde é
// core/sextaLocalRespostas.js, chamando as mesmas ferramentas que a IA usaria (mesmas permissões), sem rede e sem gastar a chave.
//
// Regra de ouro: na dúvida, devolve null e a pergunta vai para a IA. Só entra aqui o que é claramente um pedido direto.
//   plano.soSemIA: só responde local quando a IA não pode responder (sem chave, "Só local" ligado ou ela não atendeu).
//   plano.acao: mexe em algo (mapa, tela, recado): nunca é refeito pela IA.
// ==========================================
import { planoDeConversa, variantesDaConversa, assuntoDaOpiniao, PAPO_NA_HORA } from './papoSexta.js';
import { lerConta } from './contaSexta.js';
import { ESTADOS } from './condicoes.js';
import { TEMAS_REGRAS } from './regrasMesaSexta.js';
import { catalogoBase, acharPorNome } from './catalogoItens.js';
import { planoDeAnalise } from './sextaLocalAnalisePlano.js';
import { planoDeNovidades } from './novidades.js';
import { HORAS, CLIMAS } from './clima3D.js';
import { CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, REGRAS_BASE, mesclarCompendio } from './compendioBase.js';

const LIMITE_RECADO_LOCAL = 700;
const LIMITE_PEDIDO = 160; // um pedido direto é curto; texto longo é conversa

// Minúsculas, sem acento e sem pontuação solta (fica só o que ajuda a casar).
export const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const simplificar = (t) => semAcento(t).replace(/["“”'‘’`´]/g, '').replace(/[?!.,;…]+/g, ' ').replace(/\s+/g, ' ').trim();

const VOCATIVO = '(?:sexta(?:[ -]?feira)?|bb(?:[ -]?chan)?|friday)';
const ENFEITES = [
    new RegExp(`^(?:(?:hey|ei|ow?|oi|ola|ok|opa|e ai) )?${VOCATIVO}(?: |$)`),
    /^(?:por favor|pfv|por gentileza) | (?:por favor|pfv|por gentileza|pra mim|para mim|ai|agora|hein|entao)$/,
    /^(?:bom dia|boa tarde|boa noite) (?!sexta)/, // "boa noite, quanto de vida eu tenho?"
    /^(?:entao|e ai|ai|agora|bom(?! dia)|beleza|ok|mas) /,
    /^(?:voce )?(?:pode|consegue|poderia|sabe) (?:me )?(?:dizer|falar|mostrar|informar|contar) /,
    /^(?:eu )?(?:quero|queria|gostaria de|preciso) (?:saber|ver) /,
    // "quero que você cheque a minha vida" → "cheque a minha vida" → "a minha vida"
    /^(?:eu )?(?:quero|queria|gostaria|preciso) que (?:voce |vc )?(?=(?:me )?(?:(?:chec|chequ|confer|confir|verifi|vej|olh|mostr|dig|diz|fal|cont|list|abr|lig|deslig|equip|marc|marqu|mand|cri|mont|expli|atualiz|compar|avali|rol|calcul|detalh|procur|busqu|sortei|jogu|coloqu|anot|memoriz|gast|desfa)\w*|leia|cure|passe)(?: |$))/,
    /^(?:cheque|checa|checar|confere|confira|verifica|verifique|veja|olhe|da uma olhada (?:em|n[ao]s?)) (?=(?:(?:o|a|os|as) )?(?:minhas?|meus?|quant|qual|quais|quem|onde|se ) ?)/,
    /^me (?:diz|diga|fala|fale|mostra|mostre|informa|informe|conta|conte|explica|explique) (?=(?:o que|quant|qual|quais|quem|de quem|onde|como|se|a minha|o meu|minha|meu|as minhas|os meus|minhas|meus) ?)/,
    /^me (?=(?:mostr[ae]|abr[ae]) )/, // "me mostre o grimório" = "mostre o grimório"
];
// "de quem é a vez, Sexta?" chama por ela; "o que mudou na Sexta?" fala dela.
const VOCATIVO_NO_FIM = new RegExp(` ${VOCATIVO}$`);
const FALA_DELA = new RegExp(`(?:^| )(?:na|da|a|pela) ${VOCATIVO}$`);
// Tira "Sexta,", "por favor", "me diz"... em volta do pedido.
const SAUDACAO = /^(?:bom dia|boa tarde|boa noite|e ai|eai)$/;
export function limparPedido(texto) {
    let t = simplificar(texto).replace(/\b(?:oq|o q)\b/g, 'o que');
    for (let i = 0; i < 4; i++) {
        const antes = t;
        if (SAUDACAO.test(t)) break;
        ENFEITES.forEach((re) => { t = t.replace(re, ' ').replace(/\s+/g, ' ').trim(); });
        if (!FALA_DELA.test(t)) t = t.replace(VOCATIVO_NO_FIM, '').trim();
        if (t === antes) break;
    }
    return t;
}

// Pedidos que precisam de raciocínio de verdade: nunca viram resposta pronta.
const PRECISA_DE_IA = /\b(?:crie|criar|cria|monte|montar|monta|gere|gerar|gera|invente|inventa|inventar|faca|escreva|escreve|narre|narra|descreva|melhor(?:es|ar|e)?|pior|estrategia|tatica|devo|deveria|vale a pena|compara|compare|comparar|por que|porque|pq|analis[ae]r?|sugir?[ae]|sugere|sugestao|ideia|ajust[ae]r?|balancea\w*|equilibr\w*|resum[ae]r?|acha|opiniao|conselho|ganha(?:ria)? de|venceria|diferenca entre)\b/;
export const pareceCriacao = (t) => /^(?:(?:voce )?(?:pode|consegue) )?(?:crie|criar|cria|monte|montar|monta|gere|gerar|gera|invente|inventa|inventar|faz|faca|fazer) /.test(limparPedido(t));

const VITAIS = { vida: 'vida', hp: 'vida', pv: 'vida', vitalidade: 'vida', mana: 'mana', aura: 'aura', chakra: 'chakra', corpo: 'corpo' };
const V = `(${Object.keys(VITAIS).join('|')})`;
const ART = '(?:o |a |os |as |um |uma )?';
const EU = /^(?:eu|mim|meu personagem|minha ficha|mim mesmo|comigo)$/;
const semArtigo = (t) => String(t || '').replace(/^(?:o|a|os|as|um|uma|do|da|de|dos|das|no|na) /, '').trim();
const alvoDe = (t) => { const a = semArtigo(t); return EU.test(a) ? '' : a; };
// Personagem citado → nome REAL (com acento e maiúscula), entre os que quem pergunta conhece. Exato sem acento ou, se for único,
// por palavra inteira ("joao" → "João Silva"; "dia" não acha "Claudia"). null = não é ninguém da mesa.
export function acharPessoa(nomes, texto) {
    const alvo = simplificar(semArtigo(texto));
    if (!alvo) return null;
    const lista = [...new Set((Array.isArray(nomes) ? nomes : []).filter(n => typeof n === 'string' && n.trim()))];
    const exato = lista.find(n => simplificar(n) === alvo);
    if (exato) return exato;
    const partes = alvo.split(' ');
    const achados = lista.filter((n) => { const p = simplificar(n).split(' '); return partes.every(x => p.includes(x)); });
    return achados.length === 1 ? achados[0] : null;
}
// Alvo de uma consulta: '' = quem pergunta; nome real; ou null (não é ninguém da mesa). Sem IA, o nome escrito segue como está
// (a ferramenta diz que não achou).
function pessoaOuEu(texto, ctx) {
    const a = alvoDe(texto || '');
    if (!a) return '';
    return acharPessoa(ctx.nomes, a) || (ctx.semIA && pareceNome(a) ? a : null);
}
const comAlvo = (id, args, alvo) => (alvo === null ? null : { id, args: { ...args, alvo } });
// Nome com jeito de nome: poucas palavras. "ninguem consegue atacar" não é personagem.
const pareceNome = (t) => !!t && t.split(' ').length <= 5 && t.length <= 60;

const SINONIMOS_CLIMA = { sol: 'limpo', ensolarado: 'limpo', chuvoso: 'chuva', chover: 'chuva', nevar: 'neve', nevando: 'neve', nevoa: 'neblina', nuvens: 'nublado', trovoada: 'tempestade' };
const SINONIMOS_HORA = { manha: 'amanhecer', tarde: 'entardecer', 'por do sol': 'entardecer', anoitecer: 'noite', noturno: 'noite' };

const DESTINOS = [
    [/^(?:grimorio supremo|supremo)$/, { destino: 'supremo' }],
    [/^(?:catalogo(?: de itens)?|loja|forja|troca(?:s)?|pedidos de itens)$/, { destino: 'itens' }],
    [/^(?:grimorio|poderes|habilidades|meus poderes|minhas habilidades)$/, { destino: 'grimorio', pagina: 'poderes' }],
    [/^(?:elementos|tecnicas(?: elementais)?|magias|minhas tecnicas|minhas magias)$/, { destino: 'grimorio', pagina: 'elementos' }],
    [/^(?:estados|afinidades|reducoes)$/, { destino: 'grimorio', pagina: 'estados' }],
    [/^(?:ficha|minha ficha|ficha definitiva|identidade)$/, { destino: 'ficha', pagina: 'identidade' }],
    [/^(?:analise|analise de poder|status)$/, { destino: 'ficha', pagina: 'analise' }],
    [/^(?:dominios|meus dominios)$/, { destino: 'ficha', pagina: 'dominios' }],
    [/^(?:classificacao)$/, { destino: 'ficha', pagina: 'classificacao' }],
    [/^(?:arsenal|inventario|itens|armas|relicario|meu inventario|minhas armas)$/, { destino: 'arsenal' }],
    [/^(?:pactos|meus pactos|seres selados)$/, { destino: 'ficha', pagina: 'pactos' }],
    [/^(?:ajustes)$/, { destino: 'ficha', pagina: 'ajustes' }],
    [/^(?:combos|follow ?ups|meus combos)$/, { destino: 'combos' }],
    [/^(?:combate|aba de combate)$/, { destino: 'combate' }],
    [/^(?:mapa|mapa 3d|mapa 2d)$/, { destino: 'mapa' }],
    [/^(?:feed|log|feed e log|feed de combate)$/, { destino: 'feed' }],
    [/^(?:lore|lore do mundo|compendio)$/, { destino: 'lore' }],
    [/^(?:classes|grands|condicoes|regras)$/, (m) => ({ destino: 'lore', pagina: m })],
    [/^(?:comunicacao|call|chamada|chat da mesa)$/, { destino: 'comunicacao' }],
    [/^(?:perfil|meu perfil)$/, { destino: 'perfil' }],
    [/^(?:config|configuracoes|configuracao)$/, { destino: 'config' }],
    [/^(?:mestre|painel do mestre|aba do mestre)$/, { destino: 'mestre' }],
];
function destinoDe(t) {
    const d = semArtigo(t).replace(/^(?:aba|pagina|tela|painel)(?: d[aeo]s?| de)? (?!do mestre)/, '');
    for (const [re, valor] of DESTINOS) { const m = re.exec(d); if (m) return typeof valor === 'function' ? valor(m[0]) : valor; }
    return null;
}

const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object' && x.nome);
const CAMPOS_ITEM = [['poderes', 'habilidade'], ['ataquesElementais', 'magia'], ['inventario', 'item'], ['combos', 'combo'], ['followUps', 'follow_up']];

// Item da ficha de quem pergunta pelo nome: { campo, tipo, item } ou null. Exato (o primeiro, se houver repetidos) ou, com
// `parcial`, um único que contenha o nome. Nome com 3 letras ou menos só vale exato ("luz" não é "Forma de Luz").
export function acharItemPorNome(ficha, nome, { parcial = true } = {}) {
    const alvo = simplificar(nome);
    if (!ficha || !alvo) return null;
    const todos = CAMPOS_ITEM.flatMap(([campo, tipo]) => comoLista(ficha[campo]).map(item => ({ campo, tipo, item, n: simplificar(item.nome) })));
    const exato = todos.find(c => c.n === alvo);
    if (exato) return exato;
    if (!parcial || alvo.length < 4) return null;
    const achados = todos.filter(c => c.n.includes(alvo));
    return new Set(achados.map(c => c.n)).size === 1 ? achados[0] : null;
}

// Estado/condição pelo nome ("sangrando", "o estado queimado", "cego").
export function acharEstado(nome) {
    const alvo = simplificar(nome).replace(/^(?:estado|condicao|estar|ficar|efeito)(?: de| do| da)? /, '');
    if (!alvo) return null;
    return ESTADOS.find(e => simplificar(e.nome) === alvo || e.id === alvo)
        || ESTADOS.find(e => simplificar(e.nome).split(/[/ ]/).includes(alvo)) || null;
}

const VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'e', 'em', 'no', 'na', 'um', 'uma', 'entre', 'com', 'por', 'para', 'sistema', 'regra', 'regras', 'mecanica', 'funciona', 'funcionam', 'que', 'como']);
const raiz = (p) => p.replace(/(?:oes|ao)$/, 'a').replace(/s$/, '');
// Temas do guia de regras em que TODAS as palavras importantes do assunto aparecem (no título ou nas palavras-chave).
export function acharTemas(assunto) {
    const palavras = simplificar(assunto).split(' ').filter(p => p && !VAZIAS.has(p)).map(raiz);
    if (!palavras.length) return [];
    const pontos = TEMAS_REGRAS.map((t) => {
        const titulo = simplificar(t.titulo).split(/[^a-z0-9]+/).map(raiz);
        const chaves = simplificar(t.palavras.join(' ')).split(/[^a-z0-9]+/).map(raiz);
        const noTitulo = palavras.filter(p => titulo.includes(p)).length;
        const total = palavras.filter(p => titulo.includes(p) || chaves.includes(p)).length;
        return { t, total, nota: noTitulo * 2 + total };
    }).filter(x => x.total === palavras.length).sort((a, b) => b.nota - a.nota);
    if (!pontos.length) return [];
    return pontos.filter(x => x.nota === pontos[0].nota).slice(0, 2).map(x => x.t.id);
}

// Classe ou regra do Compêndio pelo nome (com o que a mesa criou ou mudou: `compendio` = overridesDoCompendio).
export function acharNoCompendio(nome, compendio = null) {
    const alvo = simplificar(nome).replace(/^(?:classe|regra) (?:d[aeo]s? )?/, '');
    if (!alvo) return null;
    const ov = compendio || {};
    for (const [secao, base] of [['classes', [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE]], ['regras', REGRAS_BASE]]) {
        const item = mesclarCompendio(base, ov[secao]).find(i => simplificar(i.nome || i.titulo) === alvo);
        if (item) return { secao, item };
    }
    return null;
}

// "o que faz X" → item da ficha, estado, regra do guia ou do Compêndio, nesta ordem.
function planoDoAssunto(assunto, { ficha, compendio }) {
    const s = semArtigo(assunto).replace(/^(?:meu|minha|meus|minhas) /, '').replace(/^(?:poder|habilidade|tecnica|magia|item|arma|forma) /, '');
    if (!s) return null;
    const exato = acharItemPorNome(ficha, s, { parcial: false });
    if (exato) return { id: 'item', args: { item: exato.item.nome } };
    const estado = acharEstado(s);
    if (estado) return { id: 'estado', args: { estado: estado.id } };
    const doCompendio = acharNoCompendio(s, compendio);
    if (doCompendio) return { id: 'compendio', args: { secao: doCompendio.secao, nome: doCompendio.item.nome || doCompendio.item.titulo } };
    const temas = acharTemas(s);
    if (temas.length) return { id: 'regra', args: { temas } };
    const parcial = acharItemPorNome(ficha, s);
    if (parcial) return { id: 'item', args: { item: parcial.item.nome } };
    const doCatalogo = acharPorNome(catalogoBase(), s); // 🎒 por último: o que a pessoa tem vale antes do genérico
    return doCatalogo ? { id: 'itemCatalogo', args: { nome: doCatalogo.nome } } : null;
}

// Recado: lido do texto ORIGINAL (a mensagem vai com acento e maiúscula).
// Só vale se o destinatário for alguém da mesa ("avisa quando ele atacar, que..." não é recado).
function planoDoRecado(original, nomes) {
    if (String(original || '').length > LIMITE_RECADO_LOCAL) return null;
    const t = String(original || '').trim().replace(/^(?:sexta(?:[- ]feira)?|bb(?:[- ]chan)?)[,:!]?\s+/i, '');
    const m = /^(?:manda|mande|envia|envie|deixa|deixe)(?: um)? (?:recado|aviso|mensagem) (?:para|pra|pro|ao|à|a) (?:o |a )?(.+?)\s*(?::|,|\bdizendo(?: que)?\b|\bfalando(?: que)?\b|\bque\b)\s*(.+)$/is.exec(t)
        || /^(?:avisa|avise)(?: para| pra| pro| ao| à| a| o)? (.+?)\s*(?::|\bque\b)\s*(.+)$/is.exec(t);
    const para = m ? acharPessoa(nomes, m[1]) : null;
    return para && m[2].trim() ? { id: 'recado', acao: true, args: { para, texto: m[2].trim().replace(/^["“](.+)["”]$/s, '$1') } } : null;
}

// 📌 Fato para a memória da mesa (só o Mestre): "memoriza que...", "guarda na memória: ...". Lido do texto ORIGINAL.
// "lembra que..." e "anota que..." (sem dizer "na memória") também valem, mas com a IA ligada vão para ela: podem ser conversa
// ("lembra que eu falei do dragão") ou coisa do combate ("anota que o Bruno tomou 10").
// Segredo: qualquer sinal no texto já grava só para o Mestre (na dúvida, fechado; a confirmação mostra). O aviso em si sai do fato.
const SINAL_DE_SEGREDO = /\bsegredos?\b|\bsecret[oa]s?\b|\bspoilers?\b|\bsigilo|\bconfidencia|\bocult[oa]\b|\bescondid[oa]\b|\bprivad[oa]\b|\bentre (?:nos|a gente)\b|\bplayers?\b|\bjogador(?:es)?\b|\bninguem\b|\bso (?:eu\b|(?:(?:pra|para|pro|o|do|pra o|para o) )*(?:mim|(?:co-?)?mestre|narrador|gm)\b)|\bnao (?:e (?:pra|para)\b|espalh|coment|saib|sabe|descobr|cont[ae]|contar|fal[ae]|dig[ao]|diz|mostr|revel|deix)|\bnunca (?:cont|fal|dig|revel)|\bsem (?:\S+ ){0,3}(?:saber|contar|falar|descobrir)/;
const MARCA = '(?:(?:mas|e|pois|porque|que)\\s+)?(?:(?:isso|isto)\\s+)?(?:[eé]\\s+|fica\\s+)?(?:(?:em\\s+|um\\s+)?segredo(?:\\s+(?:do|de)\\s+mestre)?|s[oó]\\s+(?:(?:pra|para)\\s+mim|(?:(?:pro|para o|o)\\s+)?mestre)(?:\\s+(?:sabe|v[eê]))?|n[aã]o\\s+(?:conta|conte|fala|fale|diz|diga|revela|revele)\\s+(?:isso\\s+)?(?:pra|para|pr[oa]s?|aos?)\\b.{0,40})';
const SEGREDO_NO_FIM = new RegExp(`\\s*(?:[.,;:(!-]\\s*|\\s(?=mas\\s|em segredo))${MARCA}\\s*\\)?\\s*[.!]*$`, 'i');
const SEGREDO_NO_COMECO = /^(?:em segredo|s[oó] (?:pra|para) mim|s[oó] (?:pro|para o|o) mestre)[,:]?\s+(?:que\s+)?/i;
const COMO_SEGREDO = '( (?:em|como) segredo| s[oó] (?:pra|para) mim| s[oó] (?:pro|para o) mestre)?';
const RE_MEMORIZA = new RegExp(`^(?:memoriza|memorize|grava|grave|guarda|guarde|anota|anote|salva|salve)(?: a[ií])?(?: isso)?(?: a[ií])?(?: (?:na|em) (?:sua |tua )?mem[oó]ria(?: da mesa)?)?${COMO_SEGREDO}(?:\\s+que\\s+|\\s*:\\s*)(.+)$`, 'is');
const RE_LEMBRA = new RegExp(`^(?:lembra|lembre|se lembre|lembre-se)(?: a[ií])?${COMO_SEGREDO}(?: de)?(?:\\s+que\\s+|\\s*:\\s*)(.+)$`, 'is');
function planoDeMemorizar(original, { isMestre, semIA }) {
    if (original.length > LIMITE_RECADO_LOCAL || /\?\s*$/.test(original)) return null;
    const t = original.replace(/^(?:sexta(?:[- ]feira)?|bb(?:[- ]chan)?)[,:!]?\s+/i, '').replace(/^por favor,?\s+/i, '');
    const direto = RE_MEMORIZA.exec(t);
    const lembra = direto ? null : RE_LEMBRA.exec(t);
    const m = direto || lembra;
    if (!m || (!isMestre && !semIA)) return null;
    const soMestre = !!m[1] || SINAL_DE_SEGREDO.test(semAcento(m[2]));
    const texto = m[2].trim().replace(SEGREDO_NO_COMECO, '').replace(SEGREDO_NO_FIM, '').trim();
    return texto.length < 3 ? null : { id: 'memorizar', acao: true, ...(lembra || !(/^memoriz/i.test(t) || /^[^:]{0,40}?\bmem[oó]ria\b/i.test(t.slice(0, t.length - m[2].length))) ? { soSemIA: true } : {}), args: { texto: texto.charAt(0).toUpperCase() + texto.slice(1), ...(soMestre ? { soMestre: true } : {}) } };
}

// 🎲 "rola 2d6+3", "d20", "cara ou coroa", "sorteia entre A, B e C" (os nomes vêm do texto original, com acento).
function planoDeSorte(t, original) {
    let m = /^(?:(?:rola|role|rolar|joga|jogue|jogar|lanca|lance) )?(?:(?:um|uma) )?(?:dado )?(?:de )?(\d{1,3})? ?d ?(\d{1,4})(?: ?([+-]) ?(\d{1,6}))?$/.exec(t);
    if (m) {
        const qtd = m[1] === undefined ? 1 : num(m[1]);
        const faces = num(m[2]);
        return qtd >= 1 && qtd <= 100 && faces >= 2 ? { id: 'rolar', acao: true, args: { qtd, faces, ...(m[3] ? { mod: num(m[4]) * (m[3] === '-' ? -1 : 1) } : {}) } } : null;
    }
    if (/^(?:(?:joga|jogue|lanca|tira|vamos de) )?(?:um )?cara ou coroa$|^(?:joga|jogue|lanca|gira) (?:uma |a )?moeda$/.test(t)) return { id: 'sortear', acao: true, args: { opcoes: ['Cara', 'Coroa'] } };
    if (/^(?:sorteia|sorteie|sortear) (?:alguem|um jogador|um personagem|uma pessoa)(?: d[ao] (?:mesa|grupo))?$/.test(t)) return { id: 'sortear', acao: true, args: { daMesa: true } };
    m = /\b(sorteia|sorteie|sortear|escolhe|escolha)\s+entre\s+(.+)$/i.exec(original.replace(/[?!.]+\s*$/, ''));
    const opcoes = m ? m[2].split(/\s*,\s*(?:e\s+|ou\s+)?|\s+(?:e|ou)\s+/i).map(o => o.trim()).filter(Boolean) : [];
    if (opcoes.length < 2 || opcoes.length > 30) return null;
    return { id: 'sortear', acao: true, ...(/^escolh/i.test(m[1]) ? { soSemIA: true } : {}), args: { opcoes } }; // "escolhe" pode ser pedido de opinião
}

// ❤️ Pode ser sobre a pessoa, não sobre o personagem: sem a IA ela responde a sério (core/falasSexta.js).
const PEDE_CUIDADO = /\b(?:quero|queria|querendo|vou|penso em|pensando em|pensei em|vontade de|a fim de|(?:to|tou|estou) (?:pra|para)) (?:me matar|me suicidar|me machucar|me cortar|tirar (?:a )?minha (?:propria )?vida|acabar com (?:a )?minha vida)\b(?! de (?:tanto )?rir)|\b(?:quero|queria|querendo|vontade de) morrer\b(?! de (?:tanto )?(?:rir|sono|vergonha|fome|inveja))|\bnao (?:quero|aguento|queria) mais viver\b|\bqueria (?:nao|nunca) ter nascido\b|\b(?:penso|pensando|pensei|pensar) em suicidio\b|\bdormir e (?:nao|nunca)(?: mais)? acordar\b|\b(?:quero|queria|vontade de) (?:sumir|desaparecer) (?:pra|para) sempre\b|\bnao vejo (?:mais )?(?:sentido|motivo|razao) (?:em|pra|para) (?:continuar )?(?:viver|vivendo|vivo|viva)\b/;

// 💬 Plano de conversa. Com a IA ligada, só o papo curto sai na hora, e nunca quando foi a IA quem perguntou ("beleza" é a resposta dela).
function deConversa({ tipo, naHora, args }, ctx) {
    const { anterior, daVez = {} } = ctx;
    // "o que achou?" depois de ver um poder ou uma técnica: a avaliação de verdade.
    if (tipo === 'opiniao' && anterior && anterior.id === 'item' && anterior.args && anterior.args.item) return { id: 'avaliar', args: { item: anterior.args.item } };
    const qual = tipo === 'opiniao' ? assuntoDaOpiniao(anterior, daVez.rolou) : tipo === 'concordo' && daVez.comOpcoes && ctx.disseSim ? 'escolha' : tipo;
    return { id: 'conversa', ...(naHora && !daVez.iaPerguntou ? { naHora: true } : { soSemIA: true }), args: { ...args, tipo: qual } };
}
// 💬 Conversa que ela sabe levar sem a IA.
const CONVERSA = [
    ['tchau', /^(?:tchau|ate (?:mais|logo|amanha|depois|a proxima)|falou|flw|fui|vou dormir|vou nessa|boa noite (?:vou dormir|ate amanha))$/],
    ['obrigado', /^(?:(?:muito |mt )?obrigad[oa](?: por tudo)?|brigad[oa]|valeu(?: mesmo)?|vlw|agradecid[oa]|tmj|tamo junto)$/],
    ['tudoBem', /^(?:(?:oi |ola |e ai )?(?:tudo (?:bem|bom|certo|joia)|td bem|blz|beleza|como (?:voce |vc )?(?:esta|ta|vai)(?: voce| vc)?|como (?:voce|vc) (?:esta|ta) se sentindo)(?: com voce| contigo)?)$/],
    ['oi', /^(?:oi+|ola|opa|e ai|eai|salve|hey|alo|bom dia|boa tarde|boa noite|cheguei|voltei|to aqui|estou aqui)$/],
    ['quemCriou', /^quem (?:e que )?(?:te )?(?:criou|fez|programou|construiu)(?: voce| vc)?$|^quem (?:e|eh) (?:o )?(?:seu|teu) criador$/],
    ['quemE', /^(?:quem (?:e|eh) (?:voce|vc)|o que (?:voce|vc) (?:e|eh)|se apresenta|se apresente|(?:qual (?:e )?)?(?:o )?seu nome)$/],
    ['carinho', /^(?:eu )?(?:te amo|amo voce|gosto (?:muito )?de (?:voce|vc)|te adoro|senti (?:sua falta|saudades?)|saudades?)(?: demais| muito)?$/],
    ['elogio', /^(?:(?:voce|vc) (?:e|eh|foi) (?:muito )?|que |mto |muito )?(?:demais|incrivel|foda|otima|perfeita|genial|maravilhosa|a melhor|boa|linda|inteligente|top|braba|brabissima|show|sensacional)(?: demais| viu)?$|^(?:mandou bem|boa garota|arrasou|bom trabalho|parabens)$/],
    ['ofensa', /^(?:(?:voce|vc) (?:e|eh) (?:muito )?|sua |que )?(?:burra|chata|inutil|idiota|lerda|insuportavel|ruim|pessima|horrivel)(?: demais)?$|^(?:cala (?:a )?boca|(?:voce|vc) nao (?:serve|presta) (?:pra|para) nada|te odeio)$/],
    ['risada', /^(?:k{2,}[a-z]?|(?:he){2,}|(?:rs)+|lol|haha\w*)(?: (?:k{2,}[a-z]?|(?:he){2,}|(?:rs)+|lol|haha\w*))*$/], // um espaço entre as risadas: sem ele, "kkkk…kj" travava a aba,
    ['boaSorte', /^(?:me )?(?:deseja|deseje|da)(?: me)? (?:boa )?sorte$|^(?:boa sorte|torce por mim|torca por mim)$/],
    ['medo', /^(?:eu )?(?:estou|to|tou) (?:com (?:muito )?medo|nervos[oa]|ansios[oa]|preocupad[oa])$/],
    ['errei', /^(?:(?:eu )?errei(?: (?:o ataque|o golpe|de novo|tudo|feio))?|que azar|falhei|falha critica)$/],
    ['acertei', /^(?:(?:eu )?(?:acertei|critei)(?: (?:o ataque|o golpe|em cheio|de novo))?|critico|acerto critico|que sorte)$/],
    ['venci', /^(?:(?:eu |a gente |nos )?(?:venci|vencemos|venceu|ganhei|ganhamos|ganhou)(?: a luta| o combate| a batalha)?|vitoria|(?:eu )?(?:matei|derrotei) (?:ele|ela|o boss|o chefe|o chefao))$/],
    ['perdi', /^(?:(?:eu |a gente |nos )?(?:perdi|perdemos|perdeu|morri|morremos|cai em combate)(?: a luta| o combate| a batalha)?|derrota)$/],
    ['motiva', /^(?:me (?:motiva|motive|anima|anime|inspira|inspire)|(?:(?:me )?(?:fala|diz|da|manda) )?(?:uma )?frase (?:de efeito|motivacional|epica|de impacto)|discurso(?: motivacional| epico)?)$/],
    ['piada', /^(?:(?:me )?(?:conta|conte|fala|diz|manda|solta) )?(?:uma |outra )?(?:piada|gracinha|algo engracado)$|^me faz rir$/],
    ['desculpa', /^(?:(?:me )?(?:desculpa|desculpe|perdoa|perdao)|foi mal|sorry)$/],
    ['anoNovo', /^(?:feliz ano novo|feliz \d{4}|bom ano(?: novo)?)$/],
    ['natal', /^(?:feliz natal|bom natal)$/],
];

// 📄 Ficha de referência (o texto original guardado em Config).
const REF = '(?:ficha (?:de referencia|original|do docs|do google docs)|google docs|docs|referencia)';
const RE_INDICE_REF = new RegExp(`^(?:(?:mostra|mostre|ver|le|leia|abre|abra|quais (?:sao )?) )?(?:(?:o indice|indice|os titulos|titulos|as secoes|secoes|as partes|partes) d[aeo] )?(?:a |o )?(?:minha |meu )?${REF}(?: d[aeo] (.+))?$`);
const RE_SECAO_REF = new RegExp(`^(?:busca|busque|procura|procure|pesquisa|acha|ache|le|leia|ler|mostra|mostre|ve|veja)(?:r)? (?:a (?:secao|parte) )?(?:por |sobre |d[aeo]s? |as? |os? )?(.+?) (?:na|da|no|do) (?:minha |meu )?${REF}(?: d[aeo] (.+))?$`);
const RE_DIZ_REF = new RegExp(`^o que (?:a |o )?(?:minha |meu )?${REF}(?: d[aeo] (.+?))? (?:diz|fala|conta) (?:sobre|d[aeo]s?) (.+)$`);

// 🎙️ Falas transcritas da mesa.
const QUANDO = '(?: (?:hoje|agora|(?:n|d)[ao]s? ultimas? (?:(\\d{1,2}) )?horas?))?';
// O período também pode vir depois do assunto: "o que falaram sobre o rei hoje".
const SOBRE = `(?: sobre (.+?))?${QUANDO}`;
const RE_FALAS = new RegExp(`^(?:mostra |ver |quais (?:foram |sao )?)?(?:as )?(?:ultimas falas|falas(?: recentes| da mesa| da sessao)?|transcric(?:ao|oes)(?: recentes?| da mesa| da sessao)?)${QUANDO}${SOBRE}$`);
const RE_FALARAM = new RegExp(`^o que (?:foi (?:dito|falado)|falaram|disseram|conversaram|a mesa (?:falou|disse))${QUANDO}${SOBRE}$`);
const RE_FULANO_FALOU = new RegExp(`^o que (?:o |a )?(.+?) (?:disse|falou)${QUANDO}${SOBRE}$`);
function planoDeFalas(t, horas, termo, quem = '') {
    const h = horas ? num(horas) : / ultima hora\b/.test(t) ? 1 : / hoje\b/.test(t) ? 24 : 0;
    return { id: 'falas', args: { ...(h ? { horas: h } : {}), ...(termo ? { termo: semArtigo(termo) } : {}), ...(quem ? { quem } : {}) } };
}

const PALAVRAS_DO_CLIMA = new Set(['o', 'a', 'de', 'do', 'da', 'para', 'pra', 'pro', 'no', 'na', 'com', 'um', 'uma', 'e', 'que', 'esta', 'fique', 'ficar', 'por', 'pouco', 'clima', 'tempo', 'cena', 'mapa', 'hora', 'ceu']);
// Só quando TODAS as palavras falam do clima/hora ("deixa de noite com chuva"); "coloca neve no dragão" vai para a IA.
function planoDoClima(t) {
    const verbo = /^(?:muda|mude|mudar|troca|troque|trocar|coloca|coloque|bota|bote|deixa|deixe|poe|ponha|faz|faca) /.exec(t);
    if (!verbo) return null;
    const conhecidas = new Set([...PALAVRAS_DO_CLIMA, ...CLIMAS.map(x => x.id), ...HORAS.map(x => x.id), ...[...Object.keys(SINONIMOS_CLIMA), ...Object.keys(SINONIMOS_HORA)].flatMap(k => k.split(' '))]);
    if (!t.slice(verbo[0].length).split(' ').every(w => conhecidas.has(w))) return null;
    const palavras = ` ${t} `;
    const achar = (lista, sinonimos) => (lista.find(x => palavras.includes(` ${x.id} `)) || {}).id
        || Object.entries(sinonimos).find(([k]) => palavras.includes(` ${k} `))?.[1] || '';
    const clima = achar(CLIMAS, SINONIMOS_CLIMA);
    const hora = achar(HORAS, SINONIMOS_HORA);
    if (!clima && !hora) return null;
    return { id: 'clima', acao: true, args: { ...(hora ? { hora } : {}), ...(clima ? { clima } : {}) } };
}

const num = (s) => parseInt(s, 10);

// Pedidos diretos, na ordem em que são testados. Cada um: (t, ctx) => plano | null.
const PADROES = [
    // ❤️ Vida e energias
    (t, ctx) => {
        // "como está a vida?" é conversa; "como está a minha vida?" é a ficha.
        if (new RegExp(`^como (?:ta|esta|anda) (?:a |o )?${V}$`).test(t)) return null;
        const resto = '(?: atual| maxima?| total| restante)?(?: (?:eu )?(?:ainda )?(?:tenho|me resta|restante|sobrou|me sobra|falta|estou|to))?';
        let m = new RegExp(`^(?:quant[oa]s?(?: pontos)?(?: de| da)?|qual(?: e| eh)?|como (?:ta|esta|anda)|mostra|ver)? ?${ART}(?:minha |meu |de )?${V}${resto}(?: d[aeo]s? (.+))?$`).exec(t);
        if (m) return comAlvo('vital', { vital: VITAIS[m[1]] }, pessoaOuEu(m[2], ctx));
        m = new RegExp(`^quant[oa]s?(?: pontos)? ?(?:de )?${V} ${ART}(.+?) (?:ainda )?(?:tem|ta|esta|possui)$`).exec(t)
            || new RegExp(`^quant[oa]s?(?: pontos)? ?(?:de )?${V} (?:ainda )?(?:tem|possui) ${ART}(.+)$`).exec(t);
        if (m) return comAlvo('vital', { vital: VITAIS[m[1]] }, pessoaOuEu(m[2], ctx));
        m = new RegExp(`^(?:a )?quantas? (?:ta|anda) (?:a |o )?(?:minha |meu )?${V}$`).exec(t);
        return m ? { id: 'vital', args: { vital: VITAIS[m[1]], alvo: '' } } : null;
    },
    (t) => (/^(?:(?:quais|como) (?:sao|estao|tao|andam) )?(?:as )?minhas energias$|^quant[ao]s?(?: de)? energias? (?:eu )?(?:ainda )?tenho$/.test(t) ? { id: 'energias', args: {} } : null),
    // 💠 Resumo da ficha, Poder, Fadiga
    (t) => (/^(?:como (?:eu )?(?:estou|to|tou)|(?:qual (?:e )?)?(?:o )?meu status|meus status|status|(?:o )?resumo d[ae] (?:minha )?ficha|minha ficha|situacao atual|como (?:ta|esta) (?:a )?minha ficha)$/.test(t) ? { id: 'resumo', args: { alvo: '' } } : null),
    (t, ctx) => {
        const m = /^como (?:ta|esta|anda) (.+)$/.exec(t) || /^(?:(?:mostra|mostre|ver|resumo d[ae]) )?(?:a )?ficha d[aeo] (.+)$/.exec(t);
        const nome = m && acharPessoa(ctx.nomes, m[1]);
        return nome ? { id: 'resumo', args: { alvo: nome } } : null;
    },
    (t, ctx) => {
        const m = /^(?:qual(?: e| eh)?|quanto(?: e| eh)?(?: de)?|mostra)? ?(?:o )?(?:meu )?(?:nivel de )?poder(?: atual| total| calculado| de luta)?(?: (?:eu )?tenho)?(?: d[eo] (.+)| da (.+))?$/.exec(t);
        if (!m || /\bgrupo\b|\bmesa\b/.test(t)) return null;
        return comAlvo('poder', {}, pessoaOuEu(m[1] || m[2], ctx));
    },
    (t) => (/^(?:quant[oa]s?(?: de)?|qual(?: e| eh)?|como (?:ta|esta))? ?(?:a )?(?:minha )?fadiga(?: atual)?(?: (?:eu )?(?:tenho|estou|to))?$/.test(t) ? { id: 'fadiga', args: {} } : null),
    (t) => {
        let m = /^em quantos turnos (?:eu )?(?:chego|vou chegar|bato|fico|atinjo)(?: a| em| com| aos| nos)? (\d{1,3}) ?(?:%|por cento)?(?: de fadiga)?$/.exec(t);
        if (m) return { id: 'projetarFadiga', args: { fadigaAlvo: num(m[1]) } };
        m = /^(?:quanta|quanto de|qual(?: e)?(?: a)?(?: minha)?) fadiga (?:eu )?(?:vou ter|terei|vou estar|daqui a|em) ?(?:em |daqui a )?(\d{1,2}) turnos?$/.exec(t);
        return m ? { id: 'projetarFadiga', args: { turnos: num(m[1]) } } : null;
    },
    (t) => {
        const m = /^(?:e )?(?:se eu (?:colocar|botar|por|puser|gastar|investir|der|distribuir)|simul[ae]r?|quanto (?:eu )?ganho com) \+?(\d{1,6})(?: pontos?)?(?: de prestigio)? (?:em|na|no|de) (vida|mana|aura|chakra|corpo)(?: (?:quanto|como) .*)?$/.exec(t);
        return m ? { id: 'simularPrestigio', args: { pontos: num(m[1]), categoria: m[2] } } : null;
    },
    (t) => (/^quant[oa]s pontos(?: de prestigio)? (?:eu )?(?:ainda )?tenho(?: (?:sobrando|disponive(?:l|is)|livres?|para (?:gastar|distribuir)))?$|^(?:meus )?pontos de prestigio(?: disponiveis)?$/.test(t) ? { id: 'pontosPrestigio', args: {} } : null),
    // ⚔️ Combate
    (t) => (/^(?:de quem e (?:a |o )?(?:vez|turno)|quem (?:e que )?(?:joga|ta jogando|esta jogando|age)|vez de quem|(?:e |ja e )?(?:a )?minha vez|(?:e |ja e )?(?:o )?meu turno|quem (?:e |joga )?(?:o )?proximo|quem joga depois|quem vem depois)$/.test(t) ? { id: 'vez', args: {} } : null),
    (t) => (/^(?:(?:qual (?:e )?|mostra )?(?:a )?)?(?:ordem (?:de|do|dos) (?:turnos?|iniciativa|combate)|iniciativas?|ordem)$/.test(t) ? { id: 'ordem', args: {} } : null),
    (t) => (/^(?:o que (?:aconteceu|rolou)(?: (?:agora|no combate|na luta|por ultimo))?|ultimos (?:golpes|eventos|ataques|acontecimentos)|feed recente|ultimas rolagens|qual foi o ultimo (?:golpe|ataque))$/.test(t) ? { id: 'feed', args: {} } : null),
    (t) => (/^(?:(?:quais|que) (?:estados|condicoes|debuffs)(?: negativos)? (?:eu )?(?:tenho|estou|to)(?: (?:agora|em mim|com))?|(?:quais (?:sao )?)?(?:os |as )?(?:meus estados|minhas condicoes|meus debuffs)|(?:eu )?(?:estou|to|tenho) (?:com )?(?:algum|alguma) (?:estado|condicao|debuff)(?: negativ[oa])?)$/.test(t) ? { id: 'meusEstados', args: {} } : null),
    (t) => (/^(?:o que (?:eu )?(?:tenho|esta|ta) (?:de )?(?:ligado|ativo|ativado)s?|quais? (?:dos )?(?:meus )?(?:poderes|formas|habilidades)(?: (?:eu )?(?:tenho|estao|tao))? (?:ligad|ativ|ativad)[oa]s?|(?:meus |minhas )?(?:poderes|formas|habilidades) (?:ligad|ativ|ativad)[oa]s)$/.test(t) ? { id: 'ativos', args: {} } : null),
    // 🎒 Listas
    (t) => {
        const m = /^(?:quais (?:sao )?|lista(?:r)? |liste |me lista |mostra |que )?(?:todos |todas )?(?:os |as )?(?:meus |minhas )?(poderes|habilidades|formas|tecnicas|magias|itens|armas|combos|follow ?ups)(?: (?:eu )?(?:tenho|possuo)| da minha ficha)?$/.exec(t);
        if (!m || !/quais|lista|mostra|meus|minhas|tenho|que /.test(t)) return null;
        return { id: 'listar', args: { oque: { poderes: 'poderes', habilidades: 'poderes', formas: 'formas', tecnicas: 'tecnicas', magias: 'tecnicas', itens: 'itens', armas: 'armas', combos: 'combos' }[m[1]] || 'followUps' } };
    },
    // 🆕 O que mudou no app
    (t) => planoDeNovidades(t),
    // 📡 Panorama: a própria ficha, o combate, o Feed e (Mestre) o grupo, de uma vez
    (t) => (/^(?:(?:me )?(?:da |faz |manda )?(?:um |o )?(?:briefing|relatorio|panorama)(?: (?:geral|da mesa|do combate|completo))?|me atualiz[ae]|atualiz[ae] me|o que (?:eu )?perdi|situacao(?: geral| da mesa)?|como (?:estamos|esta a situacao|ta a situacao|esta a mesa|ta a mesa)|status (?:geral|da mesa))$/.test(t) ? { id: 'briefing', args: {} } : null),
    // 📌 Memória da mesa
    (t) => (/^(?:o que (?:e que )?(?:voce |vc )?(?:lembra|guardou|memorizou|gravou|tem (?:guardado|na memoria))(?: da mesa| (?:na )?(?:sua )?memoria)?|(?:quais (?:sao )?|mostra |lista )?(?:os )?fatos(?: (?:memorizados|guardados|da mesa|da memoria))|(?:mostra |ver )?(?:a )?(?:sua |tua )?memoria(?: da mesa)?|o que (?:esta|ta|tem) na (?:sua |tua )?memoria)$/.test(t) ? { id: 'memoria', args: {} } : null),
    (t) => {
        const m = /^(?:o que )?(?:voce |vc )?(?:se )?(?:lembra|sabe)(?: de (?:algo|alguma coisa))? (?:sobre|d[aeo]s?) (.+)$/.exec(t);
        return m && pareceNome(m[1]) ? { id: 'memoria', soSemIA: true, args: { termo: semArtigo(m[1]) } } : null;
    },
    // 📄 Ficha de referência
    (t, ctx) => {
        let m = RE_INDICE_REF.exec(t);
        if (m) { const alvo = pessoaOuEu(m[1], ctx); return alvo === null ? null : { id: 'referencia', args: alvo ? { alvo } : {} }; }
        m = RE_SECAO_REF.exec(t);
        let [secao, de] = m ? [m[1], m[2]] : [];
        if (!m) { m = RE_DIZ_REF.exec(t); if (m) [secao, de] = [m[2], m[1]]; }
        const alvo = m ? pessoaOuEu(de, ctx) : null;
        return alvo === null ? null : { id: 'referencia', args: { secao, ...(alvo ? { alvo } : {}) } };
    },
    // 🖥️ Abrir telas e itens
    (t, ctx) => {
        const m = /^(?:abr[aei]r?|vai|ir|va|entra|entre|leva|me leva|mostra|mostre|me mostra|volta|troca|muda) (?:para |pra |pro |ate |em |no |na )?(.+)$/.exec(t);
        if (!m) return null;
        const d = destinoDe(m[1]);
        if (d) return { id: 'abrir', acao: true, args: d };
        if (!/^(?:abr|mostr|me mostr)/.test(t)) return null;
        const item = acharItemPorNome(ctx.ficha, semArtigo(m[1]).replace(/^(?:meu|minha) /, ''));
        return item ? { id: 'abrir', acao: true, args: { item: item.item.nome } } : null;
    },
    // 🗺️ Mapa
    (t, ctx) => {
        const entre = /^(?:qual (?:e )?)?(?:a )?distancia entre (.+?) e (.+)$/.exec(t) || /^(?:qual (?:e )?)?(?:a )?distancia (?:do|da|de) (.+?) (?:ate|para|pra|pro|ao) (.+)$/.exec(t);
        if (entre) {
            const de = pessoaOuEu(entre[1], ctx);
            const ate = pessoaOuEu(entre[2], ctx);
            if (de === null || ate === null || de === ate) return null;
            return { id: 'distancia', args: ate === '' ? { ate: de } : { ...(de ? { de } : {}), ate } }; // "entre o Bruno e eu" = de mim até ele
        }
        const m = /^(?:qual (?:e )?)?(?:a )?(?:minha )?distancia (?:ate|para|pra|pro|ao|do|da|de) (.+)$/.exec(t)
            || /^(.+?) (?:esta|ta) (?:no|ao|dentro do) (?:meu )?alcance$/.exec(t) || /^(?:eu )?alcanco (.+)$/.exec(t)
            || /^a que distancia (?:esta|ta) (.+)$/.exec(t) || /^(?:o )?quao longe (?:esta|ta) (.+)$/.exec(t);
        const ate = m && !/^quem$/.test(m[1]) ? pessoaOuEu(m[1], ctx) : null;
        return ate ? { id: 'distancia', args: { ate } } : null;
    },
    (t) => (/^(?:quem (?:esta|ta) (?:mais )?(?:perto|proximo|no (?:meu )?alcance|no mapa|na cena)(?: de mim)?|onde (?:esta|ta) (?:todo mundo|cada um|a galera)|posicoes(?: no mapa)?)$/.test(t) ? { id: 'posicoes', args: {} } : null),
    (t, ctx) => {
        const m = /^(?:marca|marque|aponta|aponte|sinaliza)(?:r)? (?:o |a )?(.+?)(?: no mapa)?$/.exec(t);
        const alvo = m && acharPessoa(ctx.nomes, m[1]); // "marca 5 de dano no Bruno" não é um nome: vai para a IA
        return alvo ? { id: 'marcar', acao: true, args: { alvo } } : null;
    },
    (t, ctx) => (ctx.isMestre ? planoDoClima(t) : null),
    // 👥 Mesa
    (t) => (/^(?:quem (?:esta|ta|sao os jogadores) ?(?:na|da)? ?mesa|(?:quais (?:sao )?)?(?:os )?personagens(?: da mesa)?|lista(?:r)? (?:os )?personagens)$/.test(t) ? { id: 'personagens', args: {} } : null),
    (t, ctx) => (ctx.isMestre && /^(?:qual (?:e )?)?(?:o )?poder d[oa] (?:grupo|mesa)$|^como (?:ta|esta) o grupo$/.test(t) ? { id: 'grupo', args: {} } : null),
    // 📜 Lore
    (t) => {
        const m = /^(?:busca|busque|procura|procure|pesquisa|pesquise)(?:r)?(?: por| sobre)? (.+?) (?:na lore|nos registros|na historia)$/.exec(t)
            || /^(?:busca|busque|procura|procure|pesquisa|pesquise)(?:r)? (?:na lore|nos registros|na historia)(?: por| sobre)? (.+)$/.exec(t)
            || /^o que (?:os registros|a lore|a historia) (?:diz|dizem|fala|falam|conta|contam) (?:sobre|d[aeo]) (.+)$/.exec(t);
        return m ? { id: 'lore', args: { termo: semArtigo(m[1]) } } : null;
    },
    // 🎙️ Falas da mesa
    (t) => {
        const m = RE_FALAS.exec(t) || RE_FALARAM.exec(t);
        return m ? planoDeFalas(t, m[1] || m[3], m[2]) : null;
    },
    (t, ctx) => {
        const m = RE_FULANO_FALOU.exec(t);
        if (!m || /^(?:voce|vc|eu|ele|ela|sexta|bb|gente|a gente)$/.test(m[1]) || !pareceNome(m[1])) return null;
        return { ...planoDeFalas(t, m[2] || m[4], m[3], acharPessoa(ctx.nomes, m[1]) || semArtigo(m[1])), soSemIA: true };
    },
    // 💬 Conversa: antes de "quem é", para "quem é você" não virar busca na lore
    (t, ctx) => {
        let c = CONVERSA.find(([, re]) => re.test(t));
        if (!c) variantesDaConversa(t).some((v) => { c = CONVERSA.find(([, re]) => re.test(v)); return !!c; }); // "vlw", "oiii", "kkk boa"
        return c || t === '' ? deConversa({ tipo: c ? c[0] : 'oi', naHora: PAPO_NA_HORA.has(c ? c[0] : 'oi') }, ctx) : null;
    },
    (t, ctx) => {
        const m = /^(?:quem (?:e|eh|foi|era)|me fala d[aeo]|fala d[aeo]) (.+)$/.exec(t);
        if (!m || !pareceNome(m[1])) return null;
        const pessoa = acharPessoa(ctx.nomes, m[1]);
        return { id: 'quem', soSemIA: true, args: { nome: pessoa || semArtigo(m[1]), ...(pessoa ? { daMesa: true } : {}) } };
    },
    // ❔ O que é / o que faz / como funciona
    (t, ctx) => {
        const m = /^(?:(?:me )?(?:explica|explique)(?: (?:o que (?:e|faz)|como funciona))?|o que (?:e|eh|sao|faz|fazem|significa)|(?:me )?(?:explica|diz|diga) o que (?:e|faz)|como (?:funciona|funcionam|e que funciona)|(?:qual (?:e )?a )?regras? (?:de|da|do|das|dos|sobre)|pra que serve|para que serve|(?:me )?(?:fala|fale|conta) (?:sobre|mais sobre)|detalhes d[aeo]|descricao d[aeo]) (.+)$/.exec(t);
        return m ? planoDoAssunto(m[1].replace(/ (?:nesse|neste|no) (?:sistema|rpg|app)$/, ''), ctx) : null;
    },
    // 🎲 Dano padrão por raridade e item do catálogo: "quanto dano tem uma arma rara?", "qual o dano padrão?", "quanto cura a poção de vida?"
    (t, ctx) => {
        if (/\bdano (?:padrao|por raridade|das raridades)\b|^(?:qual (?:e )?(?:o )?|quanto (?:e )?(?:o )?)?(?:de )?dano (?:tem|rola|da|causa|das?|de)?\s*(?:uma?s? )?(?:armas? )?(?:comu[mn]s?|raras?|avancadas?|lendarias?|espiritua[il]s?|fantasmas? nobres?|longu?inus)$/.test(t)) return { id: 'regra', args: { temas: ['dano_raridade'] } };
        const m = /^(?:quanto (?:cura|recupera|restaura)|(?:qual (?:e )?(?:o )?)?(?:dano|efeito|alcance) d[aeo]s?) (?:uma? |a |o )?(.+)$/.exec(t);
        // O que a pessoa já tem na ficha vale antes do genérico.
        const achado = m && !acharItemPorNome(ctx.ficha, m[1]) && acharPorNome(catalogoBase(), m[1]);
        return achado ? { id: 'itemCatalogo', args: { nome: achado.nome } } : null;
    },
    // 🎯 Só um detalhe de algo da ficha: "quanto custa X", "qual o dano da X"
    (t, ctx) => {
        const m = /^(?:quanto custa(?: usar)?|qual (?:e )?(?:o )?(?:custo|dano|alcance|efeito) d[aeo]s?|quais (?:sao )?(?:os )?efeitos d[aeo]s?) (.+)$/.exec(t);
        const achado = m && acharItemPorNome(ctx.ficha, semArtigo(m[1]).replace(/^(?:meu|minha) /, ''));
        return achado ? { id: 'item', args: { item: achado.item.nome } } : null;
    },
    (t) => (/^(?:o que (?:voce |vc )?nao (?:entendeu|soube(?: responder)?)|(?:lista(?:r)? |mostra )?(?:as )?frases que (?:voce |vc )?nao entendeu)$/.test(t) ? { id: 'naoEntendi', args: {} } : null),
    (t) => (/^(?:ajuda|help|comandos|me ajuda|me ajude|o que (?:e que )?(?:voce|vc) faz|o que (?:voce|vc) (?:sabe|consegue|pode) (?:fazer|responder)(?: sem (?:a )?ia)?)$/.test(t) ? { id: 'ajuda', soSemIA: true, args: {} } : null),
];

// 🔁 Continuação curta da consulta anterior: "e a mana?", "e do Bruno?", "e a aura dele?". `anterior`: o plano que ela acabou de responder.
const COM_ALVO = ['vital', 'resumo', 'poder'];
function planoDaContinuacao(t, anterior, ctx) {
    if (!anterior || !anterior.id || t.length > 60) return null;
    const a = anterior.args || {};
    // 📄 "continua": a parte seguinte da ficha de referência que ela acabou de mostrar.
    if (anterior.id === 'referencia' && a.secao && /^(?:continua|continue|continuar|mais|le mais|mostra mais|proxima(?: parte| pagina)?|(?:e )?o resto)$/.test(t)) return { id: 'referencia', args: { ...a, parte: (Number(a.parte) || 1) + 1 } };
    if (!/^e /.test(t)) return null;
    const resto = t.slice(2).trim();
    const vital = new RegExp(`^(?:a |o )?(?:minha |meu )?(?:de )?${V}( del[ea]| d[aeo]s? .+)?$`).exec(resto);
    if (vital && COM_ALVO.includes(anterior.id)) {
        const de = String(vital[2] || '').trim();
        const alvo = !de || /^del[ea]$/.test(de) ? (/^(?:a |o )?(?:minha|meu) /.test(resto) ? '' : a.alvo || '') : pessoaOuEu(de, ctx);
        return comAlvo('vital', { vital: VITAIS[vital[1]] }, alvo);
    }
    if (/^(?:a |o )?(?:minha|meu|eu|a minha|o meu)$/.test(resto) && COM_ALVO.includes(anterior.id)) return { id: anterior.id, args: { ...a, alvo: '' } };
    const pessoa = acharPessoa(ctx.nomes, resto.replace(/^(?:a|o) (?=d[aeo] )/, ''));
    if (pessoa && COM_ALVO.includes(anterior.id)) return { id: anterior.id, args: { ...a, alvo: pessoa } };
    if (pessoa && anterior.id === 'distancia') return { id: 'distancia', args: { ...(a.de ? { de: a.de } : {}), ate: pessoa } };
    return null;
}

// O pedido vira { id, args, acao?, soSemIA? } ou null (vai para a IA).
// ctx: { ficha (null = dados da mesa desligados), nomes (personagens que quem pergunta conhece), isMestre, semIA,
//        anterior (plano da última resposta local, para "e a mana?"), compendio (overridesDoCompendio da mesa),
//        daVez ({ dela: a última resposta foi do app, sem IA; iaPerguntou: foi da IA e terminou perguntando; rolou: foi um dado; comOpcoes }) }.
export function entenderLocal(texto, { ficha = null, nomes = [], isMestre = false, semIA = false, anterior = null, compendio = null, daVez = null } = {}) {
    const original = String(texto || '').trim();
    if (!original || /\n/.test(original)) return null;
    const recado = planoDoRecado(original, nomes);
    if (recado) return recado;
    if (semIA && PEDE_CUIDADO.test(simplificar(original))) return { id: 'cuidado', soSemIA: true, args: {} };
    const memorizar = planoDeMemorizar(original, { isMestre: !!isMestre, semIA: !!semIA });
    if (memorizar) return memorizar.soSemIA && !semIA ? null : memorizar;
    if (original.length > LIMITE_PEDIDO || (original.match(/\?/g) || []).length > 1) return null;
    const t = limparPedido(original);
    const ctx = { ficha, nomes, isMestre: !!isMestre, semIA: !!semIA, compendio, anterior, daVez: daVez || {}, disseSim: /^(?:sim|ss?|isso|aham|uhum|quero|claro)\b/.test(t) };
    const continua = planoDaContinuacao(t, anterior, ctx);
    if (continua) return continua;
    const sorte = planoDeSorte(t, original);
    if (sorte) return sorte.soSemIA && !semIA ? null : sorte;
    const conta = lerConta(original);
    if (conta && (semIA || !ctx.daVez.iaPerguntou)) return { id: 'conta', args: conta };
    // 💬 "o que achou?", "tá aí?", "que horas são?": antes do que precisa da IA ("acha", "por que", "opinião").
    const chamando = simplificar(original).replace(VOCATIVO_NO_FIM, '').replace(ENFEITES[0], '').trim(); // "tá aí?" sem perder o "aí"
    const quando = { deContexto: ctx.semIA || !!ctx.daVez.dela };
    const papo = planoDeConversa(chamando, quando) || planoDeConversa(t, quando);
    if (papo) { const p = deConversa(papo, ctx); return p.soSemIA && !semIA ? null : p; }
    // ⚖️ Conta que o app sabe fazer (o mais forte, comparar, avaliar, dica do turno).
    const analise = planoDeAnalise(t, { ficha, achar: (nome) => acharItemPorNome(ficha, nome) });
    if (analise) return analise.soSemIA && !semIA ? null : analise;
    if (PRECISA_DE_IA.test(t)) return ctx.isMestre ? planoDoClima(t) : null;
    for (const padrao of PADROES) {
        const plano = padrao(t, ctx);
        if (plano) return plano.soSemIA && !semIA ? null : plano;
    }
    // Sem IA: um nome solto ("fênix verde", "sangrando", "logia") também vale como pergunta.
    return semIA ? planoDoAssunto(t, ctx) : null;
}

// Não está na ficha nem nas regras, mas pode estar na ficha de referência: "o que faz o Punho de Brasa?". Só sem a IA e depois de
// entenderLocal não achar nada; `talvez` = responderLocal devolve null se o título não existir lá (a pergunta segue o caminho normal).
export function talvezNaReferencia(texto) {
    const original = String(texto || '').trim();
    if (!original || original.length > LIMITE_PEDIDO || /\n/.test(original)) return null;
    const m = /^(?:(?:me )?(?:explica|explique|mostra|mostre)|o que (?:e|eh|faz|fazem)|como (?:funciona|funcionam)|(?:me )?(?:fala|fale) (?:sobre|d[aeo]s?)|detalhes d[aeo]s?|descricao d[aeo]s?|quanto custa|qual (?:e )?(?:o )?(?:custo|dano|alcance|efeito) d[aeo]s?) (.+)$/.exec(limparPedido(original));
    const secao = m ? semArtigo(m[1]).replace(/^(?:meu|minha) /, '') : '';
    return secao.length >= 4 && pareceNome(secao) ? { id: 'referencia', soSemIA: true, talvez: true, args: { secao } } : null;
}

// Distância de edição curta (até `max`): "esmerada" ~ "esmeralda". Devolve max + 1 quando passa disso.
function distanciaDeLetras(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const atual = [i];
        for (let j = 1; j <= b.length; j++) atual[j] = Math.min(anterior[j] + 1, atual[j - 1] + 1, anterior[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (Math.min(...atual) > max) return max + 1;
        anterior = atual;
    }
    return anterior[b.length];
}
function parecida(a, b) {
    if (a === b) return true;
    const menor = Math.min(a.length, b.length);
    const max = menor >= 8 ? 2 : 1;
    return menor >= 5 && distanciaDeLetras(a, b, max) <= max;
}

// 💡 "Você quis dizer...?": perguntas que ela SABE responder e que lembram o que foi escrito (nomes com erro de digitação, um
// poder citado no meio de uma frase). Até `limite` textos prontos para virar botão.
const ATALHOS_POR_PALAVRA = [
    [/^(?:vida|hp|pv|vitalidade|machucad[oa])$/, 'Quanto de vida eu tenho?'], [/^(?:mana|aura|chakra|energias?)$/, 'Minhas energias'],
    [/^(?:fadiga|cansaco|cansad[oa])$/, 'Qual minha fadiga?'], [/^(?:vez|turnos?|iniciativa)$/, 'De quem é a vez?'],
    [/^(?:estados?|condicoes|debuffs?)$/, 'Quais estados eu tenho?'], [/^(?:combate|luta|batalha|mesa|situacao)$/, 'Me atualiza'],
    [/^(?:poderes|habilidades)$/, 'Quais meus poderes?'], [/^(?:tecnicas?|magias?)$/, 'Quais minhas técnicas?'], [/^(?:itens|armas?|inventario)$/, 'Quais meus itens?'],
    [/^(?:atributos?|forca|destreza|inteligencia|sabedoria|carisma|stamina)$/, 'Quais meus atributos?'], [/^(?:dominios?)$/, 'Quais meus domínios?'], [/^(?:pactos?)$/, 'Quais meus pactos?'], [/^(?:dica|ajuda|estrategia|tatica|jogada)$/, 'Me dá uma dica'],
    [/^(?:mudancas?|mudou|atualizac(?:ao|oes)|novidades?|alterac(?:ao|oes)|versao|updates?)$/, 'Quais as últimas mudanças?'],
    [/^(?:prestigio|pontos)$/, 'Quantos pontos de prestígio eu tenho?'], [/^(?:memoria|lembra)$/, 'O que você lembra?'],
];
export function sugerirLocal(texto, { ficha = null, nomes = [], isMestre = false, compendio = null, limite = 3 } = {}) {
    const palavras = simplificar(String(texto || '').slice(0, 300)).split(' ').filter(p => p.length >= 3 && !VAZIAS.has(p));
    if (!palavras.length) return [];
    const ov = compendio || {};
    const candidatos = [
        ...(ficha ? CAMPOS_ITEM.flatMap(([campo]) => comoLista(ficha[campo]).map(i => [i.nome, `O que faz ${i.nome}?`])) : []),
        ...ESTADOS.map(e => [e.nome, `O que é ${e.nome}?`]),
        ...mesclarCompendio([...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE], ov.classes).map(c => [c.nome, `O que é ${c.nome}?`]),
        ...(Array.isArray(nomes) ? nomes : []).map(n => [n, `Como está ${n}?`]),
    ].filter(([n]) => typeof n === 'string' && n.trim());
    const pontuados = candidatos.map(([nome, frase]) => {
        const doNome = simplificar(nome).split(/[ /]/).filter(p => p.length >= 3 && !VAZIAS.has(p));
        const achadas = doNome.filter(p => palavras.some(x => parecida(x, p)));
        return { frase, nota: achadas.length * 2 < doNome.length || !achadas.some(p => p.length >= 4) ? 0 : achadas.join('').length * (achadas.length / doNome.length) };
    }).filter(c => c.nota > 0).sort((a, b) => b.nota - a.nota).map(c => c.frase);
    const atalhos = ATALHOS_POR_PALAVRA.filter(([re]) => palavras.some(p => re.test(p))).map(([, f]) => f);
    // Só o que ela entende de verdade (sem a IA) vira botão, e nunca a própria pergunta que acabou de falhar.
    const feita = simplificar(texto);
    return [...new Set([...pontuados, ...atalhos])]
        .filter(f => simplificar(f) !== feita && !!entenderLocal(f, { ficha, nomes, isMestre, semIA: true, compendio }))
        .slice(0, limite);
}
