import { describe, it, expect } from 'vitest';
import { quandoVolta, pedeDeNovo, pedidoSobreIA, textoDoUso } from './usoIA.js';
import { respostaSemIA } from './sextaLocalRespostas.js';

describe('pedeDeNovo: positivas (gíria, sem acento, vocativo, risada)', () => {
    it.each([
        'Tente Novamente!!!', 'tenta de novo kkkkkk', 'tenta de novo, kkk', 'tentar novamente', 'tente outra vez', 'tenta de novo ai',
        'pode tentar de novo', 'pode tentar de novo?', 'responde de novo ai', 'responda novamente pfv', 'refaz de novo', 'refaça outra vez',
        'repete de novo', 'repita novamente', 'faz de novo pf', 'manda de novo vai', 'vai de novo', 'de novo chefe', 'novamente rsrs',
        'tenta de novo hahaha', 'Sexta-Feira, tenta de novo', 'sextafeira de novo', 'bb-chan tenta de novo', 'ei sexta, mais uma vez',
        'ok sexta, tenta de novo entao', 'oi bb, tenta de novo agora', 'TENTA DE NOVO POR FAVOR', 'refaca a resposta', 'tenta isso de novo',
    ])('"%s"', (t) => expect(pedeDeNovo(t)).toBe(true));

    // Formas muito comuns de escrever no celular: hoje viram pergunta nova e gastam um pedido sem o contexto do ↻.
    it.each(['tenta denovo', 'tenta dnv', 'tenta de novo 😂', 'ok, tenta de novo'])('gíria: "%s"', (t) => expect(pedeDeNovo(t)).toBe(true));
});

describe('pedeDeNovo: negativas de jogo e conversa', () => {
    it.each([
        'ataco de novo', 'ataca o Kage de novo', 'usa a Kusanagi outra vez', 'rola o dado novamente', 'tenta abrir a porta de novo',
        'tento desviar de novo', 'passa o turno de novo', 'me mostra a ficha de novo', 'repete o que o Kage falou', 'faz uma técnica de novo',
        'manda um recado de novo para o Bruno', 'vai atacar de novo?', 'quero tentar de novo o combo', 'não tenta de novo', 'de novo isso?',
        'ele tentou de novo', 'de novo não', 'outra vez o mesmo monstro', 'tenta', 'refaz', 'responde', 'kkk', 'sexta',
    ])('"%s"', (t) => expect(pedeDeNovo(t)).toBe(false));
    it.each([undefined, null, 0, {}])('entrada estranha %s', (t) => expect(pedeDeNovo(t)).toBe(false));
});

describe('pedidoSobreIA', () => {
    it.each([
        'pare de gastar a cota', 'parar de chamar a api', 'para de cobrar a API por favor', 'nao gasta a cota', 'não chama mais o gemini',
        'nao usa a inteligencia artificial', 'desativa o gemini', 'desliga a IA aí', 'modo so local', 'entra no modo só local', 'fica no so local',
        'responde sem a IA', 'fica so sem ia', 'Bb-chan, para de usar a IA', 'SEXTA PARA DE USAR A IA KKK',
    ])('liga o só local: "%s"', (t) => expect(pedidoSobreIA(t)).toEqual({ soLocal: true }));
    it.each([
        'volta a usar o gemini', 'volte a usar a IA', 'pode voltar a usar a api', 'usa a ia de novo', 'ativa a ia', 'liga o gemini',
        'sai do so local', 'saia do modo só local', 'tira o so local', 'desativa o modo só local kkk', 'volta a usar a ia kkk',
    ])('desliga o só local: "%s"', (t) => expect(pedidoSobreIA(t)).toEqual({ soLocal: false }));
    it.each([
        'quanto de ia gastei hoje', 'quanto de IA falta?', 'quanto da cota eu ja usei', 'mostra a cota', 'me mostra o uso da ia',
        'qual o uso da ia hoje', 'quando volta a cota', 'que horas a cota volta', 'em quanto tempo a ia volta', 'a cota voltou?', 'minha cota do gemini',
    ])('uso: "%s"', (t) => expect(pedidoSobreIA(t)).toEqual({ uso: true }));
    it('ordem natural "quanto gastei de IA?" também pede o uso (hoje vai para a IA e gasta)', () => {
        expect(pedidoSobreIA('quanto gastei de IA?')).toEqual({ uso: true });
    });
    it.each([
        'liga a Forma', 'desliga o Modo Logia', 'para de atacar', 'para de usar a Kusanagi', 'não gasta mana', 'não usa a cura',
        'desativa a barreira', 'ativa o golem', 'liga a IA do golem', 'desliga a ia do inimigo', 'não usa a IA do robô no combate',
        'quanto de vida eu gastei', 'quanto de energia falta', 'quando volta a minha vez', 'quando o Kage volta', 'a cota de malha protege quanto',
        'qual a cota de dano', 'o que é uma IA?', 'o vilão é uma inteligência artificial', 'ia usar a espada', 'local do mapa', 'volta a usar a espada',
        'modo local', '', '   ', 'kkk',
    ])('nada: "%s"', (t) => expect(pedidoSobreIA(t)).toBeNull());
    it.each([undefined, null])('entrada %s', (t) => expect(pedidoSobreIA(t)).toBeNull());
});

describe('quandoVolta: limites', () => {
    const agora = new Date(2027, 0, 1, 12, 0).getTime();
    it.each([[0, 'agora'], [1, 'em 1 min'], [60001, 'em 2 min'], [55 * 60000 - 1, 'em 55 min'], [55 * 60000, 'às 12:55']])('+%i ms', (d, r) => expect(quandoVolta(agora + d, agora)).toBe(r));
    it.each([undefined, null, NaN, 'x'])('%s é agora', (v) => expect(quandoVolta(v, agora)).toBe('agora'));
    it('perto da meia-noite usa minutos, mesmo caindo no dia seguinte', () => {
        expect(quandoVolta(new Date(2027, 0, 2, 0, 5).getTime(), new Date(2027, 0, 1, 23, 55).getTime())).toBe('em 10 min');
    });
});

describe('textos', () => {
    const agora = new Date(2027, 0, 1, 12, 0).getTime();
    it('singular, e a pausa vence o aviso de Só local', () => {
        const t = textoDoUso({ total: 1, itens: [{ rotulo: '💬 Conversa', n: 1 }] }, agora + 120000, { soLocal: true, agora });
        expect(t).toContain('saíram **1** pedido para a IA');
        expect(t).toContain('- 💬 Conversa: 1');
        expect(t).toContain('A cota desta chave acabou. Volta em 2 min.');
        expect(t).not.toContain('Só local');
    });
    it('sem pedidos não fala de "uma pergunta pode gastar mais"', () => {
        expect(textoDoUso({ total: 0, itens: [] }, 0)).not.toContain('Uma pergunta pode gastar');
    });
    it('respostaSemIA de cota: sugestões e persona', () => {
        const t = respostaSemIA({ motivo: 'cota', volta: 'às 05:00', persona: 'bb', sugestoes: true });
        expect(t).toContain('acabou, Senpai. Volta **às 05:00**');
        expect(t).toContain('Ou era alguma destas?');
        expect(t).not.toContain('"quanto de vida eu tenho?"');
    });
});
