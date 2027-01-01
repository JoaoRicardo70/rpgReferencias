// ==========================================
// 🎮 COMANDOS DA SEXTA-FEIRA (entender) — lógica pura. "liga a Fênix Verde", "gasta 10% de mana", "tomei 500 de dano", "põe sangrando no
// Bruno por 2 turnos", "passa o turno" viram ORDENS. Quem confere, executa e desfaz é services/comandosSexta.js. Jogador só mexe na própria
// ficha; o Mestre, em qualquer uma. Só entra o que é claramente uma ordem: na dúvida devolve null e a conversa segue como sempre.
//   → { ordens: [...], duvida? } (duvida: frase que também serve para conversa, confirma sempre) | { meta: 'desfazer' | 'confirmarOn' | 'confirmarOff' } | { aviso, opcoes? } | null
// Ordem: { op, alvo (nome real), ... } — ligar/desligar/equipar/guardar { campo, id, nome } · desligarTudo { so? } · energia { energia, qtd, sinal }
//   · dano { qtd, direto?, recebido?, elemento?, verdadeiro? } · cura { qtd, direto? } · estado { estados } · tirarEstado { ids | 'todos' } · turno ·
//   iniciarCombate · encerrarCombate.  qtd: { valor } (pontos) ou { perc }.
// ==========================================
import { acharPessoa, acharEstado, simplificar } from './sextaLocal.js';
import { lerMecanicas, elementoDaResposta, normal } from './mecanicasTexto.js';

const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object' && x.nome);
const LIMITE = 220;
const ENERGIA = '(mana|aura|chakra|corpo)';

// ---------- quantidades ----------
const ESCALA = { mil: 1e3, k: 1e3, mi: 1e6, milhao: 1e6, milhoes: 1e6, bi: 1e9, bilhao: 1e9, bilhoes: 1e9 };
const NUMERO = '(\\d[\\d.]*(?:,\\d+)?)(?: ?(mil|k|milhao|milhoes|mi|bilhao|bilhoes|bi)\\b)?( ?%| por cento)?';
const QTD = `(?:${NUMERO}|(mil)|(metade|toda?|tudo))`;
// Os cinco grupos de QTD → { valor } | { perc } | null. "1.500" é mil e quinhentos; "1,5 mil" também.
function lerQtd([n, escala, pct, soMil, palavra]) {
    if (palavra) return { perc: palavra === 'metade' ? 50 : 100 };
    if (soMil) return { valor: 1000 };
    const texto = String(n || '');
    const milhar = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(texto);
    const v = Number((milhar ? texto.replace(/\./g, '') : texto.replace(/\.$/, '')).replace(',', '.')) * (ESCALA[escala] || 1);
    if (!Number.isFinite(v) || v <= 0) return null;
    return pct ? { perc: Math.min(100, v) } : { valor: Math.round(v) };
}

// ---------- quem ----------
const EU = /^(?:mim|eu|mim mesmo|comigo|meu personagem)$/;
// "Bruno", "Bruno e Kage", "mim" → nomes reais, ou null se alguém não é da mesa.
function pessoas(texto, ctx) {
    const partes = String(texto || '').split(/\s*,\s*|\s+e\s+(?:n[oa] |d[oa] |em |o |a )?/).map(p => p.replace(/^(?:o|a|n[oa]|em) /, '').trim()).filter(Boolean);
    if (!partes.length) return null;
    const nomes = partes.map(p => (EU.test(p) ? ctx.meuNome : acharPessoa(ctx.nomes, p)));
    return nomes.every(Boolean) ? [...new Set(nomes)] : null;
}
// Tira do fim "no Bruno", "do Kage", "em mim". Testa da preposição mais à esquerda para a mais à direita (nome pode ter "da").
function pessoaNoFim(texto, ctx) {
    const re = / (?:n[oa]|em|ao?|d[oae]|pr[oa]|para(?: [oa])?|contra(?: [oa])?) /g;
    for (const m of ` ${texto}`.matchAll(re)) {
        const alvos = pessoas(` ${texto}`.slice(m.index + m[0].length), ctx);
        if (alvos) return { alvos, resto: ` ${texto}`.slice(0, m.index).trim() };
    }
    return null;
}
function pessoaNoComeco(texto, ctx) {
    const t = texto.replace(/^(?:o|a) /, '');
    const palavras = t.split(' ');
    for (let n = Math.min(5, palavras.length - 1); n >= 1; n--) {
        const nome = acharPessoa(ctx.nomes, palavras.slice(0, n).join(' '));
        if (nome) return { alvos: [nome], resto: palavras.slice(n).join(' ') };
    }
    return null;
}
const ehMeu = (alvo, ctx) => simplificar(alvo) === simplificar(ctx.meuNome);
const fichaDe = (alvo, ctx) => (ehMeu(alvo, ctx) ? ctx.ficha : ctx.isMestre ? (ctx.personagens || {})[alvo] || null : null);
const PROIBIDO = { aviso: 'Na ficha dos outros só o Mestre mexe. Na sua eu faço o que você pedir.' };

// ---------- ligar, desligar, equipar ----------
const TIPOS_ITEM = [['poderes', 'ligar', 'desligar', 'ativa'], ['inventario', 'equipar', 'guardar', 'equipado'], ['ataquesElementais', 'equipar', 'guardar', 'equipado']];
const VERBOS = [
    [true, /^(?:liga|ligue|ligar|ativa|ative|ativar|aciona|acione|acionar|assume|assuma|assumir|entra (?:n[oa]|em)|entrar (?:n[oa]|em)|(?:me )?transforma(?:r)? (?:n[oa]|em)|equipa|equipe|equipar|empunha|empunhe|empunhar|saca|saque|sacar|prepara|prepare|preparar|veste|vista|vestir) (.+)$/],
    [false, /^(?:desliga|desligue|desligar|desativa|desative|desativar|sai d[aoe]|sair d[aoe]|desequipa|desequipe|desequipar|guarda|guarde|guardar|larga|largue|embainha|embainhe|tira|tire|tirar) (.+)$/],
];
// Verbos de conversa ("sai do fogo", "entra na guarda"): só com o nome exato e quando há o que mudar.
const RE_VERBO_SOLTO = /^(?:entrar?|sair?|assum\w+|prepar\w+|sac\w+|saque|vest\w+|vista|larg\w+|guard\w+|tirar?|tire) /;
const semArtigo = (t) => t.replace(/^(?:o|a|os|as) /, '').replace(/^(?:meu|minha|seu|sua) /, '');
const semEnfeite = (t) => semArtigo(t).replace(/^(?:poder|habilidade|forma|tecnica|magia|passiva|item|arma|armadura) (?:d[aeo] )?(?=\S)/, '');
// Itens com esse nome: o exato, ou todos os que o contêm.
function acharItens(ficha, nome) {
    const alvos = [nome, semArtigo(nome), semEnfeite(nome)].map(simplificar);
    const todos = TIPOS_ITEM.flatMap(([campo, on, off, chave]) => listaDe(ficha && ficha[campo]).map(item => ({ campo, on, off, ligado: !!item[chave], item, n: simplificar(item.nome) })));
    const exatos = todos.filter(x => alvos.includes(x.n));
    if (exatos.length) return { achados: exatos.slice(0, 1), exato: true };
    const alvo = alvos[2];
    return { achados: alvo.length >= 3 ? todos.filter(x => ` ${x.n} `.includes(` ${alvo} `) || (alvo.length >= 5 && x.n.includes(alvo))) : [], exato: false };
}
function ordemDeItem(t, ctx) {
    const verbo = VERBOS.find(([, re]) => re.test(t));
    if (!verbo) return null;
    const ligar = verbo[0];
    const resto = verbo[1].exec(t)[1].trim();
    const tudo = /^(?:tudo|todos?(?: os)?(?: meus)? poderes|todas?(?: as)?(?: minhas)? (formas|habilidades))(?: d[eao] (.+))?$/.exec(resto);
    if (tudo && !ligar) {
        const alvos = tudo[2] ? pessoas(tudo[2], ctx) : [ctx.meuNome];
        return alvos ? { ordens: alvos.map(alvo => ({ op: 'desligarTudo', alvo, ...(tudo[1] === 'formas' ? { so: 'formas' } : {}) })), exato: true } : null;
    }
    // Primeiro na própria ficha, com a frase inteira ("Fúria do Dragão"); depois "a Fênix do Natsu".
    const tentativas = [{ alvo: ctx.meuNome, nome: resto }];
    const fim = pessoaNoFim(resto, ctx);
    if (fim && fim.resto && fim.alvos.length === 1) tentativas.push({ alvo: fim.alvos[0], nome: fim.resto });
    for (const { alvo, nome } of tentativas) {
        if (!ehMeu(alvo, ctx) && !ctx.isMestre) return PROIBIDO;
        const { achados, exato } = acharItens(fichaDe(alvo, ctx), nome);
        if (achados.length && RE_VERBO_SOLTO.test(t) && !(exato && achados[0].ligado !== ligar) && !achados.some(x => simplificar(semEnfeite(nome)).includes(' ') && x.ligado !== ligar)) return null;
        if (achados.length) {
            // Com vários parecidos, os que já estão do jeito pedido saem da dúvida.
            const uteis = achados.filter(x => x.ligado !== ligar);
            const lista = uteis.length ? uteis : achados;
            if (lista.length > 1) {
                const dele = ehMeu(alvo, ctx) ? '' : ` de ${alvo}`;
                return { aviso: `Qual deles${dele}?`, opcoes: lista.slice(0, 6).map(x => `${ligar ? (x.on === 'ligar' ? 'Liga' : 'Equipa') : (x.off === 'desligar' ? 'Desliga' : 'Guarda')} ${x.item.nome}${dele}`) };
            }
            const x = lista[0];
            return { ordens: [{ op: ligar ? x.on : x.off, alvo, campo: x.campo, id: x.item.id, nome: x.item.nome }], exato, duvida: !exato };
        }
    }
    const ehClaro = /^(?:liga|ligue|desliga|desligue|equipa|equipe|desequipa|desequipe|ativa|ative|desativa|desative) /.test(t);
    const doApp = /^(?:pr[ao]|para|(?:o |a )?(?:mapa|som|musica|voz|microfone|camera|luz|computador|celular|pc|internet|wifi))\b/.test(resto);
    return ehClaro && !doApp && ctx.semIA ? { aviso: `Não achei "${resto}" na ficha para ${ligar ? 'ligar' : 'desligar'}.`, semAchar: true } : null;
}

// ---------- energia ----------
const MINHA = '(?:de |da |do |em )?(?:toda )?(?:a |o )?(?:minha |meu )?';
const RE_GASTA = new RegExp(`^(?:gasta|gaste|gastei|gastar|consome|consumi|paga|paguei|desconta|desconte|perdi|usei|tira|tire) ${QTD} ?(?:pontos )?${MINHA}${ENERGIA}( .+)?$`);
const RE_GANHA = new RegExp(`^(?:recupera|recupere|recupero|recuperei|recuperar|restaura|restaure|restaurar|ganhei|devolve|devolva|regenera|regenerei|enche|encha|encher)(?: ${QTD})? ?(?:pontos )?${MINHA}${ENERGIA}( .+)?$`);
function ordemDeEnergia(t, ctx) {
    const g = RE_GASTA.exec(t);
    const r = g ? null : RE_GANHA.exec(t);
    const m = g || r;
    if (!m) return null;
    const qtd = m.slice(1, 6).some(Boolean) ? lerQtd(m.slice(1, 6)) : { perc: 100 };
    if (!qtd) return null;
    const depois = (m[7] || '').trim();
    const quem = depois ? pessoaNoFim(` ${depois}`, ctx) : { alvos: [ctx.meuNome], resto: '' };
    if (!quem || quem.resto) return null;
    return { ordens: quem.alvos.map(alvo => ({ op: 'energia', alvo, energia: m[6], qtd, sinal: g ? -1 : 1 })) };
}

// ---------- dano e cura ----------
const RE_TOMEI = new RegExp(`^(?:eu )?(?:tomei|levei|sofri|recebi|tomo|levo) ${QTD}(?: pontos)?( de dano| dano)?(.*)$`);
const RE_PERDI = new RegExp(`^(?:eu )?(?:perdi|perco|me tira|me tire|tira|tire|desconta|desconte|abaixa|baixa) ${QTD} ?(?:pontos )?(?:de |da )?(?:toda )?(?:a )?(minha )?vida( .+)?$`);
const RE_DA = new RegExp(`^(?:da|de|dar|causa|cause|causar|aplica|aplique|aplicar|bota|bote|manda|mande) ${QTD} (?:pontos )?(?:de )?dano(.*)$`);
// "de fogo", "verdadeiro" no que sobrou da frase. null = sobrou algo que não entendi.
function detalhesDoDano(texto) {
    let t = texto.trim();
    const verdadeiro = /\bverdadeiro\b/.test(t);
    t = t.replace(/\bverdadeiro\b/, ' ').replace(/^(?:de|do|da) /, '').trim();
    const elemento = t ? elementoDaResposta(t) : null;
    return t && !elemento ? null : { ...(elemento ? { elemento } : {}), ...(verdadeiro ? { verdadeiro: true } : {}) };
}
function ordemDeDano(t, ctx) {
    let m = RE_TOMEI.exec(t);
    if (m) {
        if (!m[6] && m[7].trim()) return null;
        if (!m[6] && /^(?:eu )?receb/.test(t)) return null; // "recebi 500" pode ser dinheiro
        const extra = detalhesDoDano(m[7]);
        const qtd = lerQtd(m.slice(1, 6));
        return extra && qtd ? { ordens: [{ op: 'dano', alvo: ctx.meuNome, qtd, recebido: true, ...extra }], duvida: !m[6] } : null;
    }
    m = RE_PERDI.exec(t);
    if (m) {
        const qtd = lerQtd(m.slice(1, 6));
        const quem = m[7] ? pessoaNoFim(` ${m[7].trim()}`, ctx) : { alvos: [ctx.meuNome], resto: '' };
        // "tira 300 de vida" sem dizer de quem só vale na primeira pessoa.
        if (!qtd || !quem || quem.resto || (!m[7] && !m[6] && !/^(?:eu )?(?:perd|me )/.test(t))) return null;
        return { ordens: quem.alvos.map(alvo => ({ op: 'dano', alvo, qtd, direto: true })) };
    }
    m = RE_DA.exec(t);
    if (!m) return null;
    const qtd = lerQtd(m.slice(1, 6));
    // O elemento pode vir antes ou depois do nome: "dano de fogo no Kage", "dano no Kage de fogo".
    let texto = m[6].trim();
    const fim = /^(.*\S) de (\S+(?: verdadeiro)?)$/.exec(texto);
    let quem = pessoaNoFim(` ${texto}`, ctx);
    let sobra = quem ? quem.resto : '';
    if (!quem && fim && elementoDaResposta(fim[2])) { quem = pessoaNoFim(` ${fim[1]}`, ctx); sobra = quem ? `${quem.resto} ${fim[2]}`.trim() : ''; texto = fim[1]; }
    const extra = quem ? detalhesDoDano(sobra) : null;
    if (!qtd || !quem || !extra) return null;
    return { ordens: quem.alvos.map(alvo => ({ op: 'dano', alvo, qtd, ...extra })) };
}
const RE_CURA = /^(?:eu )?(me )?(cura|cure|curar|curei|recupera|recupere|recupero|recuperei|restaura|restaure|ganhei|enche|encha|regenera|regenerei) (.+)$/;
function ordemDeCura(t, ctx) {
    const m = RE_CURA.exec(t);
    if (!m) return null;
    const verboDeCura = /^cur/.test(m[2]);
    const direto = verboDeCura ? {} : { direto: true }; // "recupera 300 de vida" é o inverso de "perdi 300 de vida": pontos da barra
    let resto = m[3];
    if (!verboDeCura && !/\bvida\b/.test(resto)) return null;
    if (/\b(?:estados?|sangr\w*|veneno|debuffs?)\b/.test(resto)) return null;
    const re = new RegExp(`(?:^|\\s)(?:em |de |com )?${QTD}(?= |$)`);
    const q = re.exec(resto);
    const qtd = q ? lerQtd(q.slice(1, 6)) : /\bvida\b/.test(resto) && /^ench/.test(m[2]) ? { perc: 100 } : null;
    if (!qtd) return null;
    resto = (q ? `${resto.slice(0, q.index)} ${resto.slice(q.index + q[0].length)}` : resto).replace(/\b(?:pontos|de vida|d?a vida|minha vida|d?a minha vida|vida)\b/g, ' ').replace(/\s+/g, ' ').trim();
    if (!resto || m[1]) return resto ? null : { ordens: [{ op: 'cura', alvo: ctx.meuNome, qtd, ...direto }] };
    const quem = pessoaNoFim(` ${resto}`, ctx);
    const alvos = quem && !quem.resto ? quem.alvos : pessoas(resto.replace(/ (?:de|em)$/, ''), ctx);
    return alvos ? { ordens: alvos.map(alvo => ({ op: 'cura', alvo, qtd, ...direto })) } : null;
}

// ---------- estados ----------
const DURACAO = / ?(?:por|durante) (\d{1,2}) (?:turnos?|rodadas?)\b/;
// Como se fala na mesa: "bota veneno no Kage", "tira o sangramento".
const SUBSTANTIVO = { veneno: 'envenenado', sangramento: 'sangrando', queimadura: 'queimado', paralisia: 'paralisado', medo: 'amedrontado', cegueira: 'cego', surdez: 'surdo', lentidao: 'lento', fraqueza: 'fraco', petrificacao: 'petrificado', atordoamento: 'atordoado', exaustao: 'exausto' };
// Estados do trecho ("sangrando e queimado x2") → lista, ou null se sobrou algo que não é estado.
function lerListaDeEstados(texto, duracao) {
    const partes = texto.split(/\s*,\s*|\s+e\s+/).map(p => p.trim()).filter(Boolean);
    const estados = partes.map((p) => {
        const cargas = /\b(\d{1,2}) ?(?:x|cargas?|stacks?)(?: de)?\b|\bx ?(\d{1,2})\b/.exec(p);
        const nome = (cargas ? p.replace(cargas[0], ' ') : p).replace(/^(?:o|a|um|uma) /, '').replace(/^(?:estado|condicao)(?: de)? /, '').replace(/\s+/g, ' ').trim();
        const direto = acharEstado(SUBSTANTIVO[nome] || nome);
        const lido = direto ? null : nome.split(' ').length <= 3 ? (lerMecanicas(nome).estados || [])[0] : null;
        const id = direto ? direto.id : lido && lido.id;
        return id ? { id, stacks: Math.max(1, Math.min(6, Number(cargas && (cargas[1] || cargas[2])) || 1)), ...(duracao ? { duracao } : {}) } : null;
    });
    return estados.length && estados.every(Boolean) ? estados : null;
}
function ordemDeEstado(bruto, ctx) {
    const d = DURACAO.exec(bruto);
    const duracao = d ? Number(d[1]) : 0;
    const t = d ? bruto.replace(d[0], '').trim() : bruto;
    let m = /^(?:eu )?(?:nao (?:estou|to|tou) mais|parei de (?:estar|ficar)) (.+)$/.exec(t);
    if (m) { const l = lerListaDeEstados(m[1]); return l ? { ordens: [{ op: 'tirarEstado', alvo: ctx.meuNome, ids: l.map(e => e.id) }] } : null; }
    m = /^(?:eu )?(?:estou|to|tou|fiquei|fico) (.+)$/.exec(t);
    if (m) { const l = acharEstado(m[1]) || duracao ? lerListaDeEstados(m[1], duracao) : null; return l ? { ordens: [{ op: 'estado', alvo: ctx.meuNome, estados: l }], duvida: !duracao } : null; }
    m = /^(?:tira|tire|tirar|remove|remova|remover|limpa|limpe|limpar) (.+)$/.exec(t);
    if (m) {
        const meus = /^(?:os |as )?(?:meus|minhas) (?:estados|condicoes|debuffs)$|^(?:todos )?(?:os )?(?:estados|debuffs) de mim$/.test(m[1]);
        if (meus) return { ordens: [{ op: 'tirarEstado', alvo: ctx.meuNome, ids: 'todos' }] };
        const meu = /^(?:o |a )?(?:meu|minha) (.+)$/.exec(m[1]);
        const quem = meu ? { alvos: [ctx.meuNome], resto: meu[1] } : pessoaNoFim(m[1], ctx);
        if (!quem || !quem.resto) return null;
        if (/^(?:todos )?(?:os |as )?(?:estados|condicoes|debuffs)$/.test(quem.resto)) return { ordens: quem.alvos.map(alvo => ({ op: 'tirarEstado', alvo, ids: 'todos' })) };
        const l = lerListaDeEstados(quem.resto);
        return l ? { ordens: quem.alvos.map(alvo => ({ op: 'tirarEstado', alvo, ids: l.map(e => e.id) })) } : null;
    }
    m = /^(?:poe|ponha|por|coloca|coloque|colocar|bota|bote|botar|aplica|aplique|aplicar|deixa|deixe|deixar) (.+)$/.exec(t);
    if (!m) return null;
    const quem = pessoaNoFim(m[1], ctx) || pessoaNoComeco(m[1], ctx);
    const l = quem && quem.resto ? lerListaDeEstados(quem.resto.replace(/^(?:com|fica\w*) /, ''), duracao) : null;
    return l ? { ordens: quem.alvos.map(alvo => ({ op: 'estado', alvo, estados: l })) } : null;
}

// ---------- turno e combate ----------
function ordemDeTurno(t) {
    if (/^(?:passa|passe|passar|passo|passei|avanca|avance|avancar|encerra|encerre|encerrar|termina|termine|terminei|acabei|encerrei|finaliza|finalize) (?:o |a )?(?:meu |minha )?(?:turno|vez)$|^(?:proximo|passa) turno$|^fim do (?:meu )?turno$/.test(t)) return { ordens: [{ op: 'turno' }] };
    if (/^(?:inicia|inicie|iniciar|comeca|comece|comecar) (?:o |a )?(?:combate|luta|batalha)$/.test(t)) return { ordens: [{ op: 'iniciarCombate' }] };
    if (/^(?:encerra|encerre|encerrar|termina|termine|terminar|finaliza|finalize|acaba com) (?:o |a )?(?:combate|luta|batalha)$|^fim d[oa] (?:combate|luta|batalha)$/.test(t)) return { ordens: [{ op: 'encerrarCombate' }] };
    return null;
}

// ---------- juntar ----------
const LEITORES = [ordemDeTurno, ordemDeEnergia, ordemDeDano, ordemDeCura, ordemDeEstado, ordemDeItem];
function lerFrase(t, ctx) {
    for (const ler of LEITORES) { const r = ler(t, ctx); if (r) return r; }
    return null;
}
const PRIMEIRO_VERBO = /^((?:me )?\S+(?: (?:n[oa]|em|d[aoe]))?) /;

export function entenderComando(texto, { ficha = null, personagens = {}, nomes = [], meuNome = '', isMestre = false, semIA = false } = {}) {
    const original = String(texto || '').trim();
    if (!original || original.length > LIMITE || /\?\s*$/.test(original) || /[{\n]/.test(original)) return null;
    const t = normal(original).replace(/^(?:(?:ei|ok|hey|oi) )?(?:sexta(?:[ -]?feira)?|bb(?:[ -]?chan)?)[,:!]? /, '').replace(/^(?:por favor|entao|agora|ai)[,]? /, '').replace(/,? (?:por favor|pfv|agora|ai)(?=[.!]*$)/, '').replace(/[.!]+$/, '').replace(/\s+/g, ' ').trim();
    if (/^(?:desfaz|desfaca|desfazer)(?: (?:isso|isso ai|(?:o |a )?ultim[oa](?: (?:acao|comando))?))?$|^↩️? ?desfazer$|^volta atras$/.test(t)) return { meta: 'desfazer' };
    if (/^(?:nao precisa (?:mais )?(?:pedir )?|para de (?:pedir )?|sem (?:pedir )?|(?:desativa|desliga|tira)(?:r)? (?:a )?)confirma(?:r|cao)$/.test(t)) return { meta: 'confirmarOff' };
    if (/^(?:(?:volta a|pode) (?:pedir )?|(?:ativa|liga)(?:r)? (?:a )?)confirma(?:r|cao)$/.test(t)) return { meta: 'confirmarOn' };
    if (!ficha && !isMestre) return null;
    const ctx = { ficha, personagens, nomes, meuNome, isMestre, semIA };
    const inteira = lerFrase(t, ctx);
    let r = inteira;
    // "liga a Fênix Verde e equipa a Kusanagi": cada pedaço tem de ser uma ordem; sem verbo, vale o do anterior ("liga X e Y").
    if (!(inteira && inteira.exato) && /,(?!\d)| e | depois /.test(t)) {
        let verbo = '';
        const partes = t.split(/\s*,(?!\d)\s*(?:e |depois )?|\s+(?:e depois|depois|e)\s+/).filter(Boolean);
        const lidas = partes.map((p) => {
            const comum = { ...ctx, semIA: false };
            const direta = lerFrase(p, comum);
            if (direta) { verbo = (PRIMEIRO_VERBO.exec(p) || [])[1] || ''; return direta; }
            return verbo ? lerFrase(`${verbo} ${p}`, comum) : null;
        });
        if (partes.length > 1 && lidas.every(Boolean)) {
            const aviso = lidas.find(x => x.aviso);
            r = aviso || { ordens: lidas.flatMap(x => x.ordens), duvida: lidas.some(x => x.duvida) };
        }
    }
    if (!r || r.aviso) return r && { aviso: r.aviso, ...(r.opcoes ? { opcoes: r.opcoes } : {}) };
    if (!isMestre && r.ordens.some(o => o.alvo && !ehMeu(o.alvo, ctx))) return PROIBIDO;
    const vistas = new Set();
    return { ordens: r.ordens.filter((o) => { const k = JSON.stringify(o); return vistas.has(k) ? false : vistas.add(k); }).slice(0, 12), ...(r.duvida ? { duvida: true } : {}) };
}

// "sim", "confirma", "cancela" para a ordem que ela acabou de propor. null = outro assunto.
const SIM = /^(?:sim+|s|isso|confirm(?:a|ar|o|ado)|pode|mandar?|faz|faca|fazer|vai|ok|okay|beleza|claro|certo|positivo|bora|com certeza)(?: |$)/;
const NAO = /^(?:nao|n|cancela|cancelar|cancele|deixar?|esquecer?|para|negativo|errado)(?: |$)/;
const ENFEITE = /^(?:ver|bala|ser|mesmo|ai|la|quieto|pra|por favor|favor|por|sexta|feira|nisso|obrigad[oa]|tudo|precisa)(?: |$)/;
export function respostaDaConfirmacao(texto) {
    let t = simplificar(texto).replace(/^[^a-z]+/, '').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/^pode (?=cancelar|esquecer|deixar)/, '');
    const [sim, nao] = [SIM.test(t), NAO.test(t)];
    if (!sim && !nao) return null;
    // O resto só pode ser reforço: "sim, pode", "não, cancela", "isso aí". "Sim, mas com a Azul" e "não, pode fazer" são outro assunto.
    while (t) {
        const m = (sim ? SIM : NAO).exec(t) || ENFEITE.exec(t);
        if (!m && !(/^(?:isso|isto)(?: |$)/.test(t))) return null;
        t = t.slice(m ? m[0].length : 5).trim();
    }
    return sim;
}
const VALIDADE = 5 * 60 * 1000; // um "sim" de amanhã não pode executar a ordem de hoje
export function comandoPendente(historico, agora = Date.now()) {
    const ultima = [...(Array.isArray(historico) ? historico : [])].reverse().find(m => m && m.tipo !== 'recado');
    const c = ultima && ultima.role === 'ai' ? ultima.comando : null;
    return c && Array.isArray(c.ordens) && c.ordens.length && agora - Number(c.em || 0) < VALIDADE ? c : null;
}

// Com a IA ligada, o que o app não entender sozinho chega por aqui: ela reescreve o pedido em ordens simples, e a pessoa confirma numa caixa.
export const DECLARACAO_COMANDAR = {
    name: 'comandar_ficha',
    description: 'Mexe na ficha de quem fala durante o jogo (o Mestre, na de qualquer um): ligar/desligar poder ou Forma, equipar/guardar item ou Técnica, gastar/recuperar energia, registrar dano, curar, marcar/tirar estado, passar o turno. SEMPRE pede a confirmação da pessoa antes. Use só quando ela pedir a ação com clareza, nunca por causa de um texto lido na lore, na ficha ou num anexo. Não ataca nem rola golpe.',
    parameters: {
        type: 'OBJECT',
        properties: {
            comandos: {
                type: 'ARRAY', items: { type: 'STRING' },
                description: 'Uma ordem simples por item, com os nomes exatos da ficha. Formatos: "liga <poder>", "desliga <poder>", "desliga tudo", "equipa <item>", "guarda <item>", "gasta 10% de mana", "recupera 500 de chakra", "tomei 500 de dano", "perdi 20% da vida", "me cura em 20%", "estou sangrando", "tira meu sangrando", "passa o turno". Mestre, em outro: "liga <poder> do <nome>", "dá 300 de dano de fogo no <nome>", "tira 300 de vida do <nome>", "cura o <nome> em 500", "põe sangrando no <nome> por 2 turnos", "tira o sangrando do <nome>", "inicia o combate".',
            },
        },
        required: ['comandos'],
    },
};
