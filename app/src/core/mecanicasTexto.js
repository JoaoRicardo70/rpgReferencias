// ==========================================
// 🧠 MECÂNICAS NO TEXTO — lógica pura. Lê uma frase comum ("rajada forte de gelo, alcance 8, congela por 2 turnos") e devolve o que
// ela pede nas mecânicas que o app tem. Usado pela Sexta-Feira sem IA para criar (core/criacaoGuiada.js) e ajustar técnicas e poderes.
//
// Só devolve o que está escrito: nada é inventado aqui. O que o texto pede e ainda não tem mecânica vai em `semMecanica`.
// ==========================================
import { ESTADOS, nomeDoEstado } from './condicoes.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { getNivelLimiteDados } from './limiteDados.js';
import { ELEMENTOS_CONHECIDOS } from './sextaFeiraCriacao.js';
import { semAcento } from './sextaLocal.js';
import { ATRIBUTOS_COM_QUANDO, OPCOES_QUANDO, normalizarQuando, normalizarQuandoMultiplicador } from './efeitosCondicionais.js';
import { TIPOS_ARMA } from './requisitosHabilidade.js';
import { EMPURRAO_MAXIMO } from './empurrao.js';

export const METROS_POR_CASA = 1.5;
export const FORCAS = ['leve', 'media', 'forte', 'maxima'];
const num = (s) => parseInt(s, 10);
export const normal = (t) => semAcento(t).replace(/[“”"'‘’`´]/g, '').replace(/[ \t]+/g, ' ').trim();

// ---------- elemento ----------
const NOMES_ELEMENTO = (() => {
    const sistema = ELEMENTOS_SISTEMA.flatMap(e => [e.nome, ...(getNivelLimiteDados(`${e.nome} Verdadeiro`) ? [`${e.nome} ${/^(?:Água|Terra|Energia|Natureza)$/.test(e.nome) ? 'Verdadeira' : 'Verdadeiro'}`] : [])]);
    const vistos = new Set(sistema.map(normal));
    return [...sistema, ...ELEMENTOS_CONHECIDOS.filter(e => !vistos.has(normal(e)) && !/verdadeir/i.test(e))].map(nome => ({ nome, n: normal(nome) })).sort((a, b) => b.n.length - a.n.length);
})();
// Palavras que também são português comum: só contam como elemento logo depois de "elemento" ou no começo do pedido ("de vida").
const AMBIGUOS = new Set(['energia', 'vida', 'morte', 'vazio', 'som', 'cal', 'caos', 'calor', 'velocidade', 'natureza', 'neutro', 'zona', 'criacao', 'destruicao', 'cinetico', 'mineral', 'vapor', 'poeira', 'areia', 'ki']);
// A resposta é (só) um elemento? "fogo", "elemento gelo", "raio verdadeiro".
export function elementoDaResposta(texto) {
    const t = normal(texto).replace(/[.!?]+$/, '').replace(/^(?:o )?(?:elemento )?(?:d[aeo]s? )?/, '').replace(/ verdadeir[oa]$/, ' verdadeiro');
    const achado = NOMES_ELEMENTO.find(e => e.n.replace(/ verdadeir[oa]$/, ' verdadeiro') === t);
    return achado ? achado.nome : null;
}
function elementoNoTexto(t) {
    // O primeiro citado vale; no mesmo ponto, o nome mais longo ("fogo verdadeiro" antes de "fogo").
    let melhor = null;
    for (const { nome, n } of NOMES_ELEMENTO) {
        const m = new RegExp(`(^|[^a-z])((?:elemento |^)?(?:d[aeo] )?)${n.replace(/verdadeir[oa]$/, 'verdadeir[oa]')}(?![a-z])${n === 'raio' ? '(?! (?:de |com )?\\d)' : ''}`).exec(t);
        if (!m) continue;
        if (AMBIGUOS.has(n) && !/elemento /.test(m[2]) && !(m.index === 0 && /d[aeo] /.test(m[2]))) continue;
        const pos = m.index + m[1].length + m[2].length;
        if (!melhor || pos < melhor.pos) melhor = { nome, pos };
    }
    return melhor ? melhor.nome : null;
}

// ---------- estados ----------
const VERBOS_ESTADO = [
    ['sangrando', /\bsangr\w*/], ['queimado', /\bqueim\w*|\bincendei\w*|\bincendi\w*/], ['envenenado', /\benvenen\w*/], ['criogenia', /\bcongel\w*|\bcriogeni\w*/],
    ['lento', /\blent[oa]s?\b|\blentidao\b|\bdesacelera\w*/], ['imobilizado', /\bimobiliz\w*|\bprende\b|\bprender\b|\benraiz\w*/], ['incapacitado', /\bincapacit\w*/],
    ['vulneravel', /\bvulneravel\b|\bvulnerab\w*/], ['amedrontado', /\bamedront\w*|\bassust\w*|\bda medo\b|\bcausa medo\b/], ['enlouquecido', /\benlouquec\w*|\bloucura\b/],
    ['necrosado', /\bnecros\w*/], ['cego', /\bceg[aou]\w*/], ['surdo', /\bsurd[oa]\b|\bensurdec\w*/], ['petrificado', /\bpetrific\w*/], ['charmado', /\bcharm\w*|\bencanta\b|\bseduz\w*/],
    ['provocado', /\bprovoca\b|\bprovocad[oa]\b/], ['paralisado', /\bparalis\w*/], ['atordoado', /\batordo\w*|\bstun\w*/], ['emchoque', /\bem choque\b/], ['eletrizado', /\beletriz\w*|\beletrocut\w*/],
    ['caido', /\bderrub\w*|\bcaid[oa]\b/], ['sufocado', /\bsufoc\w*|\basfixi\w*/], ['agarrado', /\bagarr\w*/], ['fraco', /\benfraque\w*|\b(?:deixa|fica|adiciona|coloca|aplica|causa|estado) (?:o alvo |ele |ela )?frac[oa]\b|\bfraco por \d/], ['debilitado', /\bdebilit\w*/],
    ['intimidado', /\bintimid\w*/], ['apavorado', /\bapavor\w*/], ['banido', /\bban(?:e|ir|ido|ida|imento)\b/], ['dormindo', /\bdorm\w*|\badormec\w*|\bsono\b/], ['mudo', /\b(?:deixa|fica) (?:o alvo |ele |ela )?mud[oa]\b|\bsilenci\w*/],
    ['exausto', /\bexaust\w*/], ['dilacerante', /\bdilacer\w*/], ['desarmado', /$^/],
];
const VALIDOS = new Set(ESTADOS.map(e => e.id));
const NOME_COMUM = new Set(['fraco', 'mudo']); // "golpe fraco", "muda": o nome sozinho só vale se for a frase inteira
function padraoDoEstado(e) {
    const doVerbo = VERBOS_ESTADO.find(([id]) => id === e.id);
    const nomes = NOME_COMUM.has(e.id) ? [`^ *${e.id} *$`] : normal(e.nome).split('/').filter(n => n.length > 3).map(n => `\\b${n.replace(/[^a-z0-9 ]/g, '.')}\\b`);
    return new RegExp([...(doVerbo ? [doVerbo[1].source] : []), ...nomes].join('|') || '$^');
}
const TESTES = [['forca', 'forca'], ['destreza', 'destreza'], ['constituicao', 'constituicao'], ['sabedoria', 'sabedoria'], ['inteligencia', 'inteligencia'], ['stamina', 'stamina'], ['carisma', 'carisma'], ['energia esp\\w*', 'energiaEsp']];
const atributoDoTeste = (t) => (TESTES.find(([re]) => new RegExp(`(?:teste|resist\\w*|salvaguarda|save)(?: \\w+){0,2} (?:de |com |em )?(?:a |o )?${re}\\b`).test(t)) || [])[1] || null;
const turnosDe = (t) => { const m = /\b(?:por|durante|dura) (\d{1,2}) ?(?:turnos?|rodadas?)|\b(\d{1,2}) ?(?:turnos?|rodadas?)\b(?! de recarga)/.exec(t); return m ? num(m[1] || m[2]) : 0; };
const ESTADO_NEUTRO = new Set(['escondido', 'invisivel', 'escalando', 'correndo', 'flanqueado', 'fintado', 'presa', 'surpreso']);

function lerEstados(bruto) {
    const t = bruto.replace(/\b(?:mais|menos) (?:fraco|lento|exausto|surdo|cego)\b/g, ' '); // "mais fraco" fala da força, não do estado
    const partes = t.split(/[,;\n]| e (?=\D)/);
    const geral = turnosDe(t);
    const pedidos = [];
    const tirados = [];
    partes.forEach((p) => {
        ESTADOS.forEach((e) => {
            if (!VALIDOS.has(e.id) || (e.id === 'cegosurdo' && !/cego ?\/? ?surdo/.test(p)) || pedidos.some(x => x.id === e.id)) return;
            if (ESTADO_NEUTRO.has(e.id) && !new RegExp(`\\b(?:deixa|fica|estado) (?:o alvo |ele )?${normal(e.nome)}\\b`).test(p)) return;
            const padrao = padraoDoEstado(e);
            if (!padrao.test(p)) return;
            // "sem queimar", "tira o queimado": a negação vem logo antes ("envenena sem área" não nega o veneno).
            if (new RegExp(`\\b(?:sem|nao|imunes?|imunidade|tira|tire|tirar|remove|remova|remover) (?:\\S+ ){0,2}?(?:${padrao.source})`).test(p)) { tirados.push(e.id); return; }
            const cargas = /\b(\d{1,2}) ?(?:x|cargas?|stacks?|acumulos?)\b|\bx ?(\d{1,2})\b/.exec(p);
            const atributo = atributoDoTeste(p) || atributoDoTeste(t);
            const cd = /\bcd ?(\d{1,3})\b/.exec(p) || /\bcd ?(\d{1,3})\b/.exec(t);
            const turnos = turnosDe(p) || geral;
            pedidos.push({
                id: e.id, ...(cargas ? { stacks: num(cargas[1] || cargas[2]) } : {}), ...(turnos ? { duracao: String(turnos) } : {}),
                ...(atributo && cd ? { teste: { atributo, cd: num(cd[1]) } } : {}), ...(/\bcritic/.test(p) ? { apenasCritico: true } : {}),
            });
        });
    });
    return { estados: pedidos, tirados };
}

// ---------- condições ("quando" de core/efeitosCondicionais.js) ----------
const estadoCitado = (t) => (ESTADOS.find(e => !ESTADO_NEUTRO.has(e.id) && padraoDoEstado(e).test(t)) || {}).id;
const ARMAS = TIPOS_ARMA.map(a => a.id).sort((a, b) => b.length - a.length);
const SUJEITO_ALVO = '(?:o |os |um |uma )?(?:alvos?|inimig\\w*|oponentes?|adversari\\w*)';
// Trechos que dizem QUANDO o bônus vale. Cada um vira um marcador no texto, para o estado ou a % da condição não virar efeito do golpe.
// "não estiver sangrando" e "sangrando ou queimado" não existem como condição: saem inteiros do texto e o bônus fica de fora.
// O estado tem de vir logo depois: pega o menor trecho que nomeia um (até 3 palavras), sem engolir o resto da frase.
function comEstado(resto, id, jaNegado = false) {
    const palavras = resto.split(' ');
    const NAO = /\b(?:nao|sem|nunca|nem)\b/;
    const podeNegar = NAO.test(resto.split(/[,;]/)[0].split(' ').slice(0, 3).join(' '));
    for (let n = 1; n <= (podeNegar ? 5 : 3) && n <= palavras.length; n++) {
        const trecho = palavras.slice(0, n).join(' ');
        const e = estadoCitado(trecho);
        if (e) {
            const usou = trecho.replace(/[,;.].*$/, '').length;
            const ou = /^ ou (?:com )?(\S+?)(?=[,;.]|\s|$)/.exec(resto.slice(usou));
            if (jaNegado || NAO.test(trecho) || (ou && estadoCitado(ou[1]))) return { fora: true, usou: usou + (ou ? ou[0].length : 0) };
            return { quando: `${id}:${e}`, usou };
        }
        if (/[,;]/.test(trecho)) return null;
    }
    return null;
}
const CONDICOES = [
    [new RegExp(`\\b(?:contra|quando|se|em|enquanto) ${SUJEITO_ALVO} (?:estiver(?:em)? |esta |que estiver |que esta |com |tiver |tem )?(?:com )?(?:a )?(?:vida )?(?:abaixo de|com menos de|menos de) (\\d{1,2}) ?%(?: d[ae] vida| de hp)?`), m => `alvo_vida_abaixo:${m[1]}`],
    [new RegExp(`\\b(?:contra|quando|se|em|enquanto) ${SUJEITO_ALVO} (?:estiver(?:em)? |com |tiver )?(?:com )?(?:algum |um )?(?:debuffs?|estados? negativos?)`), () => 'alvo_com_debuff'],
    [new RegExp(`\\b(?:contra|quando|se|em|enquanto) ${SUJEITO_ALVO} (?:(?:que )?(?:estiver(?:em)?|esta|estao|tiver(?:em)?|ficar) )?(?:com )?`), (m, resto) => comEstado(resto, 'alvo_com_estado')],
    [/\b(?:quando|se|enquanto) (?:eu )?((?:nao|nunca) )?(?:estiver|estou|ficar) (?:com )?/, (m, resto) => comEstado(resto, 'eu_com_estado', !!m[1])],
    [new RegExp(`\\b(?:empunhando|segurando|usando|quando usar|com) (?:uma? |o |a )?(${ARMAS.map(a => semAcento(a)).join('|')})s?\\b`), m => `empunhando_arma:${m[1]}`],
    [/\bempunhando (?:uma )?arma\b/, () => 'empunhando_arma'],
    [/\b(?:no|so no) primeiro (?:ataque|golpe)(?: do (?:meu )?turno)?\b/, () => 'primeiro_ataque_do_turno'],
    [/\b(?:em (?:ataques?|golpes?)|quando (?:eu )?atac(?:ar|o)) com vantagem\b/, () => 'ataque_com_vantagem'],
    [/\b(?:contra )?(?:alvos?|inimig\w*|quem) que (?:ainda )?nao agi(?:u|ram)\b/, () => 'alvo_nao_agiu'],
    [/\b(?:se|quando|enquanto) (?:eu )?(?:nao me mover|nao me movi|ficar parad[oa]|estiver parad[oa])\b/, () => 'nao_me_movi'],
    [/\b(?:depois de|apos|com) (\d{1,2}) combos?(?: finalizados?)?\b/, m => `combos_finalizados:${m[1]}`],
    [/\bem (?:ataques?|golpes?) (?:de )?corpo ?a ?corpo\b/, () => 'golpe_corpo_a_corpo'],
    [/\bem (?:ataques?|golpes?) a distancia\b/, () => 'golpe_a_distancia'],
    [/\b(?:so |apenas )?(?:em|durante o) combate\b/, () => 'em_combate'],
];
function separarCondicoes(t) {
    const condicoes = [];
    let texto = t.replace(/\b(menos d[ea]|abaixo d[ea]) metade (?=da vida\b)/g, 'menos de 50% ');
    CONDICOES.forEach(([re, ler]) => {
        const m = re.exec(texto);
        const lida = m ? ler(m, texto.slice(m.index + m[0].length)) : null;
        if (lida && lida.fora) { texto = `${texto.slice(0, m.index)} condicaofora ${texto.slice(m.index + m[0].length + lida.usou)}`.replace(/ +/g, ' '); return; }
        const quando = lida ? normalizarQuando(lida.quando || lida) : null;
        if (!quando) return;
        condicoes.push(quando);
        texto = `${texto.slice(0, m.index)} qq${condicoes.length - 1}qq ${texto.slice(m.index + m[0].length + (lida.usou || 0))}`.replace(/ +/g, ' ');
    });
    return { texto, condicoes };
}
const INOFENSIVAS = /^(?:em_combate|empunhando_arma|golpe_)/;
const condicaoDe = (p, condicoes) => { const m = /\bqq(\d+)qq\b/.exec(p); return m ? condicoes[num(m[1])] : ''; };

// ---------- ao acertar (core/aoAcertar.js) e empurrão (core/empurrao.js) ----------
const ENERGIA = '(mana|aura|chakra|corpo|energia)';
const energiaLida = (e) => (!e || e === 'energia' ? 'mana' : e);
const LIMITAR = (v, min, max) => Math.max(min, Math.min(max, v));
// [padrão, leitura → item do aoAcertar]. O trecho lido sai do texto: "rouba 10% de mana" não é custo, "se cura ao acertar" não é cura.
const AO_ACERTAR = [
    [new RegExp(`\\b(rouba|suga|drena|absorve|roubo|dreno)\\w* (?:de )?(?:ate )?(?:(\\d{1,3}) ?% )?(?:d[aeo]s? |a |o )?${ENERGIA}(?: d[aeo]s? (?:alvos?|inimig\\w*)| dele)?(?: (?:em |de )?(\\d{1,3}) ?%)?`), m => ({ tipo: 'drenarEnergiaAlvo', modo: 'percMax', valor: LIMITAR(num(m[2] || m[4] || 10), 1, 100), energia: energiaLida(m[3]), ...(/^(?:dren)/.test(m[1]) ? {} : { roubar: true }) })],
    [/\b(?:rouba|suga|drena|absorve|roubo|dreno)\w* (?:de )?(?:(\d{1,3}) ?% )?(?:d[ae] |a )?vida(?: d[aeo]s? (?:alvos?|inimig\w*)| dele)?(?: (?:em |de )?(\d{1,3}) ?%)?|\bvampir\w*(?: (?:de )?(\d{1,3}) ?%)?/, m => ({ tipo: 'curarAtacante', modo: 'percMax', valor: LIMITAR(num(m[1] || m[2] || m[3] || 5), 1, 100) })],
    [/\b(?:se cura|me cura|cura (?:quem (?:usa|acerta|ataca)|o usuario)|recupera|regenera|cura) (?:em |de |ate )?(?:(\d{1,3}) ?% )?(?:d[ae] )?(?:vida )?(?:ao acertar|por (?:golpe|acerto|ataque)|a cada (?:golpe|acerto|ataque)|quando acerta)/, m => ({ tipo: 'curarAtacante', modo: 'percMax', valor: LIMITAR(num(m[1] || 5), 1, 100) })],
    [new RegExp(`\\b(?:recupera|restaura|devolve|ganha|regenera) (?:(\\d{1,3}) ?% )?(?:d[ae] )?${ENERGIA} (?:ao acertar|por (?:golpe|acerto|ataque)|a cada (?:golpe|acerto|ataque)|quando acerta)`), m => ({ tipo: 'energiaAtacante', modo: 'percMax', valor: LIMITAR(num(m[1] || 5), 1, 100), energia: energiaLida(m[2]) })],
    [/\b(?:executa|execucao|mata na hora)\b[^,;]{0,30}?(?:abaixo de|menos de|ate|de|em|com) (\d{1,2}) ?%(?: d[ae] vida| de hp)?|\bfinaliza (?:o |os )?(?:alvos?|inimig\w*|quem)\b[^,;]{0,25}?(?:abaixo de|menos de) (\d{1,2}) ?%(?: d[ae] vida| de hp)?|\bexecuta (?:o )?(?:alvo|inimigo)\b/, m => ({ tipo: 'executarAlvo', valor: LIMITAR(num(m[1] || m[2] || 10), 1, 100) })],
    [new RegExp(`\\b(?:ao acertar|quando acert\\w+|a cada (?:golpe|acerto|ataque)),? (?:\\w+ )?(?:recupera|restaura|devolve|ganha|regenera) (?:(\\d{1,3}) ?% )?(?:d[ae] )?${ENERGIA}\\b`), m => ({ tipo: 'energiaAtacante', modo: 'percMax', valor: LIMITAR(num(m[1] || 5), 1, 100), energia: energiaLida(m[2]) })],
    [/\b(?:ao acertar|quando acert\w+|a cada (?:golpe|acerto|ataque)),? (?:se |me )?(?:cura|recupera|regenera) (?:em |de )?(?:(\d{1,3}) ?%)?(?: d[ae])?(?: vida\b)?/, m => ({ tipo: 'curarAtacante', modo: 'percMax', valor: LIMITAR(num(m[1] || 5), 1, 100) })],
    [/\b(?:repete|volta|retorna) (\d{1,3}) ?% d[oe] dano\b(?: no (?:proximo )?turno(?: seguinte)?)?|\b(\d{1,3}) ?% d[oe] dano (?:volta|se repete|repete)\b(?: no (?:proximo )?turno(?: seguinte)?)?/, m => ({ tipo: 'repetirDanoAlvo', valor: LIMITAR(num(m[1] || m[2]), 1, 100) })],
    [/\b(?:reduz|corta|diminui) a cura (?:d[oe]s? (?:alvos?|inimig\w*)|dele)(?: (?:em|de) (\d{1,2}) ?%| (?:pela|na) metade)?/, (m, turnos) => ({ tipo: 'reduzirCuraAlvo', fator: Math.round((1 - LIMITAR(num(m[1] || 50), 1, 99) / 100) * 100) / 100, duracao: turnos || 2 })],
];
const ALVO_DITO = '(?:o |os |um |todos os )?(?:alvos?|inimig\\w*|oponentes?|adversari\\w*|ele|eles|quem|todos|todo mundo|tudo|cara)\\b';
const NUMERO_DITO = '(?:em |por |a |ate |de )?\\d';
// "puxa a espada", "atrai a atenção", "afasta o mal" não empurram ninguém: precisa dizer quem, quanto, ou parar ali.
const EMPURRA = new RegExp(`\\b(empurr\\w*|(?:puxa\\w*|atrai)(?=$|[,;.]| (?:e|para|pra|com)\\b| ${ALVO_DITO}| ${NUMERO_DITO})|(?:repele\\w*|afasta)(?=$|[,;.]| ${ALVO_DITO}| ${NUMERO_DITO})|arremessa o alvo|joga (?:o alvo|o inimigo|ele) (?:longe|para tras)|lanca (?:o alvo|o inimigo|ele) (?:longe|para tras))\\b(?: ${ALVO_DITO})?(?: (?:em |por |a |ate |de )?(\\d{1,3}(?:[.,]\\d)?) ?(casas?|quadrados?|m(?:etros?)?)?\\b(?! ?(?:turnos?|%|d\\d)))?`);
// "não empurra", "imune a empurrão", "nunca rouba vida", "não pode ser empurrado".
const NEGADO = /\b(?:sem|nao|nunca|nem|imun\w+ a|resist\w+ a|evita)(?: (?:pode|deve|ser|se|o|a|os|as|me|te|ele|ela|alvo))* $/;
const EMPURRAO_PADRAO = 3;
function separarGolpe(t) {
    const aoAcertar = [];
    let texto = t;
    const turnos = turnosDe(t);
    AO_ACERTAR.forEach(([re, ler]) => {
        const m = re.exec(texto);
        // "escudo que absorve 30% da vida" protege, não rouba.
        if (m && /^absorve/.test(m[0]) && /\b(?:escudo|barreira|protecao)\b/.test(t)) return;
        if (!m || NEGADO.test(texto.slice(0, m.index))) return;
        aoAcertar.push(ler(m, turnos));
        texto = `${texto.slice(0, m.index)} ${texto.slice(m.index + m[0].length)}`;
    });
    // "não empurra, puxa 2 casas": vale o primeiro que não foi negado.
    const e = [...texto.matchAll(new RegExp(EMPURRA.source, 'g'))].find(x => !NEGADO.test(texto.slice(0, x.index)));
    let empurrao = null;
    if (e) {
        const n = e[2] ? parseFloat(e[2].replace(',', '.')) : EMPURRAO_PADRAO;
        empurrao = { casas: LIMITAR(Math.round(/^m/.test(e[3] || '') ? n / METROS_POR_CASA : n), 1, EMPURRAO_MAXIMO), puxa: /^(?:pux|atrai)/.test(e[1]) };
        texto = `${texto.slice(0, e.index)} ${texto.slice(e.index + e[0].length)}`;
    }
    return { texto: texto.replace(/ +/g, ' '), aoAcertar, empurrao };
}

// ---------- bônus ----------
const ALVOS_BONUS = [
    ['acerto', 'acerto', 'base'], ['evasiva|esquiva', 'evasiva', 'base'], ['resistencia', 'resistencia', 'base'], ['ca|classe de armadura|defesa', 'ca', 'base'],
    ['forca', 'forca', 'base'], ['destreza', 'destreza', 'base'], ['inteligencia', 'inteligencia', 'base'], ['sabedoria', 'sabedoria', 'base'], ['carisma', 'carisma', 'base'],
    ['stamina', 'stamina', 'base'], ['constituicao', 'constituicao', 'base'], ['energia espiritual|energia esp', 'energiaEsp', 'base'], ['todos os (?:atributos|status)', 'todos_status', 'base'],
    ['vantage(?:m|ns)', 'vantagem', 'base'], ['iniciativa', 'iniciativa', 'base'], ['movimento|deslocamento', 'movimento', 'base'], ['margem (?:de )?critic[oa]', 'margem_critico', 'base'],
    ['reducao (?:de|do) dano|dano recebido', 'reducao_dano', 'base'], ['(?:reducao (?:de|do) )?custo(?: das tecnicas)? a menos|reducao (?:de|do) custo', 'todas_energias', 'reducaocusto'],
    ['cura recebida', 'vida', 'cura_percentual'],
];
const TIPO_MULT = [['mformas', /\bformas?\b/], ['mabs', /\babsolut[oa]\b/], ['munico', /\bunic[oa]\b/], ['mgeral', /\bgeral\b/], ['mbase', /\bbase\b/]];
const SOBRE_O_ALVO = /\b(?:alvos?|inimig\w*|adversari\w*|oponentes?|dele|dela)\b/;
const SO_CONDICAO = /^\s*(?:(?:qq\d+qq|condicaofora)(?:\s+sem (?:custo|area))?|(?:contra|quando|se|enquanto|caso|em)\b[^+]*)\s*$/;
const TEM_BONUS = new RegExp(`\\b(?:${ALVOS_BONUS.map(([a]) => a).join('|')})\\b.{0,20}\\d|\\d.{0,20}\\b(?:${ALVOS_BONUS.map(([a]) => a).join('|')})\\b|\\bx ?\\d|\\d ?x\\b|\\bd\\d`);
// "contra alvos sangrando, acerto +3": a condição veio antes da vírgula e vale para o pedaço seguinte.
function juntarCondicao(partes) {
    return partes.reduce((acc, p) => {
        const antes = acc[acc.length - 1];
        if (antes !== undefined && SO_CONDICAO.test(antes) && !TEM_BONUS.test(antes.replace(/\d+ ?%/g, ''))) return [...acc.slice(0, -1), `${antes} ${p}`];
        return [...acc, p];
    }, []);
}
// Condição escrita que o app não tem ("enquanto estiver voando", "contra demônios", "por combo"): o bônus valeria sempre. Ligar, ativar,
// equipar e durar não contam: é assim que um bônus funciona.
const ENQUANTO_LIGADO = /\b(?:quando|enquanto|se) (?:eu |ela |ele |(?:a |o )(?:forma|poder|habilidade|tecnica|buff|transformacao) )?(?:(?:estiver|estou|esta|for|ficar) )?(?:ligad|ativ|dur|equipad|usa|transformad)\w*/g;
const CONDICAO_DESCONHECIDA = new RegExp(`\\b(?:condicaofora|quando|caso|enquanto|sempre que)\\b|\\bse (?:eu|ele|ela|o|a|um|uma|estiver|ficar|houver|tiver)\\b|\\bpor (?:combo|inimigo|aliado|golpe|acerto|morte|abate|stack|acumulo)\\b|\\bna primeira rodada\\b|\\b(?:a|de) noite\\b|\\bde dia\\b|\\bcontra (?!(?:o |os |um |todos os |qualquer )?(?:alvos?|inimig\\w*|oponentes?|adversari\\w*)(?: *$| (?:por|gast|custo|e|de \\d|\\d|[+-])))`);
function lerBonus(t, condicoes = []) {
    const saida = [];
    const avisos = [];
    const debuffs = []; // o que o ALVO perde ("o alvo perde 3 de resistência")
    let ignoraDefesa = false;
    let condicional = false;
    juntarCondicao(t.split(/[,;\n]| e (?=\D|\d+ ?%? d[aeo] |\+)/)).forEach((p) => {
        const semLugar = !condicaoDe(p, condicoes) && CONDICAO_DESCONHECIDA.test(p.replace(ENQUANTO_LIGADO, ' '));
        const mult = /\bx ?(\d{1,6})\b|\b(\d{1,6}) ?x\b|\b(?:multiplica|multiplicador)\b.{0,30}?\bpor (\d{1,6})\b/.exec(p);
        if (mult && !/\b(?:carga|stack|acumulo)/.test(p) && /\bpoder\b|\bstatus\b|\batributos?\b|\bdano\b|\bmultiplic|\b(?:forca|destreza|inteligencia|sabedoria|carisma|stamina|constituicao|vida)\b/.test(p)) {
            if (!/\bpoder\b/.test(p)) avisos.push('Multiplicador de Status, Dano ou Vida vira Multiplicador de Poder direto: é a regra da mesa.');
            const q = condicaoDe(p, condicoes);
            if (semLugar || (q && !normalizarQuandoMultiplicador(q))) { condicional = true; return; }
            saida.push({ atributo: 'poder_direto', ...(q ? { quando: q } : {}), propriedade: (TIPO_MULT.find(([, re]) => re.test(p)) || ['mult'])[0], valor: num(mult[1] || mult[2] || mult[3]) });
            return;
        }
        if (/\b(?:ignora|quebra|atravessa|perfura|fura)\w*\b.*\b(?:defesa|ca|evasiva|resistencia|armadura)\b/.test(p)) { ignoraDefesa = true; return; }
        const noAlvo = SOBRE_O_ALVO.test(p);
        const quando = condicaoDe(p, condicoes);
        const so = /^(?:e |com |de |um |multiplicador )*(?:x ?(\d{1,6})|(\d{1,6}) ?x)$/.exec(p.trim()); // "Super Saiyajin x50"
        if (so && semLugar) { condicional = true; return; }
        if (so) { saida.push({ atributo: 'poder_direto', propriedade: 'mult', valor: num(so[1] || so[2]) }); return; }
        const extra = /(\d{1,3}d\d{1,4}) (?:de )?dano (?:extra|a mais|adicional|bonus)|(?:dano (?:extra|a mais|adicional)) (?:de )?(\d{1,3}d\d{1,4})/.exec(p);
        if (extra && semLugar) { condicional = true; return; }
        if (extra) { saida.push({ atributo: 'dano_dados', propriedade: 'base', valor: 0, dado: extra[1] || extra[2], ...(quando ? { quando } : {}) }); return; }
        ALVOS_BONUS.forEach(([apelidos, atributo, propriedade]) => {
            const A = `\\b(?:${apelidos})\\b`;
            const m = new RegExp(`([+-]?\\d{1,6}) ?%? ?(?:pontos? )?(?:de |em |no |na |do |da |ao? )?${A}`).exec(p) || new RegExp(`${A} ?(?:d[aeo]s? (?:alvos?|inimig\\w*|adversari\\w*) |del[ea]s? )?(?:em |de |por |para |pra |: ?|= ?)?([+-]?\\d{1,6})(?! ?d\\d| ?turno|\\d)`).exec(p);
            if (!m || /\bteste\b|\bcd\b/.test(p) || saida.some(b => b.atributo === atributo && b.propriedade === propriedade && (b.quando || '') === (quando || ''))) return;
            if (semLugar && !(noAlvo && /\b(?:perde\w*|reduz\w*|diminu\w*|tira\w*|baixa\w*)\b/.test(p))) { condicional = true; return; }
            const perde = num(m[1]) < 0 || /\b(?:perde\w*|reduz\w*|diminu\w*|tira\w*|baixa\w*|menos|cai)\b/.test(p);
            // "+3 de acerto contra o inimigo" é de quem usa; "+5 de evasiva quando o alvo ataca" é uma condição que não dá para montar aqui.
            if (noAlvo && !perde && !/\bcontra (?:o |os |a |as )?(?:alvos?|inimig\w*|adversari\w*|oponentes?)$/.test(p.trim())) { condicional = true; return; }
            if (noAlvo && perde) { if (propriedade === 'base' && ['acerto', 'evasiva', 'resistencia', 'ca'].includes(atributo)) debuffs.push({ atributo, valor: Math.abs(num(m[1])) }); return; }
            if (quando && !ATRIBUTOS_COM_QUANDO.includes(atributo)) { condicional = true; return; } // este atributo não lê condição: valeria sempre
            saida.push({ atributo, propriedade, ...(quando ? { quando } : {}), valor: /\b(?:perde|menos|diminui|reduz)\b/.test(p) && !['reducao_dano', 'todas_energias'].includes(atributo) ? -Math.abs(num(m[1])) : num(m[1]) });
        });
    });
    return { bonus: saida, avisos, debuffs, ignoraDefesa, condicional };
}

// ---------- o que ainda não tem mecânica nestas criações ----------
const SEM_MECANICA = [
    ['teleporte', /\bteleport\w*|\bteletransport\w*/], ['invocar criaturas ou clones', /\binvoca\w*|\bclones?\b|\bsumona\w*/],
    ['perseguir o alvo', /\bteleguiad\w*|\bpersegue\w*/], ['ficar invisível', /\binvisib\w*|\binvisivel\b/],
];

const FUNCOES = [
    ['cura', /\brecupera (?:\d+ ?% )?(?:d?a )?vida\b|\bcura\w*|\bregener\w*|\brestaura (?:a )?vida/], ['escudo', /\babsorve\w* (?:\d+ ?% )?(?:d?o )?dano\b|\bescudos?\b|\bbarreiras?\b|\bproteg\w*|\bprotecao\b|\bmuralha\b/],
    ['teste', /\b(?:o alvo |alvos? |quem )?(?:resist(?:e|em|ir)|salvaguarda|saving)\b|\bteste de (?:resistencia|forca|destreza|constituicao|sabedoria|inteligencia|stamina|carisma)/],
    ['reforco', /\bbuffs?\b|\bfortalec\w*|\breforc\w*|\baumenta (?:o |a |os |as )?(?:acerto|evasiva|esquiva|resistencia|ca|defesa|forca|destreza|poder|atributos|status)|\bbonus (?:de|em)\b/],
    ['ataque', /\bataque\b|\bataca\w*|\bgolpe\b|\bdano\b|\brajada\b|\bsoco\b|\bchute\b|\bcorte\b|\bexplos\w*|\bexplod\w*|\blamina\b|\bbola de\b|\bdispar\w*|\blanca\b|\bperfura\w*|\besmaga\w*/],
];
const PALAVRAS_FORCA = [['maxima', /\b(?:maxim[oa]|devastador[a]?|supremo|suprema|ultimate|definitiv[oa]|no limite|no teto)\b/], ['forte', /\b(?:forte|poderos[oa]|pesad[oa]|potente)\b/], ['media', /\b(?:medi[oa]|moderad[oa]|normal)\b(?! alcance| distancia)/], ['leve', /\b(?:leve|frac[oa]|simples|basic[oa])\b/]];

// Texto → só o que foi pedido: { elemento?, funcao?, forca?, dados?, percentual?, alcance?, area?, alvos?, estados?, tirarEstados?, bonus?, custo?,
// aoAcertar?, empurrao?: { casas, puxa }, debuffs?, energia?, porTurno?, acao?, usosMax?, usosPor?, recarga?, duracao?, valor?, savingAttr?, indesviavel?, imbloqueavel?, verdadeiro?, semMecanica?, avisos? }
export function lerMecanicas(texto) {
    const inteiro = normal(String(texto || '').slice(0, 1500));
    if (!inteiro) return {};
    const golpe = separarGolpe(inteiro);
    const { texto: t, condicoes } = separarCondicoes(golpe.texto);
    const r = {};
    const por = (k, v) => { if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) r[k] = v; };
    por('elemento', elementoNoTexto(t));
    por('aoAcertar', golpe.aoAcertar);
    por('empurrao', golpe.empurrao);
    const { bonus, avisos, debuffs, ignoraDefesa, condicional } = lerBonus(t, condicoes);
    por('bonus', bonus);
    // "cura 20% quando o alvo estiver sangrando": a cura entra, mas a condição não tem onde ficar.
    const sobrou = condicoes.some(q => !INOFENSIVAS.test(q) && !bonus.some(b => b.quando === q));
    por('debuffs', debuffs);
    por('avisos', avisos);
    const semExtra = t.replace(/\d{1,3}d\d{1,4} (?:de )?dano (?:extra|a mais|adicional|bonus)|dano (?:extra|a mais|adicional) (?:de )?\d{1,3}d\d{1,4}/g, ' ');
    const d = /\b(\d{1,3}) ?d ?(\d{1,4})\b/.exec(semExtra);
    if (d && num(d[1]) > 0 && num(d[2]) > 1) r.dados = { qtd: num(d[1]), faces: num(d[2]) };
    const semNegacao = t.replace(/\bnao (?:e |seja )?(?:muito |tao )?(?:forte|poderos[oa]|pesad[oa]|potente)\b/g, 'moderada');
    por('forca', (PALAVRAS_FORCA.find(([, re]) => re.test(semNegacao)) || [])[0]);
    const { estados, tirados } = lerEstados(t);
    por('estados', estados);
    por('tirarEstados', /\bsem (?:nenhum )?(?:estados?|efeitos?)\b|\b(?:tira|tire|remove|remova) (?:todos )?(?:os |o )?(?:estados?|efeitos?)\b/.test(t) ? ['todos'] : tirados);
    // "quebra a barreira", "ignora escudos": é golpe, não proteção.
    const semBonus = semExtra.replace(/\breducao (?:de|do) dano\b|\bdano recebido\b|\bcura recebida\b/g, ' ').replace(/\b(?:quebra|ignora|atravessa|destroi|perfura|fura|rompe|parte|corta|estilhaca)\w* (?:\S+ ){0,3}?(?:escudos?|barreiras?|protecao|muralha|defesas?)\b/g, ' golpe ');
    const funcao = (FUNCOES.find(([, re]) => re.test(semBonus)) || [])[0];
    por('funcao', funcao || (r.bonus ? 'reforco' : r.dados || r.estados || r.debuffs || r.aoAcertar || r.empurrao ? 'ataque' : null));
    if (r.funcao === 'teste') por('savingAttr', atributoDoTeste(t));
    // 💠 Custo antes do "%" da cura: "custo 10%", "gasta 15% de aura", "10% de chakra por turno".
    const c = /\b(?:custo|custa|custando|gasta|gastando|consome)(?: de| em| para| pra| por)? ?(\d{1,3}) ?%?|\b(\d{1,3}) ?% (?:de |da )(?:energia|mana|aura|chakra|corpo)\b|\b(?:mana|aura|chakra|corpo) (\d{1,3}) ?%/.exec(t);
    if (c) r.custo = num(c[1] || c[2] || c[3]);
    if (/\b(?:sem custo|de graca|custo zero|nao gasta|(?:tira|tire|remove|remova) o custo)\b/.test(t)) r.custo = 0;
    por('energia', (/\b(mana|aura|chakra|corpo)\b/.exec(t.replace(/\bcorpo ?a ?corpo\b/g, ' ')) || [])[1]);
    if (/\b(?:por|a cada|todo) turno\b/.test(t) && (c || r.custo !== undefined)) r.porTurno = true;
    const p = /(\d{1,3}) ?%/.exec(c ? t.replace(c[0], ' ') : t);
    if (p && ['cura', 'escudo'].includes(r.funcao)) r.percentual = num(p[1]);
    const v = r.funcao === 'escudo' ? /\b(?:escudo|barreira|protecao|muralha)(?: de| com)? (\d{1,9})(?! ?(?:%|d\d|turno|\d))/.exec(t) : null;
    if (v) r.valor = num(v[1]);
    // 📏 Alcance e área, em casas ("12 metros" = 8 casas).
    const metros = (re) => { const m = re.exec(t); return m ? Math.max(1, Math.round(parseFloat(m[1].replace(',', '.')) / METROS_POR_CASA)) : null; };
    const area = metros(/\b(?:area|raio|explosao)(?: de| com)? (\d{1,4}(?:[.,]\d)?) ?m(?:etros?)?\b/) || num((/\b(?:area|raio)(?: de| com| para| em)? (\d{1,3})\b/.exec(t) || [])[1]) || null;
    if (area) r.area = area;
    else if (/\b(?:sem area|um alvo so|so um alvo|alvo unico)\b/.test(t)) r.area = 0;
    else if (/\bem area\b|\bexplos\w*|\bexplod\w*|\bao redor\b|\bem volta\b|\bvarios (?:alvos|inimigos)\b/.test(t) || /\btodos os (?:alvos|inimigos)\b/.test(inteiro)) r.area = 2;
    const semArea = t.replace(/\b(?:area|raio|explosao)(?: de| com| para| em)? \d{1,4}(?:[.,]\d)? ?(?:m(?:etros?)?\b|quadrados?|casas?)?/g, ' ');
    const alc = (() => { const m = /\b(\d{1,4}(?:[.,]\d)?) ?m(?:etros?)?\b/.exec(semArea); return m ? Math.max(1, Math.round(parseFloat(m[1].replace(',', '.')) / METROS_POR_CASA)) : null; })()
        || num((/\balcance(?: de| em| para| a)? (\d{1,4})\b|\b(\d{1,4}) ?(?:quadrados?|casas?|quad|de alcance)\b/.exec(semArea) || []).slice(1).find(Boolean)) || null;
    if (alc) r.alcance = alc;
    else if (/\bcorpo ?a ?corpo\b|\bde perto\b|\bde toque\b|\bmelee\b/.test(t)) r.alcance = 1;
    else if (/\blongo alcance\b|\balcance longo\b|\bde longe\b|\blonga distancia\b/.test(t)) r.alcance = 12;
    else if (/\bmedio alcance\b|\balcance medio\b|\ba distancia\b|\bmedia distancia\b/.test(t)) r.alcance = 6;
    por('alvos', /\b(?:so|apenas|somente) (?:os |nos )?inimigos\b|\bnao (?:atinge|acerta|pega) (?:os )?aliados\b/.test(t) ? 'inimigos' : /\b(?:os |nos |meus |para )?aliados\b/.test(t) ? 'aliados' : null);
    por('acao', /\bacao bonus\b/.test(t) ? 'bonus' : /\breacao\b/.test(t) ? 'reacao' : /\bacao livre\b/.test(t) ? 'livre' : null);
    // "corta 3 vezes" não é limite de uso: precisa dizer "usos" ou por quanto.
    const usos = /\b(\d{1,2}) ?usos?\b(?: por (cena|descanso|dia|luta|combate))?|\b(\d{1,2}|uma|duas|tres) vez(?:es)? (?:por|a cada) (cena|descanso|dia|luta|combate)/.exec(t);
    if (usos) { const n = usos[1] || usos[3]; r.usosMax = { uma: 1, duas: 2, tres: 3 }[n] || num(n); r.usosPor = /cena|luta|combate/.test(usos[2] || usos[4] || '') ? 'cena' : 'descanso'; }
    const rec = /\brecarga(?: de)? (\d{1,2})\b|\b(\d{1,2}) turnos? de recarga\b/.exec(t);
    if (rec) r.recarga = num(rec[1] || rec[2]);
    por('duracao', turnosDe(t));
    if (!r.duracao) delete r.duracao;
    if (/\bindesviavel\b|\bnao (?:da|pode)(?: para| pra)? (?:esquivar|desviar|ser esquivad[oa])|\bsempre acerta\b/.test(t)) r.indesviavel = true;
    if (/\bimbloqueavel\b|\bnao (?:da|pode)(?: para| pra)? (?:bloquear|ser bloquead[oa])|\bsempre acerta\b/.test(t)) r.imbloqueavel = true;
    if (/\bdano verdadeiro\b|\bignora (?:as )?resistencias?\b/.test(t)) r.verdadeiro = true;
    por('semMecanica', [...SEM_MECANICA.filter(([, re]) => re.test(t)).map(([nome]) => nome), ...(ignoraDefesa || /\b(?:quebra|ignora|atravessa|destroi)\w* (?:\S+ ){0,3}?(?:escudos?|barreiras?)\b/.test(t) ? ['ignorar ou quebrar defesas'] : []), ...(condicional ? ['um bônus que só vale em certa situação'] : sobrou ? ['a condição (o efeito vale sempre)'] : [])]);
    return r;
}

// O mesmo bônus com outra condição é outro bônus ("acerto +2" e "acerto +3 contra alvo sangrando" convivem).
export const mesmoBonus = (a, b) => a.atributo === b.atributo && a.propriedade === b.propriedade && (a.quando || '') === (b.quando || '');

// Junta leituras, da mais antiga à mais nova: a última que disse algo vale. Estados e bônus se somam (o mesmo troca).
export function juntarMecanicas(...leituras) {
    return leituras.filter(Boolean).reduce((acc, x) => {
        const saida = { ...acc, ...x };
        let estados = acc.estados || [];
        if (x.tirarEstados) estados = x.tirarEstados.includes('todos') ? [] : estados.filter(e => !x.tirarEstados.includes(e.id));
        if (x.estados) estados = [...estados.filter(e => !x.estados.some(n => n.id === e.id)), ...x.estados];
        if (estados.length) saida.estados = estados; else delete saida.estados;
        delete saida.tirarEstados;
        if (acc.bonus || x.bonus) saida.bonus = [...(acc.bonus || []).filter(b => !(x.bonus || []).some(n => mesmoBonus(n, b))), ...(x.bonus || [])];
        if (acc.aoAcertar || x.aoAcertar) saida.aoAcertar = [...(acc.aoAcertar || []).filter(e => !(x.aoAcertar || []).some(n => n.tipo === e.tipo && n.energia === e.energia)), ...(x.aoAcertar || [])];
        ['semMecanica', 'avisos'].forEach((k) => { const todos = [...new Set([...(acc[k] || []), ...(x[k] || [])])]; if (todos.length) saida[k] = todos; });
        return saida;
    }, {});
}

// ---------- escrever o que foi lido (resumos, avisos e nome do efeito) ----------
export function textoDoBonus(b) {
    const nome = { poder_direto: 'Poder', todas_energias: 'redução de custo', vida: 'cura recebida', dano_dados: 'dano extra', reducao_dano: 'redução de dano', ca: 'CA' }[b.atributo] || b.atributo.replace(/_/g, ' ');
    if (b.dado) return `${nome} +${b.dado}`;
    if (b.atributo === 'poder_direto') return `${nome} x${b.valor}`;
    return `${nome} ${b.valor >= 0 ? '+' : ''}${b.valor}${['todas_energias', 'vida', 'reducao_dano'].includes(b.atributo) ? '%' : ''}`;
}
export const textoDoBonusInteiro = (b) => `${textoDoBonus(b)}${b.quando ? ` (${textoDoQuando(b.quando)})` : ''}`;
// "em combate", "alvo com Sangrando", "alvo abaixo de 50% da Vida".
export function textoDoQuando(quando) {
    const [id, valor] = String(quando || '').split(':');
    if (!id) return '';
    if (id === 'em_combate') return 'em combate';
    if (id === 'alvo_com_estado') return `contra alvo com ${nomeDoEstado(valor)}`;
    if (id === 'eu_com_estado') return `enquanto você estiver ${nomeDoEstado(valor)}`;
    if (id === 'alvo_vida_abaixo') return `contra alvo abaixo de ${valor}% da Vida`;
    if (id === 'empunhando_arma') return valor ? `empunhando ${valor}` : 'empunhando arma';
    return ((OPCOES_QUANDO.find(o => o.id === id) || {}).rotulo || id.replace(/_/g, ' ')).toLowerCase();
}
const NOME_ENERGIA = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };
export function textoAoAcertar(e) {
    const energia = NOME_ENERGIA[e.energia] || e.energia;
    return {
        curarAtacante: `rouba vida (${e.valor}%)`, energiaAtacante: `recupera ${e.valor}% de ${energia}`, drenarEnergiaAlvo: `${e.roubar ? 'rouba' : 'drena'} ${e.valor}% de ${energia}`,
        executarAlvo: `executa abaixo de ${e.valor}%`, repetirDanoAlvo: `${e.valor}% do dano se repete`, reduzirCuraAlvo: 'corta a cura do alvo', debuffAlvo: `-${e.valor} de ${e.atributo} no alvo`,
    }[e.tipo] || e.tipo;
}
export const textoDoEmpurrao = (e) => `${e.puxa ? 'puxa' : 'empurra'} ${e.casas} casa(s)`;
