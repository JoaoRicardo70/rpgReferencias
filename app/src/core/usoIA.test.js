import { describe, it, expect } from 'vitest';
import { quandoVolta, pedeDeNovo, pedidoSobreIA, textoDoUso } from './usoIA.js';
import { respostaSemIA } from './sextaLocalRespostas.js';

describe('o que a pessoa diz', () => {
    it.each(['tente novamente', 'tente novamente kkk', 'tenta de novo', 'Sexta, tenta de novo por favor', 'de novo', 'refaz a pergunta', 'outra vez', 'tenta mais uma vez ai'])('"%s" é o ↻', (t) => expect(pedeDeNovo(t)).toBe(true));
    it.each(['tenta acertar o Kage de novo', 'rola 2d6 de novo', 'novo', 'me cura de novo', 'tente ligar a Fênix', 'quem morreu de novo?', ''])('"%s" não é', (t) => expect(pedeDeNovo(t)).toBe(false));
    it.each([
        ['para de usar a IA', { soLocal: true }], ['não gasta mais a API', { soLocal: true }], ['liga o só local', { soLocal: true }], ['só local', { soLocal: true }], ['desliga a ia', { soLocal: true }],
        ['volta a usar a IA', { soLocal: false }], ['pode usar a ia', { soLocal: false }], ['desliga o só local', { soLocal: false }], ['liga a IA', { soLocal: false }],
        ['quanto de IA eu gastei hoje?', { uso: true }], ['quantos pedidos da api eu usei', { uso: true }], ['quando a cota volta?', { uso: true }], ['minha cota', { uso: true }], ['quanto gastei de IA?', { uso: true }], ['cota', null], ['qual é a ia', null], ['mostra a api', null],
        ['a IA do inimigo é burra', null], ['quanto de mana eu gastei', null], ['quanto eu gastei', null], ['ia atacar o Kage', null], ['eu ia morrer', null], ['local', null], ['usa a Kusanagi', null],
    ])('%s', (t, r) => expect(pedidoSobreIA(t)).toEqual(r));
});
describe('quando volta', () => {
    const agora = new Date(2027, 0, 1, 23, 21).getTime();
    it.each([[30000, 'em 1 min'], [10 * 60000, 'em 10 min'], [-5, 'agora']])('%i ms', (d, r) => expect(quandoVolta(agora + d, agora)).toBe(r));
    it('hora do mesmo dia e do dia seguinte', () => {
        expect(quandoVolta(new Date(2027, 0, 2, 5).getTime(), agora)).toBe('amanhã às 05:00');
        expect(quandoVolta(new Date(2027, 0, 1, 5).getTime(), new Date(2027, 0, 1, 1).getTime())).toBe('às 05:00');
    });
});
it('textos: uso e falta de cota', () => {
    expect(textoDoUso({ total: 3, itens: [{ rotulo: '💬 Conversa', n: 2 }, { rotulo: '🎤 Microfone', n: 1 }] }, 0)).toMatch(/\*\*3\*\* pedidos[\s\S]*Conversa: 2\n- 🎤 Microfone: 1[\s\S]*ainda há cota/);
    expect(textoDoUso({ total: 0, itens: [] }, 0, { soLocal: true })).toMatch(/nenhum pedido[\s\S]*não gasta nada/);
    expect(respostaSemIA({ motivo: 'cota', volta: 'em 2 min', tom: 'criador' })).toMatch(/acabou, chefe\. Volta \*\*em 2 min\*\*, e até lá eu nem tento/);
    expect(respostaSemIA({ motivo: 'cota' })).toMatch(/Toque em ↻ que eu tento por outro/);
    expect(respostaSemIA({ motivo: 'cota', jaMexeu: true })).toMatch(/confira antes de tocar/);
    expect(respostaSemIA({ motivo: 'semResposta', jaMexeu: true })).toMatch(/confira antes de tocar/);
    expect(respostaSemIA({ motivo: 'cota', volta: 'em 2 min', criacao: true })).toMatch(/cota dela acabou \(volta em 2 min\)/);
});
