// ==========================================
// 🆕 NOVIDADES DO APP — lógica pura. "Quais as últimas mudanças?", "o que mudou no Mapa?", "o que meu amigo mudou?".
// A lista vem do histórico do git na hora de montar o site (novidades-git.js, vite.config.js > define): ninguém precisa escrevê-la.
// O criador e o Mestre leem tudo; os outros jogadores só sabem em que partes mexeram (um título pode entregar segredo da mesa).
// ==========================================
/* global __NOVIDADES__ */
export const novidadesDoApp = () => (typeof __NOVIDADES__ === 'undefined' || !Array.isArray(__NOVIDADES__) ? [] : __NOVIDADES__);

const normal = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Partes do app: como a pessoa pergunta (`pedido`) e o que procurar no título (`titulo`).
const AREAS = [
    { id: 'sexta', nome: 'Sexta-Feira', pedido: /^(?:sexta(?:[ -]?feira)?|bb(?:[ -]?chan)?|ia|voce|vc)$/, titulo: /sexta-?feira|\bia\b/ },
    { id: 'mapa', nome: 'Mapa', pedido: /^(?:mapa(?: [23]d)?|tabuleiro|[23]d)$/, titulo: /\bmapa\b|tabuleiro|\b[23]d\b/ },
    { id: 'combate', nome: 'Combate', pedido: /^(?:livro de combate|aba de combate|sistema de combate)$/, titulo: /combate|\bgolpe|\bdano\b|indesviavel|defesa|turno/ },
    { id: 'grimorio', nome: 'Grimório', pedido: /^(?:grimorio(?: supremo)?|poderes|habilidades|formas|tecnicas|magias)$/, titulo: /grimorio|\bpoder(?:es)?\b|habilidade|\bformas?\b|tecnica|fenix|pacotes?\b/ },
    { id: 'arsenal', nome: 'Arsenal', pedido: /^(?:arsenal|relicario|itens|armas)$/, titulo: /arsenal|relicario|\barmas?\b|\bitens\b|runa/ },
    { id: 'vantagens', nome: 'Vantagens de elementos e energias', pedido: /^(?:vantagens?(?: elementa(?:l|is)| de elementos?| de energias?)?|elementos|energias)$/, titulo: /vantage|modo logia|elementa|entre energias/ },
    { id: 'estados', nome: 'Estados e escudos', pedido: /^(?:estados|escudos?)$/, titulo: /\bestados?\b|escudo/ },
    { id: 'cura', nome: 'Cura', pedido: /^(?:cura|curas)$/, titulo: /\bcuras?\b/ },
    { id: 'pactos', nome: 'Pactos', pedido: /^pactos$/, titulo: /\bpactos?\b/ },
    { id: 'config', nome: 'Configurações e chamada', pedido: /^(?:config|configuracoes|chamada|call)$/, titulo: /configurac|microfone|chamada/ },
];
export const areaDoPedido = (t) => (AREAS.find(a => a.pedido.test(normal(t))) || {}).id || '';
const nomeDaArea = (id) => (AREAS.find(a => a.id === id) || {}).nome || '';
const daArea = (n, id) => { const a = AREAS.find(x => x.id === id); return !a || a.titulo.test(normal(n.titulo)); };
const areasDe = (lista) => AREAS.filter(a => lista.some(n => a.titulo.test(normal(n.titulo)))).map(a => a.nome);

const DIA = 86400000;
const inicioDoDia = (ms) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const diasAtras = (data, agora) => Math.round((inicioDoDia(agora) - inicioDoDia(Date.parse(data))) / DIA);
const nomeDoDia = (data, agora) => {
    const n = diasAtras(data, agora);
    if (n <= 0) return 'Hoje';
    if (n === 1) return 'Ontem';
    const d = new Date(Date.parse(data));
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const QUANDO = { hoje: (d) => d <= 0, ontem: (d) => d === 1, desdeOntem: (d) => d <= 1, semana: (d) => d < 7 };
const TEXTO_QUANDO = { hoje: 'hoje', ontem: 'ontem', desdeOntem: 'desde ontem', semana: 'nos últimos 7 dias' };
const ehDoCriador = (autor) => /natsu/.test(normal(autor));
const MAX_NA_TELA = 8;
const asUltimas = (l) => (l.length === 1 ? 'a última mudança' : `as ${l.length} últimas mudanças`);
// Emoji do começo do título: a lista já tem número e dia.
const limpo = (t) => String(t).replace(/^[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}⇄♾\s]+/u, '').replace(/[*`]/g, '').replace(/(^|[^\p{L}\p{N}])_+|_+(?=[^\p{L}\p{N}]|$)/gu, '$1');

// A resposta: { texto, fala, opcoes } ou { erro }. `args`: { quando?, area?, autor? ('outro'), item? (número da lista) }.
export function responderNovidades(args = {}, { lista = novidadesDoApp(), verTudo = false, criador = false, agora = Date.now() } = {}) {
    if (!lista.length) return { erro: 'Esta versão do app veio sem a lista de mudanças.' };
    const numeradas = lista.map((n, i) => ({ ...n, numero: i + 1 }));
    if (!verTudo) {
        const semana = lista.filter(n => diasAtras(n.data, agora) < 7);
        const areas = areasDe(semana);
        const texto = semana.length
            ? `🆕 O app recebeu ${semana.length === lista.length && lista.length > 1 ? 'pelo menos ' : ''}**${semana.length}** ${semana.length === 1 ? 'mudança' : 'mudanças'} nos últimos 7 dias${areas.length ? `. Mexeram em: ${areas.join(', ')}` : ''}.`
            : `🆕 Nada novo nos últimos 7 dias. A última mudança foi em ${nomeDoDia(lista[0].data, agora)}.`;
        return { texto, opcoes: ['Me atualiza', 'Ajuda'] };
    }
    if (args.item) {
        const n = numeradas[args.item - 1];
        if (!n) return { erro: `Eu só tenho ${asUltimas(lista)}.` };
        const dia = nomeDoDia(n.data, agora);
        return { texto: `🆕 **${limpo(n.titulo)}**\n\n${[dia, n.autor].filter(Boolean).join(' · ')}\n\n${n.descricao || 'Quem fez não deixou descrição: só o título.'}`, fala: `${limpo(n.titulo)}. ${n.descricao || ''}`.trim(), opcoes: ['Quais as últimas mudanças?', ...(numeradas[args.item] ? [`Detalha a mudança ${args.item + 1}`] : [])] };
    }
    const doAmigo = args.autor === 'outro' && criador;
    const achadas = numeradas.filter(n => (!args.quando || QUANDO[args.quando](diasAtras(n.data, agora))) && (!args.area || daArea(n, args.area)) && (!doAmigo || !ehDoCriador(n.autor)));
    const sobre = `${args.area ? ` em ${nomeDaArea(args.area)}` : ''}${args.quando ? ` ${TEXTO_QUANDO[args.quando]}` : ''}${doAmigo ? ', fora as suas' : ''}`;
    if (!achadas.length) return { texto: `🆕 Nenhuma mudança${sobre} entre ${asUltimas(lista)}.`, opcoes: ['Quais as últimas mudanças?', 'Me atualiza'] };
    const naTela = achadas.slice(0, MAX_NA_TELA);
    const linhas = [];
    let dia = '';
    naTela.forEach((n) => {
        const d = nomeDoDia(n.data, agora);
        if (d !== dia) { linhas.push(`${linhas.length ? '\n' : ''}**${d}**`); dia = d; }
        linhas.push(`- ${n.numero}: ${limpo(n.titulo)}${n.autor ? ` · ${criador && ehDoCriador(n.autor) ? 'você' : n.autor}` : ''}`);
    });
    const resto = achadas.length - naTela.length;
    return {
        texto: `🆕 Últimas mudanças do app${sobre}:\n\n${linhas.join('\n')}${resto ? `\n\nE mais ${resto}.` : ''}`,
        fala: `${achadas.length === 1 ? 'Uma mudança' : `${achadas.length} mudanças`}${sobre}. A mais recente: ${limpo(naTela[0].titulo)}.`,
        opcoes: [`Detalha a mudança ${naTela[0].numero}`, ...(criador && !doAmigo && !args.area ? ['O que meu amigo mudou?'] : []), 'Me atualiza'],
    };
}

// O pedido, já limpo por core/sextaLocal.js > limparPedido → { id: 'novidades', args } ou null. Assunto que não é parte do app (um personagem,
// a história) não entra: a pergunta não é sobre o programa.
const VERBO = '(?:(?:me )?(?:quais?|que|ver|ve|veja|cheque|chec[ao]r?|confere|confira|verifi(?:ca|que)|olh[ae]|da uma olhada (?:em|n[ao]s?)|mostr[ae]|list[ae]|diz|diga|cont[ae]|fal[ae]|le|leia|tem|teve|ha|houve|sabe|detalh[ae])(?: (?:sao|foram|foi|e|eh|d[ao]s?))? )?';
const ALVO = '(?:(?:ultim[ao]s|nov[ao]s|mais recentes|principais) )?(?:mudancas|atualizacoes|novidades|alteracoes|updates|modificacoes)|(?:ultim[ao]|mais recente|alguma|nova) (?:mudanca|atualizacao|novidade|alteracao|update)|novidade|patch ?notes|changelog|notas (?:da|de) (?:versao|atualizacao)';
const RE_LISTA = new RegExp(`^${VERBO}(?:(?:as|os|a|o|algumas?) )?(?:${ALVO})(?: (?:mais )?(?:recentes?|novas?|feitas))?( .+)?$`);
const RE_MUDOU = /^(?:(?:me )?(?:diz|diga|conta|conte|fala|fale|mostra|mostre|ve|veja|cheque|checa|olha|olhe|confere|confira|verifica|verifique) )?(?:o )?que (?:(?:e que )?(?:mudou|mudaram|atualizou|atualizaram|alteraram|foi (?:mudado|alterado|atualizado|adicionado|feito de novo))|(?:tem|ha|e|teve) de novo)( .+)?$/;
const RE_TEVE = /^(?:(?:tem|teve|ha|houve|saiu|rolou) (?:mudanca|atualizacao|alteracao|update)|mudou (?:alguma coisa|algo|algum(?:a)? coisa))( .+)?$/;
const RE_AMIGO = /^(?:o )?que (?:o )?meu (?:amigo|parceiro|colega|socio) (?:mudou|mexeu|alterou|atualizou|adicionou)( .+)?$/;
const RE_DETALHE = /^(?:(?:me )?(?:detalh[ae]r?|explica|explique|mostra|mostre)|detalhes d[ae]|(?:me )?(?:fala|fale|conta|conte) (?:mais )?(?:sobre|d[ae])) ?(?:a )?(?:(ultima) (?:mudanca|atualizacao|novidade|alteracao)|(?:mudanca|atualizacao|novidade|alteracao) (?:n(?:umero)? ?)?(\d{1,2}))$/;
const DO_APP = /^(?:app|aplicativo|sistema|site|programa|projeto|codigo|ficha de rpg|tudo)$/;

export function planoDeNovidades(t) {
    const d = RE_DETALHE.exec(t);
    if (d) return { id: 'novidades', args: { item: d[1] ? 1 : Math.max(1, Number(d[2])) } };
    const amigo = RE_AMIGO.exec(t);
    const m = amigo || RE_LISTA.exec(t) || RE_MUDOU.exec(t) || RE_TEVE.exec(t);
    if (!m) return null;
    const args = amigo ? { autor: 'outro' } : {};
    let resto = (m[1] || '').trim();
    while (resto) {
        const quando = /^(?:(desde (?:ontem|hoje))|(?:de |d)?(?:(hoje)|(ontem)|(?:n?ess?a|n?esta|na|da|dessa) (?:ultima )?(semana)|ultimamente|recentemente|agora|por aqui))(?: |$)/.exec(resto);
        if (quando) { const q = quando[1] ? (quando[1] === 'desde ontem' ? 'desdeOntem' : 'hoje') : quando[2] || quando[3] || quando[4]; if (q) args.quando = q; resto = resto.slice(quando[0].length).trim(); continue; }
        const doAmigo = /^(?:(?:feitas )?(?:d?o|pelo|que(?: o)?) )?meu (?:amigo|parceiro|colega|socio)(?: (?:fez|mudou))?(?: |$)/.exec(resto);
        if (doAmigo) { args.autor = 'outro'; resto = resto.slice(doAmigo[0].length).trim(); continue; }
        const lugar = /^(?:(?:d|n)?[aeo]s?|de|em|sobre(?: [ao]s?)?) (.+?)(?= (?:(?:desde |de )?(?:hoje|ontem)|n?ess?a semana|n?esta semana|ultimamente|recentemente)$|$)/.exec(resto);
        if (!lugar) return null;
        if (!DO_APP.test(lugar[1])) { args.area = areaDoPedido(lugar[1]); if (!args.area) return null; }
        resto = resto.slice(lugar[0].length).trim();
    }
    return { id: 'novidades', args };
}
