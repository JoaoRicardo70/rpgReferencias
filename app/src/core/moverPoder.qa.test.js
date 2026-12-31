import { describe, it, expect } from 'vitest';
import { motivoNaoMover, pastaAoMudarDeCategoria, moverPoderNaFicha, textoMovido, MENSAGEM_MOVER_RACA, MENSAGEM_SAIR_RACA, MENSAGEM_MOVER_SINGULARIDADE } from './moverPoder';

const item = (id, categoria, extra = {}) => ({ id, nome: `n${id}`, categoria, efeitos: [], ...extra });
const ficha = (poderes, hierarquia = {}) => ({ poderes, hierarquia });
const jog = { isMestre: false };
const mestre = { isMestre: true };

describe('motivoNaoMover', () => {
    it('sem item e categoria desconhecida', () => {
        expect(motivoNaoMover(ficha([]), null, 'poder')).toBe('Item não encontrado.');
        expect(motivoNaoMover(ficha([]), item(1, 'poder'), 'xyz', mestre)).toBe('Categoria desconhecida.');
    });
    it('mesma categoria sempre pode, até Raça/Singularidade', () => {
        for (const c of ['habilidadeRaca', 'singularidade', 'ocular']) expect(motivoNaoMover(ficha([]), item(1, c), c, jog)).toBe('');
    });
    it('Mestre pode tudo', () => {
        for (const [de, para] of [['habilidadeRaca', 'poder'], ['poder', 'habilidadeRaca'], ['singularidade', 'poder'], ['poder', 'singularidade'], ['poder', 'ocular'], ['poder', 'infinity']]) {
            expect(motivoNaoMover(ficha([]), item(1, de), para, mestre)).toBe('');
        }
    });
    it('jogador: Raça e Singularidade fechadas nos dois sentidos, mesmo liberada', () => {
        const f = ficha([], { singularidade: '1' });
        expect(motivoNaoMover(f, item(1, 'poder'), 'habilidadeRaca', jog)).toBe(MENSAGEM_MOVER_RACA);
        expect(motivoNaoMover(f, item(1, 'habilidadeRaca'), 'poder', jog)).toBe(MENSAGEM_SAIR_RACA);
        expect(motivoNaoMover(f, item(1, 'poder'), 'singularidade', jog)).toBe(MENSAGEM_MOVER_SINGULARIDADE);
        expect(motivoNaoMover(f, item(1, 'singularidade'), 'poder', jog)).toBe(MENSAGEM_MOVER_SINGULARIDADE);
    });
    it('jogador só entra em categoria liberada; aceita apelido; sem opções = jogador', () => {
        expect(motivoNaoMover(ficha([]), item(1, 'poder'), 'ocular', jog)).toMatch(/não liberou Poderes Oculares/);
        expect(motivoNaoMover(ficha([]), item(1, 'poder'), 'infinity')).toMatch(/não liberou Infinity/);
        expect(motivoNaoMover(ficha([], { ocular: true }), item(1, 'poder'), 'Poderes Oculares', jog)).toBe('');
        expect(motivoNaoMover(ficha([]), item(1, 'ocular'), 'forma', jog)).toBe('');
    });
});

describe('pastaAoMudarDeCategoria', () => {
    const p = item(1, 'habilidade', { pasta: 'A/B' });
    const com = (pasta, cat = 'poder', id = 2) => ficha([p, item(id, cat, { pasta })]);
    it('mantém se o destino tem a mesma pasta ou subpasta (normalizando)', () => {
        expect(pastaAoMudarDeCategoria(com('A/B'), p, 'poder')).toBe('A/B');
        expect(pastaAoMudarDeCategoria(com(' A / B / C '), p, 'poder')).toBe('A/B');
        expect(pastaAoMudarDeCategoria(com('A/B', 'Poderes'), p, 'poder')).toBe('A/B');
    });
    it('senão devolve vazio', () => {
        expect(pastaAoMudarDeCategoria(com('A'), p, 'poder')).toBe('');
        expect(pastaAoMudarDeCategoria(com('A/BB'), p, 'poder')).toBe('');
        expect(pastaAoMudarDeCategoria(com('A/B', 'forma'), p, 'poder')).toBe('');
        expect(pastaAoMudarDeCategoria(ficha([p]), p, 'habilidade')).toBe('');
        expect(pastaAoMudarDeCategoria(null, p, 'poder')).toBe('');
        expect(pastaAoMudarDeCategoria(com('A/B'), item(3, 'habilidade'), 'poder')).toBe('');
    });
});

describe('moverPoderNaFicha', () => {
    const mover = (poder, destino, opts = mestre, outros = []) => {
        const f = ficha([poder, ...outros]);
        return { res: moverPoderNaFicha(f, poder.id, destino, opts), p: poder, f };
    };
    it('item inexistente, ficha vazia, categoria desconhecida e bloqueio não alteram', () => {
        expect(moverPoderNaFicha(ficha([]), 9, {}).ok).toBe(false);
        expect(moverPoderNaFicha(null, 9, {}).ok).toBe(false);
        const a = mover(item(1, 'poder'), { categoria: 'zzz' });
        expect(a.res).toMatchObject({ ok: false, mudou: false, motivo: 'Categoria desconhecida.' });
        const b = mover(item(1, 'poder', { pasta: 'X' }), { categoria: 'habilidadeRaca', pasta: '' }, jog);
        expect(b.res).toMatchObject({ ok: false, motivo: MENSAGEM_MOVER_RACA });
        expect(b.p).toEqual(item(1, 'poder', { pasta: 'X' }));
    });
    it('acha o item por id em texto', () => {
        const p = item(7, 'poder');
        expect(moverPoderNaFicha(ficha([p]), '7', { categoria: 'habilidade' }).mudou).toBe(true);
        expect(p.categoria).toBe('habilidade');
    });
    // O campo da outra categoria fica guardado: ir para Forma e voltar não zera a Maestria Requerida.
    it('para forma: maestria + fadigaPorUso; a maestriaRequerida fica guardada', () => {
        const { p } = mover(item(1, 'poder', { maestria: '30', maestriaRequerida: 50 }), { categoria: 'forma' });
        expect(p).toMatchObject({ categoria: 'forma', maestria: 30, fadigaPorUso: 0, maestriaRequerida: 50 });
    });
    it.each(['habilidade', 'habilidadeRaca', 'poder', 'ocular', 'infinity', 'expansao', 'singularidade'])('forma -> %s: maestriaRequerida 0 quando não tinha; a fadigaPorUso fica guardada', (cat) => {
        const { p } = mover(item(1, 'forma', { fadigaPorUso: 5 }), { categoria: cat });
        expect(p).toMatchObject({ categoria: cat, maestria: 0, maestriaRequerida: 0, fadigaPorUso: 5 });
    });
    it('habilidade -> forma -> habilidade mantém a maestriaRequerida (o jogador não a zera movendo)', () => {
        const p = item(1, 'habilidade', { maestria: 10, maestriaRequerida: 70 });
        const f = ficha([p]);
        moverPoderNaFicha(f, 1, { categoria: 'forma' }, { isMestre: true });
        moverPoderNaFicha(f, 1, { categoria: 'habilidade' }, { isMestre: true });
        expect(p.maestriaRequerida).toBe(70);
    });
    it('maestriaRequerida limitada a 0..100 e preservada', () => {
        expect(mover(item(1, 'poder', { maestriaRequerida: 500 }), { categoria: 'habilidade' }).p.maestriaRequerida).toBe(100);
        expect(mover(item(1, 'poder', { maestriaRequerida: -5 }), { categoria: 'habilidade' }).p.maestriaRequerida).toBe(0);
    });
    it('Raça: entra com racasPadrao (cópia), preserva a lista existente e sai com racaExcecao', () => {
        const padrao = ['r1'];
        const { p } = mover(item(1, 'poder'), { categoria: 'habilidadeRaca' }, { isMestre: true, racasPadrao: padrao });
        expect(p.racasAcesso).toEqual(['r1']);
        expect(p.racasAcesso).not.toBe(padrao);
        expect(mover(item(1, 'poder', { racasAcesso: ['r2'] }), { categoria: 'habilidadeRaca' }, { isMestre: true, racasPadrao: padrao }).p.racasAcesso).toEqual(['r2']);
        const sai = mover(item(1, 'habilidadeRaca', { racasAcesso: ['r1'], racaExcecao: true }), { categoria: 'poder' }).p;
        expect(sai).not.toHaveProperty('racasAcesso');
        expect(sai).not.toHaveProperty('racaExcecao');
    });
    it('só trocar de pasta não mexe em racasAcesso nem campos', () => {
        const { p } = mover(item(1, 'habilidadeRaca', { racasAcesso: ['r'], fadigaPorUso: 2 }), { pasta: 'Z' }, jog);
        expect(p).toEqual(item(1, 'habilidadeRaca', { racasAcesso: ['r'], fadigaPorUso: 2, pasta: 'Z' }));
    });
    it.each(['forma', 'expansao'])('em %s o uso de golpe sai; ligar fica', (cat) => {
        for (const uso of ['ataque', 'direto', 'infusao']) expect(mover(item(1, 'poder', { uso }), { categoria: cat }).p).not.toHaveProperty('uso');
        expect(mover(item(1, 'poder', { uso: 'ligar' }), { categoria: cat }).p.uso).toBe('ligar');
    });
    it('uso fica nas outras categorias', () => {
        expect(mover(item(1, 'poder', { uso: 'ataque' }), { categoria: 'habilidade' }).p.uso).toBe('ataque');
    });
    it('pasta: undefined/null = automática, "" = sem pasta', () => {
        const base = () => item(1, 'poder', { pasta: 'A' });
        expect(mover(base(), { categoria: 'habilidade' }).p).not.toHaveProperty('pasta');
        expect(mover(base(), { categoria: 'habilidade', pasta: null }, mestre, [item(2, 'habilidade', { pasta: 'A' })]).p.pasta).toBe('A');
        expect(mover(base(), { pasta: '' }).p).not.toHaveProperty('pasta');
        expect(mover(base(), { categoria: 'habilidade', pasta: ' X / Y ' }).p.pasta).toBe('X/Y');
    });
    it('sem mudança: mudou false', () => {
        for (const destino of [{}, { categoria: 'poder' }, { categoria: '' }, { categoria: 'Poderes', pasta: ' A ' }]) {
            const { res, p } = mover(item(1, 'poder', { pasta: 'A' }), destino);
            expect(res).toMatchObject({ ok: true, mudou: false, categoria: 'poder', pasta: 'A' });
            expect(p).toEqual(item(1, 'poder', { pasta: 'A' }));
        }
    });
    it('não recria o item: id, efeitos e formas são os mesmos', () => {
        const formas = [{ id: 'f' }];
        const poder = item(1, 'poder', { formas, gatilhos: [1] });
        const { p, f } = mover(poder, { categoria: 'habilidade' });
        expect(f.poderes[0]).toBe(poder);
        expect(p.formas).toBe(formas);
        expect(p.gatilhos).toEqual([1]);
    });
});

describe('textoMovido', () => {
    it('textos', () => {
        expect(textoMovido('X', { categoria: 'ocular', pasta: '' }, true)).toBe('📦 "X" foi para Poderes Oculares.');
        expect(textoMovido('X', { categoria: 'ocular', pasta: 'A/B' }, true)).toBe('📦 "X" foi para Poderes Oculares › 📁 A/B.');
        expect(textoMovido('X', { categoria: 'poder', pasta: 'A' }, false)).toBe('📦 "X" foi para 📁 A.');
        expect(textoMovido('', { categoria: 'poder', pasta: '' }, false)).toBe('📦 "Item" foi para sem pasta.');
    });
});
