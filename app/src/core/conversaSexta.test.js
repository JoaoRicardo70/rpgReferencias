import { describe, it, expect } from 'vitest';
import { juntarConversas } from './conversaSexta';

const M = (t) => ({ role: 'user', texto: t });
const textos = (l) => l.map(m => m.texto);

describe('juntarConversas', () => {
    it('local à frente da mesa: fica a local', () => {
        expect(textos(juntarConversas([M('a'), M('b'), M('c')], [M('a'), M('b')]))).toEqual(['a', 'b', 'c']);
    });
    it('mesa à frente (outro aparelho escreveu): entra o que a mesa tem a mais', () => {
        expect(textos(juntarConversas([M('a'), M('b')], [M('a'), M('b'), M('x')]))).toEqual(['a', 'b', 'x']);
    });
    it('as duas andaram: as da mesa e depois as deste aparelho, sem repetir', () => {
        expect(textos(juntarConversas([M('a'), M('b'), M('cel')], [M('a'), M('b'), M('pc')]))).toEqual(['a', 'b', 'pc', 'cel']);
    });
    it('mesa guarda só as últimas: encaixa no meio da local sem duplicar', () => {
        expect(textos(juntarConversas([M('1'), M('2'), M('3'), M('4'), M('novo')], [M('3'), M('4')]))).toEqual(['1', '2', '3', '4', 'novo']);
    });
    it('nada em comum: a da mesa e depois a local', () => {
        expect(textos(juntarConversas([M('cel')], [M('mesa')]))).toEqual(['mesa', 'cel']);
    });
    it('uma das duas vazia: devolve a outra', () => {
        expect(textos(juntarConversas([], [M('a')]))).toEqual(['a']);
        expect(textos(juntarConversas([M('a')], null))).toEqual(['a']);
    });
});

describe('juntarConversas com dados reais do banco', () => {
    it('campos em outra ordem e vazios removidos não duplicam mensagens', () => {
        const local = [{ role: 'user', texto: 'oi' }, { role: 'ai', texto: 'olá', persona: 'sexta', anexos: [] }, { role: 'user', texto: 'novo' }];
        const mesa = [{ role: 'user', texto: 'oi' }, { persona: 'sexta', role: 'ai', texto: 'olá' }];
        expect(textos(juntarConversas(local, mesa))).toEqual(['oi', 'olá', 'novo']);
    });
    it('cartão que mudou de estado neste aparelho: fica a versão local, sem repetir', () => {
        const mesa = [M('a'), { role: 'ai', texto: 'proposta', status: 'nova' }];
        const local = [M('a'), { role: 'ai', texto: 'proposta', status: 'aplicada' }];
        const junto = juntarConversas(local, mesa);
        expect(junto).toHaveLength(2);
        expect(junto[1].status).toBe('aplicada');
    });
});

it('mensagem inserida no meio de uma das cópias não faz a seguinte repetir', () => {
    expect(textos(juntarConversas([M('a'), M('b'), M('x'), M('c')], [M('a'), M('b'), M('c')]))).toEqual(['a', 'b', 'x', 'c']);
});
