import { describe, it, expect, vi } from 'vitest';
import { entenderLocal, sugerirLocal, talvezNaReferencia } from './sextaLocal';
import { responderLocal } from './sextaLocalRespostas';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { PAPO_NA_HORA } from './papoSexta';
import { FALA_CUIDADO } from './falasSexta';

const NOMES = ['Ana', 'Bruno'];
const ctx = { nomes: NOMES, ficha: { poderes: [{ nome: 'Punho de Brasa' }] } };
const local = (t, o = {}) => entenderLocal(t, { ...ctx, semIA: true, ...o });
const comIA = (t, o = {}) => entenderLocal(t, { ...ctx, ...o });

describe('entenderLocal: memória', () => {
    it.each(['o que você lembra?', 'o que está na sua memória', 'memória da mesa', 'quais os fatos guardados'])('memoria: %s', (t) => {
        expect(comIA(t)).toMatchObject({ id: 'memoria' });
    });
    it('memória sobre um assunto só sem IA', () => {
        expect(local('o que você lembra sobre o Rei Alaric?')).toMatchObject({ id: 'memoria', args: { termo: 'rei alaric' } });
        expect(comIA('o que você lembra sobre o Rei Alaric?')).toBeNull();
    });
    it.each([
        'memoriza que o rei é o vilão, é segredo', 'memoriza em segredo que o rei é o vilão', 'memoriza que o rei é o vilão (só pra mim)',
        'guarda na memória só pro mestre: o rei é o vilão', 'memoriza que o rei é o vilão, não conta pra ninguém',
        'memoriza que o rei é o vilão. Segredo do mestre.', 'memoriza que o rei é o vilão, mas isso é segredo',
        'sexta, memoriza que o rei é o vilão, não fala para os jogadores',
    ])('segredo com texto limpo: %s', (t) => {
        expect(comIA(t, { isMestre: true })).toMatchObject({ id: 'memorizar', acao: true, args: { texto: 'O rei é o vilão', soMestre: true } });
    });
    it('sinal de segredo no meio do fato também fecha', () => {
        expect(comIA('memoriza que os jogadores não podem saber do traidor', { isMestre: true }).args.soMestre).toBe(true);
    });
    it('fato comum é público; lembra/anota, pergunta e texto curto', () => {
        const p = comIA('memoriza que o rei é calvo', { isMestre: true });
        expect(p.args).toEqual({ texto: 'O rei é calvo' });
        for (const t of ['lembra que o rei é calvo', 'anota que o Bruno tomou 10']) {
            expect(comIA(t, { isMestre: true })).toBeNull();
            expect(local(t, { isMestre: true })).toMatchObject({ id: 'memorizar' });
        }
        expect(comIA('memoriza que o rei é calvo')).toBeNull(); // jogador com IA
        expect(local('memoriza que o rei é calvo?', { isMestre: true })?.id).not.toBe('memorizar');
        expect(local('memoriza que a', { isMestre: true })?.id).not.toBe('memorizar');
    });
});

describe('entenderLocal: referência, falas, briefing, sorte, cuidado, conversa', () => {
    it.each([
        ['índice da minha ficha de referência', {}], ['minha ficha de referência', {}], ['índice da ficha de referência do Bruno', { alvo: 'Bruno' }],
        ['lê Técnicas de Fogo na minha ficha de referência', { secao: 'tecnicas de fogo' }],
        ['o que o meu docs diz sobre o dragão', { secao: 'o dragao' }],
    ])('referencia: %s', (t, args) => expect(comIA(t)).toEqual({ id: 'referencia', args }));
    it('continua só depois de uma seção da referência', () => {
        const anterior = { id: 'referencia', args: { secao: 'fogo', pagina: 2, parte: 1, alvo: 'Bruno' } };
        for (const t of ['continua', 'mais', 'e o resto', 'próxima parte']) expect(comIA(t, { anterior })).toEqual({ id: 'referencia', args: { ...anterior.args, parte: 2 } });
        expect(comIA('continua', { anterior: { id: 'referencia', args: {} } })).toBeNull();
        expect(comIA('continua')).toBeNull();
    });
    it.each([
        ['últimas falas', {}], ['falas da mesa nas últimas 3 horas', { horas: 3 }], ['o que falaram na última hora', { horas: 1 }],
        ['o que falaram sobre o rei hoje', { horas: 24, termo: 'rei' }], ['transcrições sobre o dragão', { termo: 'dragao' }],
    ])('falas: %s', (t, args) => expect(comIA(t)).toEqual({ id: 'falas', args }));
    it('falas de uma pessoa só sem IA', () => {
        expect(local('o que o Bruno falou sobre o rei?')).toMatchObject({ id: 'falas', args: { quem: 'Bruno', termo: 'rei' } });
        expect(comIA('o que o Bruno falou')).toBeNull();
    });
    it.each(['me atualiza', 'briefing', 'o que eu perdi?', 'status da mesa', 'como estamos?'])('briefing: %s', (t) => expect(comIA(t)).toEqual({ id: 'briefing', args: {} }));
    it('rolar: valores e limites', () => {
        expect(comIA('rola 2d6+3')).toMatchObject({ id: 'rolar', acao: true, args: { qtd: 2, faces: 6, mod: 3 } });
        expect(comIA('d20').args).toEqual({ qtd: 1, faces: 20 });
        expect(comIA('100d9999').args).toEqual({ qtd: 100, faces: 9999 });
        expect(comIA('joga 1d8 - 2').args.mod).toBe(-2);
        for (const t of ['0d6', '101d6', '2d1', '2d0']) expect(comIA(t)?.id).not.toBe('rolar');
    });
    it('sortear: moeda, mesa, opções com acento; "escolhe" só sem IA', () => {
        expect(comIA('cara ou coroa').args.opcoes).toEqual(['Cara', 'Coroa']);
        expect(comIA('sorteia alguém da mesa').args).toEqual({ daMesa: true });
        expect(comIA('sorteia entre João, Bia e Zé!').args.opcoes).toEqual(['João', 'Bia', 'Zé']);
        expect(comIA('escolhe entre fogo e gelo')).toBeNull();
        expect(local('escolhe entre fogo e gelo').args.opcoes).toEqual(['fogo', 'gelo']);
        expect(comIA(`sorteia entre ${Array.from({ length: 31 }, (_, i) => `n${i}`).join(', ')}`)?.id).not.toBe('sortear');
    });
    it.each(['quero me matar', 'não quero mais viver', 'estou pensando em me machucar', 'Sexta, quero morrer', 'penso em suicídio'])('cuidado (só sem IA): %s', (t) => {
        expect(local(t)).toMatchObject({ id: 'cuidado' });
        expect(comIA(t)?.id).not.toBe('cuidado');
    });
    it.each(['quero morrer de rir', 'o dragão vai me matar', 'quero matar o boss'])('não é cuidado: %s', (t) => expect(local(t)?.id).not.toBe('cuidado'));
    it.each([
        ['tchau', 'tchau'], ['valeu', 'obrigado'], ['tudo bem?', 'tudoBem'], ['bom dia, Sexta', 'oi'], ['quem te criou?', 'quemCriou'], ['quem é você?', 'quemE'],
        ['te amo', 'carinho'], ['você é incrível', 'elogio'], ['cala a boca', 'ofensa'], ['kkkk', 'risada'], ['me deseja sorte', 'boaSorte'], ['tô com medo', 'medo'],
        ['errei', 'errei'], ['acertei em cheio', 'acertei'], ['vencemos', 'venci'], ['morri', 'perdi'], ['me motiva', 'motiva'], ['conta uma piada', 'piada'],
        ['foi mal', 'desculpa'], ['feliz ano novo', 'anoNovo'], ['feliz natal', 'natal'],
    ])('conversa: %s -> %s; com a IA ligada só o papo curto sai na hora', (t, tipo) => {
        expect(local(t)).toMatchObject({ id: 'conversa', args: { tipo } });
        if (PAPO_NA_HORA.has(tipo)) expect(comIA(t)).toMatchObject({ id: 'conversa', naHora: true, args: { tipo } });
        else expect(comIA(t)).toBeNull();
    });
});

describe('sugerirLocal e talvezNaReferencia', () => {
    it('sugestões entendíveis, sem repetir a pergunta, até o limite', () => {
        const s = sugerirLocal('esse punho de brsa do Bruno aí com a vida e a fadiga', ctx);
        expect(s).toContain('O que faz Punho de Brasa?');
        expect(s.length).toBeLessThanOrEqual(3);
        s.forEach(f => expect(local(f), f).not.toBeNull());
        expect(sugerirLocal('Me atualiza', ctx)).not.toContain('Me atualiza');
        for (const t of ['', null, 'zzzz qqqq', 'de a o']) expect(sugerirLocal(t, ctx)).toEqual([]);
        expect(() => sugerirLocal('vida', { ficha: { poderes: 'x', inventario: [null, {}] }, nomes: 'x' })).not.toThrow();
    });
    it('palpite na referência só para nomes plausíveis', () => {
        expect(talvezNaReferencia('o que faz o Punho de Brasa?')).toEqual({ id: 'referencia', soSemIA: true, talvez: true, args: { secao: 'punho de brasa' } });
        for (const t of ['', null, 'o que é um', 'me conta algo', 'o que faz a coisa que eu vi ontem de noite na taverna', 'o que é x\ny']) expect(talvezNaReferencia(t)).toBeNull();
    });
});

const ficha = { bio: { raca: 'Humano', classe: 'Guerreiro' }, vida: { base: 10000000, atual: 4000000 }, mana: { base: 100000, atual: 100000 }, aura: { base: 100000 }, chakra: { base: 100000 }, corpo: { base: 100000 } };
const MEMORIA = {
    a: { texto: 'A ponte caiu', em: 1 }, b: { texto: 'O rei é o vilão', soMestre: true, em: 3 }, c: { texto: 'Zé mora no porto', em: 2 },
    d: null, e: 'lixo', f: { texto: 5 }, g: { texto: '  ' },
};
const est = (extra = {}) => ({ meuNome: 'Ana', isMestre: false, minhaFicha: ficha, personagens: { Bruno: ficha }, memoria: MEMORIA, ...extra });
const REFS = { Ana: { texto: '# Fogo\nchama da Ana\n\n# Gelo\nfrio' }, Bruno: { texto: '# Segredo\no cofre do bruno' } };
const rodar = async (plano, e = est(), o = {}, extras = {}) => {
    const carregar = vi.fn(async (n) => (extras.refs || REFS)[n] || null);
    const executar = (n, a) => executarFerramenta(n, a, e, { carregarFichaReferencia: carregar, carregarTranscricoes: async () => extras.falas || [] });
    const r = await responderLocal(plano, { estado: e, executar, sorteio: 0.2, ...o });
    return Object.assign(r || {}, { nulo: r === null, carregar });
};

describe('responderLocal com o executor real', () => {
    it('jogador nunca vê segredo (lista, assunto, fala); Mestre vê e a voz não lê', async () => {
        const j = await rodar({ id: 'memoria', args: {} });
        expect(j.texto).toContain('ponte');
        expect(`${j.texto} ${j.fala}`).not.toContain('vilão');
        expect((await rodar({ id: 'memoria', args: { termo: 'rei' } })).nulo).toBe(true);
        expect((await rodar({ id: 'memoria', args: { termo: 'rei' } }, est(), { semIA: true })).texto).not.toContain('vilão');
        const m = await rodar({ id: 'memoria', args: { termo: 'rei' } }, est({ isMestre: true }));
        expect(m.texto).toContain('vilão 🔒');
        expect(m.fala).not.toContain('vilão');
        expect((await rodar({ id: 'memoria', args: { termo: 'zé' } })).texto).toContain('porto');
    });
    it('memória desligada, vazia ou malformada não quebra', async () => {
        expect((await rodar({ id: 'memoria', args: {} }, est({ memoria: null }))).erro).toBe(true);
        expect((await rodar({ id: 'memoria', args: { termo: 'rei' } }, est({ memoria: null }))).nulo).toBe(true);
        for (const memoria of [{}, 'x', 7, { d: null }]) expect((await rodar({ id: 'memoria', args: {} }, est({ memoria }))).texto).toContain('vazia');
    });
    it('jogador não lê a referência de outro (nem baixa)', async () => {
        for (const args of [{ alvo: 'Bruno' }, { alvo: 'Bruno', secao: 'segredo' }]) {
            const r = await rodar({ id: 'referencia', args }, est(), { semIA: true });
            expect(r.texto).not.toContain('o cofre do bruno');
            expect(r.erro).toBe(true);
            expect(r.carregar).not.toHaveBeenCalled();
        }
        expect((await rodar({ id: 'referencia', args: { alvo: 'Bruno', secao: 'segredo' } }, est({ isMestre: true }))).texto).toContain('o cofre do bruno');
    });
    it('índice com botões; palpite sem título devolve null', async () => {
        const r = await rodar({ id: 'referencia', args: {} });
        expect(r.texto).toMatch(/Fogo[\s\S]*Gelo/);
        expect(r.opcoes).toContain('Lê Fogo na minha ficha de referência');
        expect((await rodar(talvezNaReferencia('o que faz o Trovão Negro?'), est(), { semIA: true })).nulo).toBe(true);
        expect((await rodar(talvezNaReferencia('o que é Gelo?'), est(), { semIA: true })).texto).toContain('frio');
    });
    it('"continua" percorre tudo até o fim, sem perder nem repetir linha', async () => {
        const linhas = Array.from({ length: 500 }, (_, i) => `linha${String(i).padStart(4, '0')} ${'palavra '.repeat(6)}`);
        const refs = { Ana: { texto: `# Fogo\n${linhas.join('\n')}` } };
        let plano = { id: 'referencia', args: { secao: 'fogo' } };
        let tudo = '';
        let r;
        for (let i = 0; i < 40; i++) {
            r = await rodar(plano, est(), {}, { refs });
            tudo += r.texto;
            if (!r.opcoes) break;
            plano = entenderLocal('continua', { anterior: { id: 'referencia', args: r.args } });
        }
        expect(r.opcoes).toBeUndefined();
        expect(tudo.match(/linha\d{4}/g)).toEqual(linhas.map(l => l.slice(0, 9)));
        const alem = await rodar(entenderLocal('continua', { anterior: { id: 'referencia', args: r.args } }), est(), {}, { refs });
        expect(alem.texto).toBe('Essa parte da ficha acabou.');
    });
    it('briefing: pedidos pendentes e grupo só para o Mestre', async () => {
        const extra = { sextaFeiraPendentes: [{ nome: 'PEDIDO-X', autor: 'Bruno' }, { nome: 'Y' }], feedCombate: 'lixo' };
        const j = await rodar({ id: 'briefing', args: {} }, est(extra));
        expect(j.texto).not.toMatch(/pedido|aprovação|menor Vida|Bruno/);
        const m = await rodar({ id: 'briefing', args: {} }, est({ ...extra, isMestre: true }));
        expect(m.texto).toContain('2 pedido(s)');
        expect(m.texto).toContain('2 na mesa');
        const vazio = await rodar({ id: 'briefing', args: {} }, { meuNome: 'Ana' });
        expect(typeof vazio.texto).toBe('string');
    });
    it('falas: filtra por pessoa e assunto; dados ruins não quebram', async () => {
        const agora = Date.now();
        const falas = [{ autor: 'Bruno', texto: 'o rei morreu', timestamp: agora - 1000 }, { autor: 'Ana', texto: 'Bruno mentiu sobre o rei', timestamp: agora - 500 }, null, { autor: 'Z' }];
        const r = await rodar({ id: 'falas', args: { quem: 'Bruno', termo: 'rei' } }, est(), {}, { falas });
        expect(r.texto).toContain('o rei morreu');
        expect(r.texto).not.toContain('mentiu');
        expect((await rodar({ id: 'falas', args: {} })).texto).toContain('Nenhuma fala');
    });
    it('memorizar: jogador é recusado', async () => {
        const r = await rodar(local('memoriza que o rei é calvo'), est(), { semIA: true });
        expect(r).toMatchObject({ erro: true, acao: true });
        expect(r.texto).toContain('Só o Mestre');
    });
    it('rolar usa o acaso, nos extremos e fora deles', async () => {
        const um = await rodar({ id: 'rolar', args: { qtd: 2, faces: 6, mod: -3 } }, est(), { acaso: () => 0 });
        expect(um.texto).toContain('2d6−3: **-1** (1 + 1 − 3)');
        for (const v of [1, 5]) expect((await rodar({ id: 'rolar', args: { qtd: 1, faces: 20 } }, est(), { acaso: () => v })).texto).toContain('**20**');
        const muitos = await rodar({ id: 'rolar', args: { qtd: 100, faces: 6 } }, est(), { acaso: () => 0.999 });
        expect(muitos.texto).toContain('**600** (100 dados)');
        expect(muitos.acao).toBe(true);
    });
    it('sortear: da mesa sem NPC e sem o Mestre; lista vazia é erro', async () => {
        const e = est({ isMestre: true, meuNome: 'Mestre', personagens: { Bruno: ficha, Goblin: { isNPC: true }, Bia: ficha } });
        for (const v of [0, 0.999999]) expect((await rodar({ id: 'sortear', args: { daMesa: true } }, e, { acaso: () => v })).texto).toMatch(/Deu \*\*(Bruno|Bia)\*\*/);
        expect((await rodar({ id: 'sortear', acao: true, args: { opcoes: 'x' } })).erro).toBe(true);
    });
    it('cuidado não muda com o tom nem ganha reação', async () => {
        const r = await rodar(local('quero me matar'), est(), { tom: 'criador', sorteio: 0.9, momento: { suaVez: true } });
        expect(r.texto).toBe(FALA_CUIDADO);
    });
});
