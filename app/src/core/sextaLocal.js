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
import { ESTADOS } from './condicoes.js';
import { TEMAS_REGRAS } from './regrasMesaSexta.js';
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
    new RegExp(` ${VOCATIVO}$`),
    /^(?:por favor|pfv|por gentileza) | (?:por favor|pfv|por gentileza|pra mim|para mim|ai|agora|hein|entao)$/,
    /^(?:entao|e ai|ai|agora|bom(?! dia)|beleza|ok|mas) /,
    /^(?:voce )?(?:pode|consegue|poderia|sabe) (?:me )?(?:dizer|falar|mostrar|informar|contar) /,
    /^(?:eu )?(?:quero|queria|gostaria de|preciso) (?:saber|ver) /,
    /^me (?:diz|diga|fala|fale|mostra|mostre|informa|informe|conta|conte|explica|explique) (?=(?:o que|quant|qual|quais|quem|onde|como|se|a minha|o meu|minha|meu|as minhas|os meus|minhas|meus) ?)/,
];
// Tira "Sexta,", "por favor", "me diz"... em volta do pedido.
const SAUDACAO = /^(?:bom dia|boa tarde|boa noite|e ai|eai)$/;
export function limparPedido(texto) {
    let t = simplificar(texto);
    for (let i = 0; i < 4; i++) {
        const antes = t;
        if (SAUDACAO.test(t)) break;
        ENFEITES.forEach((re) => { t = t.replace(re, ' ').replace(/\s+/g, ' ').trim(); });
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
    return parcial ? { id: 'item', args: { item: parcial.item.nome } } : null;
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
        const m = /^como (?:ta|esta|anda) (.+)$/.exec(t);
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
    // 🎯 Só um detalhe de algo da ficha: "quanto custa X", "qual o dano da X"
    (t, ctx) => {
        const m = /^(?:quanto custa(?: usar)?|qual (?:e )?(?:o )?(?:custo|dano|alcance|efeito) d[aeo]s?|quais (?:sao )?(?:os )?efeitos d[aeo]s?) (.+)$/.exec(t);
        const achado = m && acharItemPorNome(ctx.ficha, semArtigo(m[1]).replace(/^(?:meu|minha) /, ''));
        return achado ? { id: 'item', args: { item: achado.item.nome } } : null;
    },
    (t) => (/^(?:o que (?:voce |vc )?nao (?:entendeu|soube(?: responder)?)|(?:lista(?:r)? |mostra )?(?:as )?frases que (?:voce |vc )?nao entendeu)$/.test(t) ? { id: 'naoEntendi', args: {} } : null),
    (t) => (/^(?:ajuda|help|comandos|o que (?:voce|vc) (?:sabe|consegue|pode) (?:fazer|responder)(?: sem (?:a )?ia)?)$/.test(t) ? { id: 'ajuda', soSemIA: true, args: {} } : null),
    (t) => (/^(?:oi+|ola|opa|e ai|eai|salve|bom dia|boa tarde|boa noite|tudo bem|(?:muito )?obrigad[oa]|valeu|vlw|tchau|ate mais)$/.test(t) || t === '' ? { id: 'conversa', soSemIA: true, args: { tipo: /obrigad|valeu|vlw/.test(t) ? 'obrigado' : /tchau|ate mais/.test(t) ? 'tchau' : 'oi' } } : null),
];

// 🔁 Continuação curta da consulta anterior: "e a mana?", "e do Bruno?", "e a aura dele?". `anterior`: o plano que ela acabou de responder.
const COM_ALVO = ['vital', 'resumo', 'poder'];
function planoDaContinuacao(t, anterior, ctx) {
    if (!anterior || !anterior.id || !/^e /.test(t) || t.length > 60) return null;
    const a = anterior.args || {};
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
//        anterior (plano da última resposta local, para "e a mana?"), compendio (overridesDoCompendio da mesa) }.
export function entenderLocal(texto, { ficha = null, nomes = [], isMestre = false, semIA = false, anterior = null, compendio = null } = {}) {
    const original = String(texto || '').trim();
    if (!original || /\n/.test(original)) return null;
    const recado = planoDoRecado(original, nomes);
    if (recado) return recado;
    if (original.length > LIMITE_PEDIDO || (original.match(/\?/g) || []).length > 1) return null;
    const t = limparPedido(original);
    const ctx = { ficha, nomes, isMestre: !!isMestre, semIA: !!semIA, compendio };
    const continua = planoDaContinuacao(t, anterior, ctx);
    if (continua) return continua;
    if (PRECISA_DE_IA.test(t)) return ctx.isMestre ? planoDoClima(t) : null;
    for (const padrao of PADROES) {
        const plano = padrao(t, ctx);
        if (plano) return plano.soSemIA && !semIA ? null : plano;
    }
    // Sem IA: um nome solto ("fênix verde", "sangrando", "logia") também vale como pergunta.
    return semIA ? planoDoAssunto(t, ctx) : null;
}
