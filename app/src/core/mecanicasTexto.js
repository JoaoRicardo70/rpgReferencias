// ==========================================
// 🧠 MECÂNICAS NO TEXTO — lógica pura. Lê uma frase comum ("rajada forte de gelo, alcance 8, congela por 2 turnos") e devolve o que
// ela pede nas mecânicas que o app tem. Usado pela Sexta-Feira sem IA para criar (core/criacaoGuiada.js) e ajustar técnicas e poderes.
//
// Só devolve o que está escrito: nada é inventado aqui. O que o texto pede e ainda não tem mecânica vai em `semMecanica`.
// ==========================================
import { ESTADOS } from './condicoes.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { getNivelLimiteDados } from './limiteDados.js';
import { ELEMENTOS_CONHECIDOS } from './sextaFeiraCriacao.js';
import { semAcento } from './sextaLocal.js';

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
function lerBonus(t) {
    const saida = [];
    const avisos = [];
    const debuffs = []; // o que o ALVO perde ("o alvo perde 3 de resistência")
    let ignoraDefesa = false;
    let condicional = false;
    t.split(/[,;\n]| e (?=\D|\d+ ?%? d[aeo] |\+)/).forEach((p) => {
        const mult = /\bx ?(\d{1,6})\b|\b(\d{1,6}) ?x\b|\b(?:multiplica|multiplicador)\b.{0,30}?\bpor (\d{1,6})\b/.exec(p);
        if (mult && !/\b(?:carga|stack|acumulo)/.test(p) && /\bpoder\b|\bstatus\b|\batributos?\b|\bdano\b|\bmultiplic|\b(?:forca|destreza|inteligencia|sabedoria|carisma|stamina|constituicao|vida)\b/.test(p)) {
            if (!/\bpoder\b/.test(p)) avisos.push('Multiplicador de Status, Dano ou Vida vira Multiplicador de Poder direto: é a regra da mesa.');
            saida.push({ atributo: 'poder_direto', propriedade: (TIPO_MULT.find(([, re]) => re.test(p)) || ['mult'])[0], valor: num(mult[1] || mult[2] || mult[3]) });
            return;
        }
        if (/\b(?:ignora|quebra|atravessa|perfura|fura)\w*\b.*\b(?:defesa|ca|evasiva|resistencia|armadura)\b/.test(p)) { ignoraDefesa = true; return; }
        const noAlvo = SOBRE_O_ALVO.test(p);
        const so = /^(?:e |com |de |um |multiplicador )*(?:x ?(\d{1,6})|(\d{1,6}) ?x)$/.exec(p.trim()); // "Super Saiyajin x50"
        if (so) { saida.push({ atributo: 'poder_direto', propriedade: 'mult', valor: num(so[1] || so[2]) }); return; }
        const extra = /(\d{1,3}d\d{1,4}) (?:de )?dano (?:extra|a mais|adicional|bonus)|(?:dano (?:extra|a mais|adicional)) (?:de )?(\d{1,3}d\d{1,4})/.exec(p);
        if (extra) { saida.push({ atributo: 'dano_dados', propriedade: 'base', valor: 0, dado: extra[1] || extra[2] }); return; }
        ALVOS_BONUS.forEach(([apelidos, atributo, propriedade]) => {
            const A = `\\b(?:${apelidos})\\b`;
            const m = new RegExp(`([+-]?\\d{1,6}) ?%? ?(?:pontos? )?(?:de |em |no |na |do |da |ao? )?${A}`).exec(p) || new RegExp(`${A} ?(?:d[aeo]s? (?:alvos?|inimig\\w*|adversari\\w*) |del[ea]s? )?(?:em |de |por |para |pra |: ?|= ?)?([+-]?\\d{1,6})(?! ?d\\d| ?turno|\\d)`).exec(p);
            if (!m || /\bteste\b|\bcd\b/.test(p) || saida.some(b => b.atributo === atributo && b.propriedade === propriedade)) return;
            const perde = num(m[1]) < 0 || /\b(?:perde\w*|reduz\w*|diminu\w*|tira\w*|baixa\w*|menos|cai)\b/.test(p);
            // "+3 de acerto contra o inimigo" é de quem usa; "+5 de evasiva quando o alvo ataca" é uma condição que não dá para montar aqui.
            if (noAlvo && !perde && !/\bcontra (?:o |os |a |as )?(?:alvos?|inimig\w*|adversari\w*|oponentes?)$/.test(p.trim())) { condicional = true; return; }
            if (noAlvo && perde) { if (propriedade === 'base' && ['acerto', 'evasiva', 'resistencia', 'ca'].includes(atributo)) debuffs.push({ atributo, valor: Math.abs(num(m[1])) }); return; }
            saida.push({ atributo, propriedade, valor: /\b(?:perde|menos|diminui|reduz)\b/.test(p) && !['reducao_dano', 'todas_energias'].includes(atributo) ? -Math.abs(num(m[1])) : num(m[1]) });
        });
    });
    return { bonus: saida, avisos, debuffs, ignoraDefesa, condicional };
}

// ---------- o que ainda não tem mecânica nestas criações ----------
const SEM_MECANICA = [
    ['empurrar ou puxar o alvo', /\bempurr\w*|\bpuxa\w*|\barremessa o alvo|\bjoga (?:o alvo|ele) (?:longe|para)/], ['teleporte', /\bteleport\w*|\bteletransport\w*/], ['invocar criaturas ou clones', /\binvoca\w*|\bclones?\b|\bsumona\w*/],
    ['roubar vida ou energia', /\b(?:rouba|suga|drena|absorve)\w* (?:a |de )?(?:vida|energia|mana|aura|chakra)|\bvampir\w*/], ['perseguir o alvo', /\bteleguiad\w*|\bpersegue\w*/], ['ficar invisível', /\binvisib\w*|\binvisivel\b/],
];

const FUNCOES = [
    ['cura', /\bcura\w*|\bregener\w*|\brestaura (?:a )?vida/], ['escudo', /\bescudos?\b|\bbarreiras?\b|\bproteg\w*|\bprotecao\b|\bmuralha\b/],
    ['teste', /\b(?:o alvo |alvos? |quem )?(?:resist(?:e|em|ir)|salvaguarda|saving)\b|\bteste de (?:resistencia|forca|destreza|constituicao|sabedoria|inteligencia|stamina|carisma)/],
    ['reforco', /\bbuffs?\b|\bfortalec\w*|\breforc\w*|\baumenta (?:o |a |os |as )?(?:acerto|evasiva|esquiva|resistencia|ca|defesa|forca|destreza|poder|atributos|status)|\bbonus (?:de|em)\b/],
    ['ataque', /\bataque\b|\bataca\w*|\bgolpe\b|\bdano\b|\brajada\b|\bsoco\b|\bchute\b|\bcorte\b|\bexplos\w*|\bexplod\w*|\blamina\b|\bbola de\b|\bdispar\w*|\blanca\b|\bperfura\w*|\besmaga\w*/],
];
const PALAVRAS_FORCA = [['maxima', /\b(?:maxim[oa]|devastador[a]?|supremo|suprema|ultimate|definitiv[oa]|no limite|no teto)\b/], ['forte', /\b(?:forte|poderos[oa]|pesad[oa]|potente)\b/], ['media', /\b(?:medi[oa]|moderad[oa]|normal)\b(?! alcance| distancia)/], ['leve', /\b(?:leve|frac[oa]|simples|basic[oa])\b/]];

// Texto → só o que foi pedido: { elemento?, funcao?, forca?, dados?, percentual?, alcance?, area?, alvos?, estados?, tirarEstados?, bonus?, custo?,
// energia?, porTurno?, acao?, usosMax?, usosPor?, recarga?, duracao?, valor?, savingAttr?, indesviavel?, imbloqueavel?, verdadeiro?, semMecanica?, avisos? }
export function lerMecanicas(texto) {
    const t = normal(String(texto || '').slice(0, 1500));
    if (!t) return {};
    const r = {};
    const por = (k, v) => { if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) r[k] = v; };
    por('elemento', elementoNoTexto(t));
    const { bonus, avisos, debuffs, ignoraDefesa, condicional } = lerBonus(t);
    por('bonus', bonus);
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
    por('funcao', funcao || (r.bonus ? 'reforco' : r.dados || r.estados || r.debuffs ? 'ataque' : null));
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
    else if (/\bem area\b|\bexplos\w*|\bexplod\w*|\bao redor\b|\bem volta\b|\bvarios (?:alvos|inimigos)\b|\btodos os (?:alvos|inimigos)\b/.test(t)) r.area = 2;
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
    por('semMecanica', [...SEM_MECANICA.filter(([, re]) => re.test(t)).map(([nome]) => nome), ...(ignoraDefesa || /\b(?:quebra|ignora|atravessa|destroi)\w* (?:\S+ ){0,3}?(?:escudos?|barreiras?)\b/.test(t) ? ['ignorar ou quebrar defesas'] : []), ...(condicional ? ['um bônus que só vale em certa situação'] : [])]);
    return r;
}

// Junta leituras, da mais antiga à mais nova: a última que disse algo vale. Estados e bônus se somam (o mesmo troca).
export function juntarMecanicas(...leituras) {
    return leituras.filter(Boolean).reduce((acc, x) => {
        const saida = { ...acc, ...x };
        let estados = acc.estados || [];
        if (x.tirarEstados) estados = x.tirarEstados.includes('todos') ? [] : estados.filter(e => !x.tirarEstados.includes(e.id));
        if (x.estados) estados = [...estados.filter(e => !x.estados.some(n => n.id === e.id)), ...x.estados];
        if (estados.length) saida.estados = estados; else delete saida.estados;
        delete saida.tirarEstados;
        if (acc.bonus || x.bonus) saida.bonus = [...(acc.bonus || []).filter(b => !(x.bonus || []).some(n => n.atributo === b.atributo && n.propriedade === b.propriedade)), ...(x.bonus || [])];
        ['semMecanica', 'avisos'].forEach((k) => { const todos = [...new Set([...(acc[k] || []), ...(x[k] || [])])]; if (todos.length) saida[k] = todos; });
        return saida;
    }, {});
}
