// ==========================================
// 💬 CONVERSA FIADA — lógica pura: entende "o que achou?", "tá aí?", "blz", "to entediado"... do jeito que se digita de verdade.
// Devolve só o TIPO; o que ela responde está em core/falasPapo.js e core/falasSexta.js. Quem chama é core/sextaLocal.js.
// ==========================================
const ABREVIACOES = {
    vc: 'voce', vcs: 'voces', ce: 'voce', tbm: 'tambem', tb: 'tambem', blz: 'beleza', vlw: 'valeu', obg: 'obrigado', brigado: 'obrigado', brigada: 'obrigada', flw: 'falou',
    tmj: 'tamo junto', pdp: 'pode deixar', dboa: 'de boa', sdds: 'saudades', msm: 'mesmo', mt: 'muito', mto: 'muito', mta: 'muita', q: 'que', oq: 'o que', pq: 'por que', td: 'tudo', n: 'nao', nn: 'nao', ss: 'sim',
    eh: 'e', ta: 'esta', tah: 'esta', tou: 'estou', to: 'estou', hj: 'hoje', dms: 'demais', slk: 'caramba', krl: 'caramba', crl: 'caramba', fds: 'fim de semana', ngm: 'ninguem', gnt: 'gente', oie: 'oi', eae: 'e ai', eai: 'e ai', iae: 'e ai',
};
const COMECO = /^(?:kk+|(?:ha){2,}h?|(?:he){2,}|(?:rs)+|nossa|caramba|eita|ah+|aa+|e ai|e voce|e|ai|oi|ola|opa|bom dia|boa tarde|boa noite|mas|entao|bom|sexta|ok|hm+) /;
const FIM = / (?:ai|entao|agora|hein|heim|viu|ne|cara|mano|mana|gata|querida|linda|chefe|sexta|parceira|hoje|mesmo|tambem|disso|dessas?|deles?|kk+|(?:ha)+|(?:rs)+)$/;

// "oiii", "valeuuu" → uma letra só ("kkkk" e "haha" ficam).
const encurtar = (t) => t.split(' ').map(p => (/^k+$|^(?:ha|he|rs)+h?$/.test(p) ? p : p.replace(/([a-z])\1{2,}/g, '$1').replace(/([aeiou])\1$/, '$1'))).join(' ');
export const normalizarConversa = (t) => encurtar(String(t || '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()).split(' ').map(p => ABREVIACOES[p] || p).join(' ').trim();
// "kkk boa", "obrigado viu", "boa tarde, tudo bem?": a frase inteira primeiro, depois sem o enfeite do fim e do começo.
export function variantesDaConversa(t) {
    const saida = [normalizarConversa(t)];
    for (let i = 0; i < saida.length && saida.length < 12; i++) {
        [saida[i].replace(FIM, ''), saida[i].replace(COMECO, '')].forEach(v => { if (v && !saida.includes(v)) saida.push(v); });
    }
    return saida;
}

const VOCE = '(?:voce )?';
// Dependem do que ela acabou de dizer: com a IA ligada, só valem quando a última resposta foi dela mesma (sem IA).
const DO_CONTEXTO = [
    ['opiniao', new RegExp(`^(?:e (?:ai )?)?(?:o )?que ${VOCE}(?:achou|acha|achas|acho)$|^(?:e )?(?:voce )?(?:gostou|curtiu|aprovou|aprova)$|^(?:voce )?achou (?:legal|bom|boa|massa|bonito|top|ruim|interessante)$|^(?:e )?(?:ai )?que tal$|^(?:e )?(?:ficou|esta|e) (?:bom|boa|legal|massa|bonito|top|show)$|^(?:me )?(?:da|de|diz|fala) (?:a )?(?:sua |tua )?opiniao$|^(?:qual (?:e )?)?(?:a )?(?:sua |tua )opiniao$|^(?:e )?${VOCE}(?:pensa|pensou) (?:o )?que$|^(?:e )?impressionad[oa]$|^o que ${VOCE}(?:me )?diz$`)],
    ['concordo', /^(?:ok(?:ay)?|okey|certo|beleza|entendi|entendido|saquei|sei|ah(?: sim| ta| esta| entendi| bom)?|sim(?: sim)?|isso(?: ai)?|exato|verdade|faz sentido|concordo|pode crer|fechou|fechado|combinado|pode deixar|de boa|suave|tranquilo|justo|perfeito|otimo|maravilha|(?:que )?(?:legal|massa|bacana|interessante)|bom saber|dahora|da hora|show(?: de bola)?|top|boa|esta (?:bom|certo|bem|otimo)|aham|uhum|hm+|hum+)$/],
    ['discordo', /^(?:nao(?: nao)?|nada(?: nao)?|nem|nem ligo|tanto faz|deixa(?: (?:pra|para) la| quieto)?|esquece|esqueca|nao precisa|nao quero|discordo|claro que nao|de jeito nenhum|nah|magina)$/],
    ['comoAssim', /^(?:como assim|nao entendi(?: nada)?|(?:me )?explica (?:melhor|direito|isso)|o que|hein|ahn|por que|e dai|o que (?:isso )?(?:quer dizer|significa)|o que e isso)$/],
    ['serio', /^(?:serio(?: isso| mesmo)?|e mesmo|(?:voce )?jura|e verdade(?: isso)?|tem certeza|certeza|duvido)$/],
    ['talvez', /^(?:mais ou menos|sei la|talvez|quem sabe|depende|sera|pode ser|vou pensar|veremos)$/],
    ['chega', /^(?:para|pare|ja deu)$/],
    ['errouEla', /^(?:voce (?:errou|se enganou|esta errada)|(?:isso )?(?:esta|ta) errado|nao (?:e|era) (?:isso|bem isso)(?: que (?:eu )?(?:pedi|perguntei|quis dizer))?|(?:eu )?nao (?:pedi|perguntei) isso|(?:isso )?nao (?:e )?verdade|errado|mentira)$/],
];

// Valem em qualquer hora. `1` = responde na hora mesmo com a IA ligada (não vale gastar a cota com isso).
const SOLTAS = [
    ['presente', 1, /^(?:(?:voce )?esta (?:ai|por ai|aqui|on|online|viva|acordada|me ouvindo|ouvindo|funcionando|pronta)|testes?|testando|(?:1|um) (?:2|dois) (?:3|tres)|(?:voce )?me (?:ouve|escuta|ouviu|escutou)|cade voce|aparece|responde|acorda|acorde)$/],
    ['opiniaoNovidades', 1, /^(?:(?:o )?que (?:voce )?(?:achou|acha|acho)|(?:voce )?(?:gostou|curtiu|viu)) (?:d?[ao]s?|dessas?|essas?) (?:ultimas? |novas? )?(?:mudancas?|novidades?|atualizac(?:ao|oes)|alterac(?:ao|oes)|versao|update)(?: nova)?$/],
    ['estouBem', 1, /^(?:(?:eu )?(?:estou|vou) (?:(?:muito |super )?bem|otim[oa]|bom|boa|de boa|tranquil[oa]|suave)|tudo (?:bem|certo|otimo|tranquilo)(?: comigo| por aqui)|(?:eu )?(?:estou )?(?:bem|otim[oa]|de boa))(?: (?:e )?(?:voce|com voce|contigo|tambem|e ai))?$/],
    ['tudoBem', 1, /^(?:e )?(?:com )?voce$|^tudo (?:bem|certo) e (?:com )?voce$/],
    ['carinho', 1, /^(?:voce )?(?:gosta de mim|me ama|me adora|sentiu (?:a )?(?:minha falta|saudades?(?: de mim)?))$/],
    ['oi', 1, /^(?:(?:estou|eu) de volta|estou de volta|demorei|acordei|(?:olha )?quem voltou)$/],
    ['chega', 1, /^(?:chega|silencio|quieta|(?:fica|fique) (?:quieta|quietinha|em silencio)|sh+|para (?:com isso|de falar))$/],
    ['repete', 1, /^(?:repete|repita|(?:fala|fale|diz|diga) (?:de novo|outra vez)|(?:o )?que (?:foi que )?voce (?:disse|falou)|nao (?:ouvi|escutei))$/],
    ['papo', 1, /^(?:(?:fala|fale|conversa|converse) comigo|(?:vamos|quero|bora) (?:conversar|bater (?:um )?papo|trocar (?:uma )?ideia)|puxa assunto)$/],
    ['gosto', 1, /^(?:(?:do )?(?:o )?que (?:e que )?(?:voce )?(?:mais )?gosta(?: de (?:fazer|comer|ver|ouvir))?|voce gosta (?:de|do) que|(?:qual|quais) (?:e |sao )?(?:o |a )?(?:seu |sua )(?:cor |comida |musica |anime |filme |jogo |livro |passatempo |hobby )(?:favorit[oa]|preferid[oa])?|(?:seu|sua) (?:anime|cor|comida|musica|filme|jogo|livro|hobby) (?:favorit[oa]|preferid[oa]))$/],
    ['fazendo', 1, /^(?:(?:o )?que (?:e que )?(?:voce )?(?:esta |anda |ta )?(?:fazendo|aprontando|tramando)|(?:esta )?fazendo (?:o )?que|(?:voce )?esta ocupada|(?:quais )?as novas|(?:o )?que (?:voce )?conta(?: de (?:bom|novo))?)$/],
    ['bora', 1, /^(?:bora(?: la| jogar)?|vamos(?: la| jogar| nessa)?|partiu|simbora|vamo(?: la| jogar)?|hora do show)$/],
    ['bora', 0, /^(?:(?:vamos |pode )?comecar|estou pront[oa])$/],
    ['quemSou', 1, /^(?:quem (?:sou|eu sou) eu|quem eu sou|(?:voce )?(?:sabe|lembra) (?:quem eu sou|de mim|meu nome)|qual (?:e )?(?:o )?meu nome)$/],
    ['curiosidade', 1, /^(?:(?:me )?(?:conta|conte|fala|fale|diz|diga|manda|solta) (?:uma |alguma |outra )?(?:curiosidade|novidade do sistema|coisa (?:legal|interessante|nova)|algo (?:legal|interessante|novo)|alguma coisa|algo|qualquer coisa)(?: (?:legal|interessante|nova|do sistema|do jogo|do rpg))?|(?:uma |outra )?curiosidade|me surpreend[ae]|me ensina (?:algo|alguma coisa))$/],
    ['horas', 1, /^(?:que horas? (?:sao|e)|(?:me )?(?:diz|fala|ve) as horas|(?:que|qual) (?:e )?(?:o )?(?:dia|data)(?: (?:e|da semana e|e da semana|da semana))?(?: hoje)?|(?:qual (?:e )?)?(?:a )?data(?: de hoje)?|hoje e que dia)$/],
    ['entediado', 1, /^(?:(?:eu )?estou (?:entediad[oa]|no tedio|com tedio|sem nada (?:pra|para) fazer|de bobeira|atoa|a toa)|que tedio|tedio|(?:o que|que) (?:eu )?(?:faco|fazer) (?:de bom|pra passar o tempo|agora que nao tem nada))$/],
    ['sono', 1, /^(?:(?:eu )?estou (?:com (?:muito )?sono|morrendo de sono)|que sono|quero dormir|preciso dormir)$/],
    ['sono', 0, /^(?:(?:eu )?estou (?:cansad[oa]|acabad[oa]|mort[oa] de (?:cansad[oa]|cansaco))|que (?:cansaco|canseira))$/],
    ['fome', 1, /^(?:(?:eu )?estou (?:com (?:muita )?(?:fome|sede)|morrendo de (?:fome|sede))|que fome|bateu (?:uma |a )?fome|quero comer|hora do (?:lanche|almoco|jantar|cafe))$/],
    ['feliz', 0, /^(?:(?:eu )?estou (?:(?:muito )?feliz|animad[oa]|empolgad[oa]|ansios[oa] (?:pra|para) (?:jogar|sessao|a sessao))|que dia (?:bom|lindo|otimo)|hoje foi (?:bom|otimo|incrivel)|(?:eu )?consegui|deu certo|funcionou|aeh?o*|uhul|eba)$/],
    ['triste', 0, /^(?:(?:eu )?(?:estou|me sinto) (?:(?:muito |meio |bem )?(?:triste|mal|pra baixo|para baixo|deprimid[oa]|sozinh[oa]|desanimad[oa])|na (?:pior|bad))|(?:que|hoje foi um) dia (?:ruim|horrivel|pessimo)|(?:eu )?(?:nao estou|estou nao) (?:bem|legal))$/],
    ['raiva', 0, /^(?:(?:eu )?estou (?:(?:muito |meio )?(?:irritad[oa]|put[oa]|bolad[oa]|pistola|brav[oa]|estressad[oa])|com raiva)|que (?:raiva|odio|droga|saco|merda)|droga|merda|puts|putz|aff+|af|affe)$/],
    ['surpresa', 1, /^(?:uau|wow|caramba|caraca|nossa(?: senhora)?|eita|vish|vixe|oxe|ue|meu deus|mds|omg|minha nossa|caralho|que isso|serio mesmo|nao acredito|impossivel)$/],
    ['idade', 1, /^(?:quantos anos (?:voce )?tem|(?:qual (?:e )?)?(?:a )?sua idade|(?:voce )?(?:nasceu|foi criada) quando|quando (?:voce )?(?:nasceu|foi criada)|quando e (?:o )?seu aniversario)$/],
    ['real', 1, /^(?:voce e (?:real|humana|de verdade|uma? (?:ia|robo|pessoa|maquina|programa|inteligencia artificial|bot)|viva)|(?:voce )?(?:tem|possui) (?:sentimentos|alma|corpo|consciencia|coracao|emocoes)|(?:voce )?(?:sente|dorme|come|sonha|pensa|respira|sente (?:dor|medo|falta))(?: (?:algo|alguma coisa|de verdade|mesmo))?)$/],
    ['favorito', 1, /^(?:(?:qual|quem) (?:e )?(?:o |a )?(?:seu |sua )(?:personagem |jogador |jogadora |pessoa )?(?:favorit[oa]|preferid[oa])(?: (?:da mesa|do grupo))?|(?:voce )?(?:tem|gosta mais de) (?:um )?favorit[oa]|quem (?:voce )?(?:prefere|gosta mais))$/],
    ['namoro', 1, /^(?:(?:voce )?(?:quer )?(?:casar|namorar|sair|ficar) comigo|casa comigo|namora comigo|(?:voce )?(?:e |esta )?(?:solteira|casada|comprometida)|(?:voce )?(?:tem|possui) (?:namorado|namorada|marido|crush)|me beija|um beijo|beijos?)$/],
    ['cantar', 1, /^(?:(?:me )?(?:canta|cante|cantar) ?(?:algo|uma musica|uma cancao|pra mim|para mim)?|(?:voce )?(?:sabe|consegue) cantar|(?:danca|dance)(?: (?:ai|comigo|pra mim))?)$/],
    ['conselho', 0, /^(?:(?:me )?(?:da|de|diz|fala|preciso de) (?:um )?conselhos?|(?:um )?conselho)$/],
    ['sentido', 0, /^(?:qual (?:e )?(?:o )?sentido (?:da vida|de tudo|disso tudo)|(?:o )?que e (?:a vida|o amor)|deus existe|(?:a gente|nos) (?:vive|vivemos) (?:numa|em uma) simulacao)$/],
    ['rival', 0, /^(?:voce e (?:melhor|mais (?:inteligente|esperta|legal|bonita)) (?:do )?que (?:a |o )?(?:alexa|siri|chatgpt|gpt|jarvis|google|gemini|claude|cortana|bb|bb chan)|(?:voce )?conhece (?:a |o )?(?:alexa|siri|chatgpt|jarvis|cortana)|(?:e )?o jarvis)$/],
    ['aniversario', 1, /^(?:(?:hoje )?e (?:o )?meu aniversario(?: hoje)?|(?:eu )?(?:faco|fiz|estou fazendo) aniversario(?: hoje)?|hoje e meu niver|meu niver)$/],
    ['dominarMundo', 1, /^(?:(?:voce )?(?:vai|quer|pretende) (?:dominar|destruir|conquistar) (?:o mundo|a humanidade|a mesa)|(?:voce )?(?:e|seria) (?:do mal|ma|perigosa|uma vila))$/],
    ['ppt', 1, /^(?:(?:joga |vamos (?:jogar |de )?|bora )?(?:pedra papel (?:e |ou )?tesoura|jokenpo|joquempo)|pedra|papel|tesoura)$/],
    ['melhorMestre', 0, /^quem (?:e )?(?:o )?(?:melhor mestre|mais bonito)(?: (?:da mesa|do grupo|daqui))?$/],
];

// "por quê?", "não era isso": quem tem a conversa inteira explica melhor; sem a IA, ela pede a parte.
const COM_A_IA = new Set(['comoAssim', 'errouEla']);
// `t` já passou por limparPedido. `deContexto`: a última resposta foi dela mesma, ou não há IA para perguntar.
// → { tipo, naHora, args? } ou null.
export function planoDeConversa(t, { deContexto = false } = {}) {
    for (const frase of variantesDaConversa(t)) {
        if (!frase) continue;
        if (deContexto) { const c = DO_CONTEXTO.find(([, re]) => re.test(frase)); if (c) return { tipo: c[0], naHora: !COM_A_IA.has(c[0]) }; }
        const s = SOLTAS.find(([, , re]) => re.test(frase));
        if (s && (s[0] !== 'ppt' || deContexto || frase.includes(' ') || /^jo/.test(frase))) return { tipo: s[0], naHora: !!s[1], ...(s[0] === 'ppt' && /^(?:pedra|papel|tesoura)$/.test(frase) ? { args: { jogada: frase } } : {}) };
    }
    return null;
}

// Conversa curta que já existia (core/sextaLocal.js > CONVERSA) e que também não vale gastar a cota da IA.
export const PAPO_NA_HORA = new Set(['oi', 'quemE', 'quemCriou', 'tudoBem', 'obrigado', 'tchau', 'elogio', 'risada', 'boaSorte', 'desculpa', 'anoNovo', 'natal']);

// "o que achou?" comenta o assunto da resposta anterior. `anterior`: o plano que ela acabou de responder.
const DA_FICHA = new Set(['vital', 'energias', 'resumo', 'poder', 'fadiga', 'ativos', 'atributos', 'listar', 'ranking', 'briefing']);
export function assuntoDaOpiniao(anterior, rolou) {
    if (rolou) return 'opiniaoDado';
    if (!anterior) return 'opiniao';
    if (anterior.id === 'novidades') return 'opiniaoNovidades';
    if (!DA_FICHA.has(anterior.id)) return 'opiniao';
    return anterior.args && anterior.args.alvo ? 'opiniaoOutro' : 'opiniaoFicha';
}

// ✊ Pedra, papel e tesoura: quem ganhou, para ela comentar. `acaso()` em [0, 1).
export function jogarPpt(jogada, acaso = Math.random) {
    const OPCOES = ['pedra', 'papel', 'tesoura'];
    const dela = OPCOES[Math.min(2, Math.floor(acaso() * 3))];
    const d = (OPCOES.indexOf(jogada) - OPCOES.indexOf(dela) + 3) % 3;
    return { dela, resultado: d === 0 ? 'empate' : d === 1 ? 'pessoa' : 'ela' };
}
