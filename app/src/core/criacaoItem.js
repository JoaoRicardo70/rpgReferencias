// ==========================================
// 🗡️ ITEM DO ARSENAL SEM A IA — lógica pura, uma das criações de core/criacaoGuiada.js (arma, armadura ou artefato). Lê o que a pessoa
// escreveu, pergunta o que faltou e monta o pedido de propor_item: dados pela raridade e pela força, bônus que valem com o item equipado
// e, em arma, o que acontece ao acertar. Item não tem elemento nem descrição no app: o que não couber vira aviso.
// ==========================================
import { lerMecanicas, juntarMecanicas, normal, textoDoBonus, textoDoBonusInteiro, textoAoAcertar, mesmoBonus } from './mecanicasTexto.js';
import { nomeDoEstado } from './condicoes.js';
import { dadoPadrao, textoDadoPadrao, RARIDADES_PADRAO } from './danoRaridade.js';

// Palavra → o que é. `arma` e `item` sozinhos não dizem o tipo: ela pergunta.
const ARMAS = [
    ['arma energética', 'sabres? de luz|armas? energeticas?|blasters?'], ['foice dupla', 'foices? duplas?'], ['lâminas duplas', 'laminas? duplas?|espadas? duplas?|espadas? gemeas'],
    ['arma de fogo', 'armas? de fogo|pistolas?|revolver(?:es)?|rifles?|fuzil|fuzis|escopetas?|metralhadoras?|canhao|canhoes|sniper'], ['arremessável', 'arremessavel|arremessaveis|kunais?|shurikens?|dardos?|bumerangues?'],
    ['espada', 'espadas?|katanas?|sabres?|floretes?|claymores?|cimitarras?|gladios?|zanpakutou?|laminas?|excalibur'], ['adaga', 'adagas?|punhal|punhais|facas?'], ['arco', 'arcos?'], ['besta', 'bestas?'],
    ['lança', 'lancas?|tridentes?|alabardas?|naginatas?'], ['machado', 'machados?|machadinhas?'], ['martelo', 'martelos?|marretas?|macas?'], ['cajado', 'cajados?|varinhas?|cetros?'], ['bastão', 'bastao|bastoes|nunchakus?|tonfas?'],
    ['manopla', 'manoplas?|soqueiras?'], ['foice', 'foices?'], ['chicote', 'chicotes?|correntes?'], ['escudo', 'escudos?'], ['garra', 'garras?'],
];
const OUTROS = [
    ['armadura', 'armaduras?|elmos?|capacetes?|couracas?|peitoral|peitorais|coletes?|cotas? de malha|trajes?'],
    ['artefato', 'artefatos?|aneis|anel|colar(?:es)?|amuletos?|brincos?|pulseiras?|braceletes?|coroas?|reliquias?|orbes?|cristal|cristais|talismas?|medalhao|medalhoes|cintos?|capas?|mantos?|botas?|mascaras?|pocao|pocoes|elixir(?:es)?|pergaminhos?'],
];
const GENERICO = 'itens|item|equipamentos?|armas?';
// "um arco de história" não é arma; "uma besta aparecer" é o bicho.
export const NAO_E_ITEM = /^arco (?:de (?:historia|personagem)|narrativo)|^besta (?:que|aparec|selvagem|enorme|gigante)/;
export const PALAVRAS_DE_ITEM = [...ARMAS, ...OUTROS].map(([, p]) => p).concat(GENERICO).join('|');
export function tipoDoTexto(texto) {
    const t = normal(texto);
    const arma = ARMAS.find(([, p]) => new RegExp(`\\b(?:${p})\\b`).test(t));
    if (arma) return { tipoItem: 'arma', armaTipo: arma[0] };
    const outro = OUTROS.find(([, p]) => new RegExp(`\\b(?:${p})\\b`).test(t));
    return outro ? { tipoItem: outro[0] } : /\barmas?\b/.test(t) ? { tipoItem: 'arma' } : {};
}

// A peça com o nome que a pessoa deu ("katana", "poção"), para os textos e para o nome inventado.
export function pecaDoTexto(texto) {
    const m = new RegExp(`(?<![a-z])(?:${[...ARMAS, ...OUTROS].map(([, p]) => p).join('|')})(?![a-z])`).exec(normal(texto));
    return m ? { peca: String(texto).normalize('NFC').slice(m.index, m.index + m[0].length).toLowerCase() } : {};
}

const RARIDADES = [['fantasma nobre', /\bfantasma nobre\b/], ['lendaria (Longuinus)', /\blongu?inus\b/], ['espiritual', /\bespiritua(?:l|is)\b/], ['lendaria', /\blendari[oa]s?\b/], ['avançada', /\bavancad[oa]s?\b/], ['rara', /\brar[oa]s?\b/], ['comum', /\bcomu(?:m|ns)\b/]];
export const raridadeDoTexto = (texto) => (RARIDADES.find(([, re]) => re.test(normal(texto))) || [])[0] || '';
const ROTULO_RARIDADE = { lendaria: 'lendária', 'lendaria (Longuinus)': 'lendária (Longuinus)', 'avançada': 'avançada' };
// 🎲 O dado padrão da mesa pela raridade (core/danoRaridade.js); "leve", "forte" e "máxima" mudam só a quantidade de dados.
const FATOR = { leve: 0.5, media: 1, forte: 1.25, maxima: 1.5 };
export const dadosDaArma = (raridade, forca) => { const d = dadoPadrao(raridade); return { qtd: Math.max(1, Math.round(d.qtd * (FATOR[forca] || 1))), faces: d.faces }; };
const ALCANCE = { arco: 12, besta: 10, 'arma de fogo': 15, 'arma energética': 1, 'arremessável': 6, cajado: 6, 'lança': 2, chicote: 3 };

const SEM = /^(?:nenhum|nenhuma|nao|nada|sem(?: bonus| efeitos?| estados?)?|pular|pula)$/;
const cortar = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

export function mecanicasDoItem({ dados = {} }) {
    const de = (k) => (dados[k] && dados[k] !== 'nenhum' && dados[k] !== 'pular' ? lerMecanicas(dados[k]) : null);
    return juntarMecanicas(de('pedido'), de('forca'), de('bonus'), de('efeitos'));
}
const temEfeito = (m) => !!((m.estados || []).length || (m.aoAcertar || []).length || (m.debuffs || []).length);

const SUFIXOS = ['do Alvorecer', 'do Abismo', 'do Último Juramento', 'da Lua Partida', 'do Rei Esquecido', 'da Tempestade Calada', 'do Sangue Antigo', 'das Cinzas'];
function nomeDoItem(dados) {
    const base = dados.peca ? dados.peca.replace(/^./, c => c.toUpperCase()) : dados.armaTipo ? dados.armaTipo.replace(/^./, c => c.toUpperCase()) : { armadura: 'Armadura', artefato: 'Relíquia' }[dados.tipoItem] || 'Arma';
    const semente = [...JSON.stringify(dados)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7);
    return `${base} ${SUFIXOS[semente % SUFIXOS.length]}`;
}

export const criacaoDeItem = {
    rotulo: (c) => c.dados.peca || ({ arma: 'arma', armadura: 'armadura', artefato: 'artefato' }[c.dados.tipoItem] || 'item'),
    feminino: (c) => (c.dados.peca ? /(?:a|as|ção|lança|foice|couraça)$/.test(c.dados.peca) : ['arma', 'armadura'].includes(c.dados.tipoItem)),
    completar(dados) {
        const r = raridadeDoTexto(dados.pedido || '');
        const t = tipoDoTexto(dados.pedido || '');
        return { ...dados, ...(!dados.tipoItem && t.tipoItem ? { tipoItem: t.tipoItem } : {}), ...(!dados.armaTipo && t.armaTipo && dados.tipoItem !== 'armadura' && dados.tipoItem !== 'artefato' ? { armaTipo: t.armaTipo } : {}), ...(!dados.raridade && r ? { raridade: r } : {}) };
    },
    etapa(c) {
        const d = c.dados || {};
        const m = mecanicasDoItem(c);
        const falta = (k) => d[k] === undefined;
        if (falta('tipoItem')) return 'tipoItem';
        if (d.tipoItem === 'arma' && falta('armaTipo')) return 'armaTipo';
        if (falta('nome')) return 'nome';
        if (falta('raridade')) return 'raridade';
        if (d.tipoItem === 'arma' && falta('forca') && !m.dados && !m.forca) return 'forca';
        if (falta('bonus') && !(m.bonus || []).length) return 'bonus';
        if (d.tipoItem === 'arma' && falta('efeitos') && !temEfeito(m)) return 'efeitos';
        return 'pronto';
    },
    podeCriarJa: (c) => !!c.dados.tipoItem && !!c.dados.raridade && (c.dados.tipoItem !== 'arma' || !!c.dados.armaTipo),
    resumo(c) {
        const m = mecanicasDoItem(c);
        return [c.dados.armaTipo, c.dados.raridade ? ROTULO_RARIDADE[c.dados.raridade] || c.dados.raridade : '', m.dados ? `${m.dados.qtd}d${m.dados.faces}` : m.forca ? { leve: 'leve', media: 'média', forte: 'forte', maxima: 'no máximo' }[m.forca] : '',
            ...(m.bonus || []).map(textoDoBonusInteiro), ...(m.estados || []).map(e => nomeDoEstado(e.id)), ...(m.aoAcertar || []).map(textoAoAcertar)];
    },
    pergunta(c) {
        switch (criacaoDeItem.etapa(c)) {
            case 'tipoItem': return ['O que é?', ['⚔️ Arma', '🛡️ Armadura', '💍 Artefato']];
            case 'armaTipo': return ['Que tipo de arma?', ['Espada', 'Arco', 'Lança', 'Adaga', 'Cajado', 'Machado', 'Arma de fogo', 'Manopla']];
            case 'nome': return ['Qual o nome?', ['Inventa você']];
            case 'raridade': return ['Qual a raridade?', ['Comum', 'Rara', 'Avançada', 'Lendária', 'Espiritual', 'Fantasma Nobre']];
            case 'forca': return [`Uma arma ${ROTULO_RARIDADE[c.dados.raridade] || c.dados.raridade} rola **${textoDadoPadrao(c.dados.raridade)}** por padrão. Deixo assim ou muda? Pode dizer os dados também (ex.: "60d4").`, ['Padrão', 'Leve', 'Forte', 'Máxima']];
            case 'bonus': return ['Dá algum bônus enquanto equipado? Ex.: "acerto +3, evasiva +2 em combate".', ['Nenhum', 'Acerto +2', 'Evasiva +2', 'Resistência +2', 'Poder x2']];
            default: return ['Acontece algo com quem é atingido? Pode dizer os turnos ou a % (ex.: "sangrando por 2 turnos", "rouba 5% de vida").', ['Nenhum', 'Sangrando', 'Queimado', 'Rouba vida']];
        }
    },
    responder(c, resposta, { t, pulou }) {
        const lido = lerMecanicas(resposta);
        switch (criacaoDeItem.etapa(c)) {
            case 'tipoItem': {
                const achado = tipoDoTexto(resposta);
                return achado.tipoItem ? { valor: achado.tipoItem, extras: { ...(achado.armaTipo ? { armaTipo: achado.armaTipo } : {}), ...(/^(?:armadura|artefato)s?$/.test(t) ? {} : pecaDoTexto(resposta)) } } : { aviso: 'Diga arma, armadura ou artefato.' };
            }
            case 'armaTipo': {
                const achado = pulou ? { armaTipo: 'espada' } : tipoDoTexto(resposta);
                return achado.armaTipo ? { valor: achado.armaTipo, extras: pulou ? {} : pecaDoTexto(resposta) } : { aviso: `Não conheço esse tipo. Os que existem: ${ARMAS.map(([id]) => id).join(', ')}.` };
            }
            case 'nome': {
                const nome = cortar(String(resposta || '').replace(/^["“]|["”]$/g, ''), 80);
                return { valor: pulou || !nome || /^(?:inventa|invente|voce|escolhe|gera|qualquer)/.test(t) ? nomeDoItem(c.dados) : nome };
            }
            case 'raridade': {
                const r = raridadeDoTexto(resposta) || (pulou ? 'comum' : '');
                return r ? { valor: r } : { aviso: `As raridades são: ${RARIDADES.map(([id]) => ROTULO_RARIDADE[id] || id).reverse().join(', ')}.` };
            }
            case 'forca': return pulou || /^(?:(?:o |no )?padrao|deixa(?: assim)?|assim|pode ser|sim)$/.test(t) ? { valor: 'média' } : lido.forca || lido.dados ? { valor: cortar(resposta, 120) } : { aviso: 'Diga padrão, leve, forte, máxima ou os dados (ex.: "60d4").' };
            case 'bonus': return pulou || SEM.test(t) ? { valor: 'nenhum' } : (lido.bonus || []).length ? { valor: cortar(resposta, 400), aviso: (lido.avisos || []).join(' ') } : { aviso: 'Não achei um bônus que o app conheça. Ex.: "acerto +3", "evasiva +2", "poder x2".' };
            default: return pulou || SEM.test(t) ? { valor: 'nenhum' } : temEfeito(lido) ? { valor: cortar(resposta, 300) } : { aviso: 'Não achei um efeito que o app conheça. Ex.: "sangrando por 2 turnos", "rouba 5% de vida", "executa abaixo de 10%".' };
        }
    },
    args(c, { suporteDe, estadosDe, aoAcertarDe }) {
        const d = c.dados || {};
        const m = mecanicasDoItem(c);
        const arma = d.tipoItem === 'arma';
        const raridade = d.raridade || 'comum';
        const avisos = [...(m.avisos || [])];
        const args = { nome: cortar(d.nome, 80) || nomeDoItem(d), tipo: d.tipoItem || 'arma', raridade, bonusTipo: 'dano_bruto', bonusValor: 0, ...(d.alvo ? { alvo: d.alvo } : {}) };
        const bonus = (m.bonus || []).slice(0, 12);
        if (bonus.length) args.efeitosPassivos = bonus.map(efeitoDoItem);
        if (arma) {
            const dados = m.dados || dadosDaArma(raridade, m.forca || 'media');
            Object.assign(args, { armaTipo: d.armaTipo || 'espada', dadosQtd: dados.qtd, dadosFaces: dados.faces, alcance: m.alcance || ALCANCE[d.armaTipo] || 1, ...(m.indesviavel ? { indesviavel: true } : {}), ...(m.imbloqueavel ? { imbloqueavel: true } : {}) });
            if (!m.dados) avisos.push(textoDadoPadrao(raridade) === `${dados.qtd}d${dados.faces}`
                ? `${dados.qtd}d${dados.faces} é o dano padrão da mesa para essa raridade.`
                : `Os dados (${dados.qtd}d${dados.faces}) são o padrão da raridade (${textoDadoPadrao(raridade)}) ajustado pela força que você pediu.`);
            if ((m.estados || []).length) args.aplicaEstados = estadosDe(m);
            const aoAcertar = aoAcertarDe(m);
            if (aoAcertar.length) args.aoAcertar = aoAcertar;
        }
        // Poção que cura, anel que protege: o bloco de Suporte do item.
        if (['cura', 'escudo'].includes(m.funcao) && (m.percentual !== undefined || m.valor !== undefined || (!arma && (m.funcao === 'cura' || m.dados || m.forca)))) args.suporte = suporteDe({ ...m, bonus: [] }, 0, null);
        const fora = [...(m.semMecanica || []), ...(m.empurrao ? ['empurrar ou puxar (em Poder dá)'] : []), ...(m.elemento ? [`o elemento ${m.elemento} (item não tem elemento)`] : []), ...(m.area ? ['área'] : []),
            ...(!arma && temEfeito(m) ? ['efeitos ao acertar (só em arma)'] : [])];
        if (fora.length) avisos.push(`Item não tem mecânica para ${fora.join(', ')}: isso fica para o Mestre resolver na mesa.`);
        return { args, avisos };
    },
    instrucao: ({ formato, pedido, comum, estados, max }) => `Crie um item para o Arsenal do meu RPG de anime ${pedido || '(escreva a ideia aqui)'}. ${comum}
{
  "formato": "${formato}",
  "itens": [{
    "nome": "", "tipo": "arma | armadura | artefato", "armaTipo": "só em arma: ${ARMAS.map(([id]) => id).join(', ')}",
    "raridade": "${RARIDADES.map(([id]) => id).reverse().join(' | ')}",
    "dadosQtd": 50, "dadosFaces": 4, "alcance": 1,
    "efeitosPassivos": [{ "nome": "", "atributo": "acerto | evasiva | resistencia | ca | forca | destreza | poder_direto...", "propriedade": "base", "valor": 3 }],
    "aplicaEstados": [{ "id": "sangrando", "stacks": 1, "duracao": "2" }],
    "aoAcertar": [{ "tipo": "curarAtacante", "modo": "percMax", "valor": 5 }]
  }]
}

Regras:
- Dados só em arma. Dano padrão da mesa por raridade: ${RARIDADES_PADRAO.map(r => `${r} ${textoDadoPadrao(r)}`).join(', ')}. Só fuja dele se a ideia pedir. Alcance em casas de 1,5 m.
- "efeitosPassivos" valem com o item equipado. NÃO existe multiplicador de dano, de Vida nem de Status: só de Poder ("poder_direto", "propriedade": "mgeral", "valor": 2 = x2).
- "aoAcertar" e "aplicaEstados" só em arma. Tipos de "aoAcertar": curarAtacante (rouba vida), energiaAtacante e drenarEnergiaAlvo ("energia": mana | aura | chakra | corpo), executarAlvo e repetirDanoAlvo ("valor" em %).
- Estados que existem (use o id): ${estados}.
- Até ${max} itens. Tire os campos que não usar.`,
};
// "poder x2" sem dizer o tipo entra no multiplicador geral.
export const efeitoDoItem = (b) => ({ nome: cortar(textoDoBonus(b), 60), ...b, propriedade: b.propriedade === 'mult' ? 'mgeral' : b.propriedade });
export const juntarEfeitos = (hoje, novos) => [...hoje.filter(e => !novos.some(n => mesmoBonus(n, e))), ...novos];
