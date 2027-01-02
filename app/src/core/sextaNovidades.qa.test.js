import { describe, it, expect } from 'vitest';
import { responderNovidades, areaDoPedido } from './novidades.js';
import { entenderLocal, limparPedido, pareceCriacao } from './sextaLocal.js';
import { responderLocal } from './sextaLocalRespostas.js';

const ficha = { poderes: [{ nome: 'Fênix Verde', categoria: 'poder' }], inventario: [], ataquesElementais: [] };
const base = { ficha, nomes: ['Natsu', 'Kage', 'Bruno'], isMestre: false, semIA: false };
const plano = (t, extra = {}) => entenderLocal(t, { ...base, ...extra });

describe('formas de pedir as mudanças', () => {
    it.each([
        ['quais as últimas mudanças?', {}],
        ['quais as ultimas mudancas', {}],
        ['QUAIS AS ÚLTIMAS MUDANÇAS?!', {}],
        ['Sexta, quais as últimas mudanças?', {}],
        ['Sexta-Feira, quais foram as últimas mudanças?', {}],
        ['quais as últimas mudanças, sexta?', {}],
        ['ei sexta quais sao as ultimas atualizacoes', {}],
        ['e aí sexta, alguma novidade?', {}],
        ['novidades?', {}],
        ['tem novidade aí?', {}],
        ['teve atualização?', {}],
        ['o que há de novo?', {}],
        ['o que tem de novo no app?', {}],
        ['o que mudou por aqui?', {}],
        ['o que foi mudado?', {}],
        ['o que atualizaram no sistema?', {}],
        ['quais as mudanças recentes?', {}],
        ['patch notes', {}],
        ['notas da versão', {}],
        ['quais os últimos updates', {}],
        ['me diz as últimas mudanças por favor', {}],
        ['pode me mostrar as novidades?', {}],
        ['queria saber o que mudou', {}],
        ['quero ver as atualizações', {}],
        ['quero que você cheque as últimas mudanças', {}],
        ['Sexta, quero que vc me mostre as últimas mudanças', {}],
        ['quero que você veja as novidades', {}],
        ['da uma olhada nas últimas atualizações', {}],
        // gírias e jeitos comuns
        ['oq mudou?', {}],
        ['o q mudou', {}],
        ['quais as novidades de hoje', { quando: 'hoje' }],
        ['quero que você me mostre o que mudou', {}],
        ['quero que você me diga o que mudou', {}],
        ['quero que você me conte as novidades', {}],
        ['quero que você detalhe a mudança 2', { item: 2 }],
        ['quero que você leia as últimas mudanças', {}],
        ['mudou alguma coisa?', {}],
        ['teve alguma mudança?', {}],
        ['mostra o que mudou', {}],
        ['quero que você veja o que mudou', {}],
        // por área
        ['o que mudou no mapa?', { area: 'mapa' }],
        ['novidades do grimório', { area: 'grimorio' }],
        ['mudanças no arsenal', { area: 'arsenal' }],
        ['o que mudou na aba de combate?', { area: 'combate' }],
        ['o que mudou nos pactos', { area: 'pactos' }],
        ['atualizações das configurações', { area: 'config' }],
        ['o que mudou nas vantagens de elementos', { area: 'vantagens' }],
        ['o que mudou na cura?', { area: 'cura' }],
        ['o que mudou em você?', { area: 'sexta' }],
        // por dia
        ['o que mudou hoje?', { quando: 'hoje' }],
        ['o que mudou ontem', { quando: 'ontem' }],
        ['quais as mudanças de ontem?', { quando: 'ontem' }],
        ['novidades desta semana', { quando: 'semana' }],
        ['o que mudou nessa última semana?', { quando: 'semana' }],
        ['o que mudou no mapa desde ontem', { area: 'mapa', quando: 'desdeOntem' }],
        // do amigo
        ['o que o meu amigo mexeu?', { autor: 'outro' }],
        ['o que meu parceiro atualizou hoje', { autor: 'outro', quando: 'hoje' }],
        ['novidades do meu colega no mapa', { autor: 'outro', area: 'mapa' }],
        ['mudanças que o meu amigo fez', { autor: 'outro' }],
        // detalhe
        ['detalha a mudança 1', { item: 1 }],
        ['detalhes da atualização 12', { item: 12 }],
        ['me fala mais sobre a mudança número 4', { item: 4 }],
        ['explica a novidade 2', { item: 2 }],
        ['Sexta, conta mais sobre a última atualização', { item: 1 }],
        ['detalha a mudança 0', { item: 1 }],
    ])('%s', (t, args) => {
        expect(plano(t)).toMatchObject({ id: 'novidades', args });
        expect(plano(t).args).toEqual(args);
    });
    it('sem IA também vale, e o pedido não mexe em nada', () => {
        const p = plano('quais as últimas mudanças?', { semIA: true });
        expect(p).toEqual({ id: 'novidades', args: {} });
        expect(p.acao).toBeUndefined();
    });
});

describe('frases parecidas que não são sobre o app', () => {
    it.each([
        'o que mudou na história?', 'o que mudou na lore', 'o que mudou no mundo?', 'o que mudou no reino depois da guerra?', 'tem novidade do rei?',
        'alguma novidade na taverna?', 'o que há de novo na vila?', 'qual a mudança de plano?', 'o que mudou no Bruno?', 'novidades do Natsu',
        'o que o Bruno mudou?', 'o que meu personagem mudou?', 'o que mudou em mim?', 'o que mudou na ficha do Bruno?', 'o que mudou na minha ficha de RPG?',
        'o que mudou na minha mana?', 'o que mudou na vida do Kage?', 'atualizações do personagem', 'mudanças no meu arsenal', 'o que mudou nas minhas formas?',
        'mudança de forma', 'tem alguma mudança de forma?', 'o que mudou na transformação dele?', 'alteração de classe', 'quero mudar de raça',
        'muda o clima para chuva', 'o que mudou no clima?', 'tem mudança no tempo?', 'mudança de clima', 'o que mudou na cena?',
        'o que mudou depois do golpe?', 'o que mudou no turno dele?', 'mudou a iniciativa?', 'o que mudou na luta contra o boss?', 'o ataque mudou?',
        'atualiza minha vida', 'me atualiza', 'atualize o dano do Bruno', 'detalha a mudança de fase', 'detalha a última luta',
        'detalha a mudança do Bruno', 'o que meu amigo disse?', 'mudei de ideia', 'qual a versão da história verdadeira?', 'que mudança você faria na minha build?',
        'crie uma novidade para a campanha', 'o que mudou no Bruno desde ontem?',
    ])('%s', (t) => {
        expect(plano(t)?.id).not.toBe('novidades');
        expect(plano(t, { semIA: true, isMestre: true })?.id).not.toBe('novidades');
    });
    it('área só de parte do app', () => {
        ['historia', 'Bruno', 'ficha', 'clima', 'forma', ''].forEach(a => expect(areaDoPedido(a)).toBe(''));
        expect(areaDoPedido('Grimório Supremo')).toBe('grimorio');
        expect(areaDoPedido('BB-chan')).toBe('sexta');
    });
});

describe('"quero que você <verbo>" não muda os outros pedidos', () => {
    it.each([
        ['quero que você abra o mapa', 'abra o mapa', 'abrir'],
        ['quero que você me mostre a minha vida', 'me mostre a minha vida', 'vital'],
        ['queria que você me diga de quem é a vez', 'de quem é a vez', 'vez'],
        ['preciso que você confira minha fadiga', 'minha fadiga', 'fadiga'],
        ['quero que você veja quanto de mana eu tenho', 'quanto de mana eu tenho', 'vital'],
        ['quero que você role 2d6+3', 'role 2d6+3', 'rolar'],
        ['quero que você marque o Bruno no mapa', 'marque o Bruno no mapa', 'marcar'],
        ['quero que você liste os meus poderes', 'liste os meus poderes', 'listar'],
        ['quero que me mostre o grimório', 'mostre o grimório', 'abrir'],
        ['quero que você me explique o que faz Fênix Verde', 'o que faz Fênix Verde', 'item'],
        ['gostaria que você verifique meu poder', 'meu poder', 'poder'],
    ])('%s = %s', (a, b, id) => {
        expect(plano(b)?.id).toBe(id);
        expect(plano(a)).toEqual(plano(b));
    });
    it.each(['quero que o Kage morra', 'quero que você seja o vilão', 'quero que a vida dele acabe', 'quero que chova', 'quero que você narre a luta'])('%s segue inteiro', (t) => {
        expect(limparPedido(t)).toBe(t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
        expect(plano(t)).toBeNull();
    });
    it('pedido de criação continua sendo criação', () => {
        expect(pareceCriacao('quero que você crie uma técnica de fogo')).toBe(true);
        expect(plano('quero que você crie uma técnica de fogo')).toBeNull();
    });
    it('"checa" só é enfeite quando vem pergunta sobre algo', () => {
        expect(limparPedido('checa minha vida')).toBe('minha vida');
        expect(limparPedido('checa o Bruno')).toBe('checa o bruno');
    });
});

const agora = new Date(2027, 0, 1, 0, 5).getTime();
const m = (data, extra = {}) => ({ data: data.toISOString(), autor: 'JoaoRicardo70', titulo: 'Coisa nova', ...extra });
const dono = (lista, args = {}, quando = agora) => responderNovidades(args, { lista, verTudo: true, criador: true, agora: quando });

describe('datas', () => {
    it.each([
        ['cinco minutos depois da meia-noite', new Date(2027, 0, 1, 0, 0), agora, 'Hoje'],
        ['virada de ano', new Date(2026, 11, 31, 23, 59), agora, 'Ontem'],
        ['dois dias, outro ano', new Date(2026, 11, 30, 23, 59), agora, '30/12'],
        ['virada de mês', new Date(2027, 1, 28, 23, 59), new Date(2027, 2, 1, 0, 1).getTime(), 'Ontem'],
        ['ano bissexto', new Date(2028, 1, 29, 12), new Date(2028, 2, 1, 12).getTime(), 'Ontem'],
        ['data no futuro', new Date(2027, 0, 5, 12), agora, 'Hoje'],
    ])('%s', (_, data, ref, rotulo) => expect(dono([m(data)], {}, ref).texto).toContain(`**${rotulo}**\n- 1:`));
    it('semana: 6 dias entra, 7 não', () => {
        const lista = [m(new Date(2026, 11, 26, 0, 0)), m(new Date(2026, 11, 25, 23, 59))];
        expect(dono(lista, { quando: 'semana' }).texto.match(/- \d+/g)).toEqual(['- 1']);
        expect(responderNovidades({}, { lista, agora }).texto).toContain('**1** mudança nos últimos 7 dias');
    });
    it('"hoje" e "ontem" viram na meia-noite', () => {
        const lista = [m(new Date(2026, 11, 31, 23, 59))];
        expect(dono(lista, { quando: 'ontem' }).texto).toContain('- 1:');
        expect(dono(lista, { quando: 'hoje' }).texto).toContain('Nenhuma mudança hoje');
    });
    it('jogador sem nada na semana: só a data', () => {
        const r = responderNovidades({}, { lista: [m(new Date(2026, 11, 1, 12), { titulo: 'SEGREDO' })], agora });
        expect(r.texto).toBe('🆕 Nada novo nos últimos 7 dias. A última mudança foi em 01/12.');
    });
});

const varias = (n) => Array.from({ length: n }, (_, i) => m(new Date(2026, 11, 31, 20), { titulo: `Item ${i + 1}` }));

describe('quantidades', () => {
    it('0: avisa que veio sem lista (para qualquer um)', () => {
        [true, false].forEach(verTudo => expect(responderNovidades({ item: 1 }, { lista: [], verTudo, agora })).toEqual({ erro: 'Esta versão do app veio sem a lista de mudanças.' }));
    });
    it('1: singular, sem "E mais" nem "pelo menos"', () => {
        const r = dono(varias(1));
        expect(r.fala).toBe('Uma mudança. A mais recente: Item 1.');
        expect(r.texto).not.toContain('E mais');
        expect(responderNovidades({}, { lista: varias(1), agora }).texto).toBe('🆕 O app recebeu **1** mudança nos últimos 7 dias.');
        expect(dono(varias(1), { item: 1 }).opcoes).toEqual(['Quais as últimas mudanças?']);
    });
    it.each([[8, ''], [9, 'E mais 1.'], [40, 'E mais 32.']])('%i mudanças: 8 na tela', (n, resto) => {
        const r = dono(varias(n));
        expect(r.texto.match(/^- \d+:/gm)).toHaveLength(8);
        if (resto) expect(r.texto.endsWith(resto)).toBe(true); else expect(r.texto).not.toContain('E mais');
        expect(r.fala).toBe(`${n} mudanças. A mais recente: Item 1.`);
        expect(responderNovidades({}, { lista: varias(n), agora }).texto).toContain(`pelo menos **${n}** mudanças`);
    });
    it('40: o último detalhe não oferece o 41º; o 41 não existe', () => {
        expect(dono(varias(40), { item: 40 }).opcoes).toEqual(['Quais as últimas mudanças?']);
        expect(dono(varias(40), { item: 39 }).opcoes).toEqual(['Quais as últimas mudanças?', 'Detalha a mudança 40']);
        expect(dono(varias(40), { item: 41 }).erro).toBe('Eu só tenho as 40 últimas mudanças.');
    });
    it('os botões oferecidos são entendidos', () => {
        [...dono(varias(9)).opcoes, ...dono(varias(9), { item: 2 }).opcoes].forEach(o => expect(plano(o, { semIA: true })).not.toBeNull());
        responderNovidades({}, { lista: varias(2), agora }).opcoes.forEach(o => expect(plano(o, { semIA: true })).not.toBeNull());
    });
});

describe('autor e título esquisitos', () => {
    const d = new Date(2026, 11, 31, 20);
    it('autor vazio não quebra', () => {
        const lista = [m(d, { autor: '' })];
        expect(dono(lista).texto).not.toMatch(/undefined|null|você/);
        expect(dono(lista, { autor: 'outro' }).texto).toContain('- 1:');
        expect(dono(lista, { item: 1 }).texto).not.toMatch(/undefined|null/);
    });
    it.each([
        ['**Negrito** e `código`', 'Negrito e código'],
        ['🗺️ Mapa novo', 'Mapa novo'],
        ['⚡✨ Dois emojis', 'Dois emojis'],
        ['👍🏽 Aprovado', 'Aprovado'],
        ['Aspas "duplas" e \'simples\'', 'Aspas "duplas" e \'simples\''],
        ['<img src=x onerror=alert(1)>', '<img src=x onerror=alert(1)>'],
        ['Emoji no meio 🔥 fica', 'Emoji no meio 🔥 fica'],
        ['Corrige o campo vida_maxima da ficha', 'Corrige o campo vida_maxima da ficha'],
    ])('título %s', (titulo, esperado) => {
        expect(dono([m(d, { titulo })]).texto).toContain(`- 1: ${esperado} · JoaoRicardo70`);
    });
});

const SEGREDOS = /SEGREDO|Kage|natsu|Ricardo|DESCRICAO|Item \d/i;
const secretas = [
    m(new Date(2026, 11, 31, 20), { autor: 'natsuackermann', titulo: 'SEGREDO: Kage é o vilão no mapa', descricao: 'DESCRICAO SEGREDO' }),
    m(new Date(2026, 11, 1, 12), { titulo: 'SEGREDO antigo do Kage', descricao: 'DESCRICAO' }),
];
const ARGS = [{}, { item: 1 }, { item: 2 }, { item: 99 }, { autor: 'outro' }, { quando: 'hoje' }, { quando: 'ontem' }, { quando: 'semana' }, { area: 'mapa' }, { area: 'sexta' }, { area: 'inexistente' }, { autor: 'outro', quando: 'ontem', area: 'mapa', item: 1 }];

describe('jogador não vaza nada', () => {
    it.each(ARGS.map(a => [JSON.stringify(a), a]))('%s', (_, args) => {
        [false, true].forEach((criador) => {
            const r = responderNovidades(args, { lista: secretas, criador, agora });
            expect(JSON.stringify(r)).not.toMatch(SEGREDOS);
            expect(r.texto).toBe('🆕 O app recebeu **1** mudança nos últimos 7 dias. Mexeram em: Mapa.');
            expect(r.fala).toBeUndefined();
        });
    });
});

describe('pelo responderLocal', () => {
    const chamar = (estado, extra = {}) => responderLocal({ id: 'novidades', args: {} }, { estado, executar: async () => ({}), sorteio: 0.99, semIA: true, ...extra });
    const comLista = async (fn) => {
        const antes = globalThis.__NOVIDADES__;
        globalThis.__NOVIDADES__ = [m(new Date(), { autor: 'natsuackermann', titulo: 'SEGREDO do Kage' })];
        try { await fn(); } finally { globalThis.__NOVIDADES__ = antes; }
    };
    it.each([
        ['criador', { meuNome: 'Natsu Ackermann', nickLogin: 'natsu' }, {}, '· você'],
        ['criador com Vida em perigo', { meuNome: 'Natsu', nickLogin: 'natsu' }, { tom: 'perigo' }, '· você'],
        ['Mestre', { meuNome: 'Bia', isMestre: true }, { tom: 'mestre' }, '· natsuackermann'],
        ['BB (Mestre)', { meuNome: 'Bia', isMestre: true }, { tom: 'mestre', persona: 'bb' }, '· natsuackermann'],
    ])('%s vê os títulos', (_, estado, extra, autor) => comLista(async () => {
        expect((await chamar(estado, extra)).texto).toContain(`- 1: SEGREDO do Kage ${autor}`);
    }));
    it.each([
        ['jogador', { meuNome: 'Bia' }, {}],
        ['jogador com Vida em perigo', { meuNome: 'Bia' }, { tom: 'perigo' }],
        ['outro Natsu não é o criador', { meuNome: 'Natsu Dragneel' }, {}],
        ['sem nome', {}, {}],
    ])('%s não vê', (_, estado, extra) => comLista(async () => {
        for (const sorteio of [0, 0.3, 0.6, 0.99]) expect(JSON.stringify(await chamar(estado, { ...extra, sorteio }))).not.toMatch(SEGREDOS);
    }));
    it('o comentário da BB é o dela', () => comLista(async () => {
        const r = await chamar({ meuNome: 'Bia', isMestre: true }, { tom: 'mestre', persona: 'bb', sorteio: 0 });
        expect(r.texto).toContain('Novidades fresquinhas, Senpai~');
    }));
    it('lista vazia com a IA ligada vira erro marcado; sem IA, só a frase', async () => {
        const antes = globalThis.__NOVIDADES__;
        globalThis.__NOVIDADES__ = [];
        try {
            expect(await chamar({ meuNome: 'Natsu' })).toEqual({ texto: 'Esta versão do app veio sem a lista de mudanças.', erro: false });
            expect((await chamar({ meuNome: 'Natsu' }, { semIA: false })).erro).toBe(true);
        } finally { globalThis.__NOVIDADES__ = antes; }
    });
});
