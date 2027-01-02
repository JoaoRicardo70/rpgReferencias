import { describe, it, expect } from 'vitest';
import { entenderLocal } from './sextaLocal';
import { responderLocal } from './sextaLocalRespostas';
import { FALAS_CONVERSA } from './falasPapo';
import { planoDeConversa, jogarPpt } from './papoSexta';
import { lerConta } from './contaSexta';

const depois = (id, args = {}) => ({ anterior: { id, args }, daVez: { dela: true } });
const tipo = (t, ctx = {}) => { const p = entenderLocal(t, ctx); return p && (p.id === 'conversa' ? p.args.tipo : p.id); };
const responder = (plano, extra = {}) => responderLocal(plano, { executar: async () => ({ erro: 'x' }), estado: { meuNome: 'Ana' }, tom: 'criador', semIA: true, ...extra });

describe('"o que achou?" e companhia', () => {
    it('comenta o assunto da resposta anterior, sem IA', () => {
        expect(tipo('o que achou?', depois('novidades'))).toBe('opiniaoNovidades');
        expect(tipo('oq achou', depois('vital', { vital: 'vida' }))).toBe('opiniaoFicha');
        expect(tipo('gostou?', depois('resumo', { alvo: 'Bruno' }))).toBe('opiniaoOutro');
        expect(tipo('e aí, o que você acha?', { daVez: { dela: true, rolou: true } })).toBe('opiniaoDado');
        expect(entenderLocal('o que achou?', depois('item', { item: 'Fênix' }))).toEqual({ id: 'avaliar', args: { item: 'Fênix' } });
    });
    it('se quem falou por último foi a IA, é ela quem opina; se ela não atende, a Sexta responde', () => {
        expect(entenderLocal('o que achou?', { daVez: {} })).toBeNull();
        expect(tipo('o que achou?', { semIA: true })).toBe('opiniao');
    });
    it('a resposta ao que a IA perguntou vai para a IA', () => {
        for (const t of ['beleza', 'sim', 'oi', 'bora', 'tá aí?']) expect(entenderLocal(t, { daVez: { iaPerguntou: true } })).toBeNull();
    });
    it('"sim" para uma lista de botões pede para escolher', () => {
        expect(tipo('sim', { daVez: { dela: true, comOpcoes: true } })).toBe('escolha');
        expect(tipo('legal', { daVez: { dela: true, comOpcoes: true } })).toBe('concordo');
    });
});

describe('papo comum do jeito que se digita', () => {
    it.each([
        ['ta ai?', 'presente'], ['tá aí, sexta?', 'presente'], ['oiii', 'oi'], ['eae', 'oi'], ['bom diaa', 'oi'], ['vlw', 'obrigado'], ['valeuuu', 'obrigado'], ['obrigado viu', 'obrigado'],
        ['boa tarde, tudo bem?', 'tudoBem'], ['e você?', 'tudoBem'], ['to bem e vc?', 'estouBem'], ['o que vc ta fazendo?', 'fazendo'], ['que horas são?', 'horas'], ['quem sou eu?', 'quemSou'],
        ['to com fome', 'fome'], ['tô com sono', 'sono'], ['to entediado', 'entediado'], ['me surpreenda', 'curiosidade'], ['repete', 'repete'], ['caramba', 'surpresa'], ['casa comigo', 'namoro'],
        ['o que achou das mudanças?', 'opiniaoNovidades'], ['pedra, papel ou tesoura', 'ppt'], ['quanto de vida eu tenho?', 'vital'], ['boa noite, quanto de vida eu tenho?', 'vital'],
    ])('"%s" → %s na hora, com a IA ligada', (t, esperado) => {
        expect(tipo(t, { ficha: null })).toBe(esperado);
    });
    it.each(['como você criaria um vilão?', 'o que você acha da história do reino?', 'por que o dragão atacou?', 'que tal criar uma técnica?', 'tô triste', 'quem é o mais forte da mesa?', 'quem é o melhor personagem', 'tô cansado', 'vamos começar', 'nossa história começa no reino', 'e o que você acha disso'])('"%s" continua com a IA', (t) => {
        expect(entenderLocal(t, { daVez: {} })).toBeNull();
    });
    it('todo tipo que ela entende tem fala, nos quatro tons', async () => {
        for (const [nome, tons] of Object.entries(FALAS_CONVERSA)) {
            if (tons.todos) continue;
            for (const tom of ['criador', 'mestre', 'jogador', 'bb']) expect((tons[tom] || []).length, `${nome}/${tom}`).toBeGreaterThan(0);
        }
        for (const t of ['triste', 'chega', 'serio', 'talvez', 'papo', 'gosto', 'quemSou']) expect((await responder({ id: 'conversa', args: { tipo: t } })).texto).not.toMatch(/\{|undefined/);
    });
    it('tristeza não tem piada em tom nenhum', async () => {
        for (const tom of ['criador', 'mestre', 'jogador', 'perigo']) expect((await responder({ id: 'conversa', args: { tipo: 'triste' } }, { tom })).texto).toMatch(/188/);
    });
});

describe('respostas com conteúdo', () => {
    it('repete a última fala; curiosidade traz um estado que ainda não contou', async () => {
        expect((await responder({ id: 'conversa', args: { tipo: 'repete' } }, { recentes: ['primeira', 'última'] })).texto).toBe('última');
        const a = await responder({ id: 'conversa', args: { tipo: 'curiosidade' } }, { acaso: () => 0 });
        const b = await responder({ id: 'conversa', args: { tipo: 'curiosidade' } }, { acaso: () => 0, recentes: [a.texto] });
        expect(a.texto.split('\n\n')[1]).not.toBe(b.texto.split('\n\n')[1]);
    });
    it('horas usam o momento de agora', async () => {
        const r = await responder({ id: 'conversa', args: { tipo: 'horas' } }, { momento: { agora: new Date(2027, 0, 2, 21, 5) } });
        expect(r.texto).toContain('21:05');
        expect(r.texto).toContain('2 de janeiro');
    });
    it('pedra, papel e tesoura: quem ganha', () => {
        expect(jogarPpt('papel', () => 0)).toEqual({ dela: 'pedra', resultado: 'pessoa' });
        expect(jogarPpt('tesoura', () => 0)).toEqual({ dela: 'pedra', resultado: 'ela' });
        expect(jogarPpt('pedra', () => 0)).toEqual({ dela: 'pedra', resultado: 'empate' });
        expect(planoDeConversa('pedra')).toBeNull();
    });
});

describe('contas', () => {
    it.each([['quanto é 15% de 8000?', 1200], ['2+2', 4], ['250 x 3', 750], ['1.500 + 300', 1800], ['(20+5)*4', 100], ['2 + 3 * 4', 14], ['10 dividido por 4', 2.5], ['quanto é 3,5 vezes 2', 7], ['-5 + 2', -3], ['2^3^2', 512], ['quanto é 25/12', 2.083333]])('%s = %d', (t, v) => {
        expect(lerConta(t).valor).toBe(v);
    });
    it.each(['25/12', '500', '100 + 10%', 'menos 500 de vida', '2d6+3', '3-4', '2026-2027', '1.000-2.000', '10/13', '2^10000', '(-8)^0,5', '10 +', '(2+3', 'alert(1)', ''])('"%s" não é conta', (t) => expect(lerConta(t)).toBeNull());
    it('intervalo com "quanto é" ou espaço é conta; resposta à IA não é', () => {
        expect(lerConta('quanto é 10-15').valor).toBe(-5);
        expect(lerConta('10 - 15').valor).toBe(-5);
        expect(entenderLocal('2+2', { daVez: { iaPerguntou: true } })).toBeNull();
        expect(entenderLocal('2+2', { daVez: { iaPerguntou: true }, semIA: true })?.id).toBe('conta');
    });
    it.each(['quero dormir e não acordar mais', 'queria sumir pra sempre', 'não vejo mais sentido em viver'])('"%s" é cuidado, nunca piada', (t) => {
        expect(entenderLocal(t, { semIA: true }).id).toBe('cuidado');
    });
    it('divisão por zero', async () => {
        expect(lerConta('5/0').valor).toBeNull();
        expect((await responder({ id: 'conta', args: lerConta('5/0') })).texto).toMatch(/zero/);
    });
});
