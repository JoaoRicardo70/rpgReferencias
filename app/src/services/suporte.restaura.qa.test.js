import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn() }));

import { salvarCamposPersonagem, enviarParaFeed } from './firebase-sync';
import { planejarUsoSuporte, usarSuporte, descreverUsoSuporte, somarEnergia } from './suporte.js';
import { getTetoExibidoComFator, getVitalMxDisplay } from '../core/vitals.js';

const F = 1000;
const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
// Teto das energias = 100.000.000 (bruto); 100.000 na escala exibida.
const ficha = (extra = {}) => ({
    forca: vital(100), destreza: vital(80), vida: vital(1e9, 1e6), corpo: vital(1e8, 10_000 * F),
    mana: vital(1e8, 10_000 * F), aura: vital(1e8, 10_000 * F), chakra: vital(1e8, 10_000 * F),
    poderes: [], inventario: [], ataquesElementais: [], bio: {}, combate: {}, ...extra,
});
const TETO = getTetoExibidoComFator('mana', ficha());
const itemEnergia = (restaura, suporte = {}, extra = {}) => ({ id: 'it1', nome: 'Elixir', suporte: { restaura, alvos: 'ambos', acao: 'nenhuma', ...suporte }, ...extra });
const fixo = (n) => () => n; // dados sempre n
const eu = (plano) => plano.receptores.find(r => r.nome === 'Heroi');

beforeEach(() => { vi.clearAllMocks(); });

describe('somarEnergia', () => {
    it('soma ate o teto', () => { expect(somarEnergia(10, 5, 100)).toBe(15); expect(somarEnergia(98, 5, 100)).toBe(100); });
    it('nunca baixa quem ja esta acima do teto', () => { expect(somarEnergia(150, 5, 100)).toBe(150); });
    it('ganho 0 e ganho negativo nao mudam nem baixam', () => { expect(somarEnergia(10, 0, 100)).toBe(10); expect(somarEnergia(10, -5, 100)).toBe(10); });
});

describe('planejarUsoSuporte com restaura', () => {
    it('teto da fixture e o esperado (sanidade)', () => { expect(TETO).toBe(1e8); });

    it('fixo: ganho x1000 gravado, exibido na escala exibida', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 300, energias: ['aura'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        const e = eu(p).energias;
        expect(e).toHaveLength(1);
        expect(e[0]).toMatchObject({ key: 'aura', atual: 10_000 * F, ganho: 300 * F, novo: 10_300 * F, exibido: 300 });
    });
    it('dados + fixo: uma rolagem so e a mesma para todas as energias', () => {
        const rolar = vi.fn(() => 6);
        const p = planejarUsoSuporte({ item: itemEnergia({ dadosQtd: 2, dadosFaces: 8, fixo: 10, energias: ['mana', 'aura', 'chakra', 'corpo'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha() }, rolar });
        expect(rolar).toHaveBeenCalledTimes(2);
        expect(eu(p).energias.map(e => e.key)).toEqual(['mana', 'aura', 'chakra', 'corpo']);
        eu(p).energias.forEach(e => expect(e.exibido).toBe(22));
    });
    it('perc: % do teto de CADA energia', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ perc: 10, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, 0) }) } });
        expect(eu(p).energias[0]).toMatchObject({ ganho: TETO * 0.1, novo: TETO * 0.1, exibido: TETO * 0.1 / F });
    });
    it('fixo + perc somam', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 100, perc: 5, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, 0) }) } });
        expect(eu(p).energias[0].novo).toBe(100 * F + TETO * 0.05);
    });
    it('nunca passa do teto', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 99_999, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, 90_000 * F) }) } });
        expect(eu(p).energias[0].novo).toBe(TETO);
        expect(eu(p).energias[0].exibido).toBe(10_000);
    });
    it('quem ja esta no teto: energia some do plano (nao grava, nao aparece no texto)', () => {
        const f = ficha({ mana: vital(1e8, TETO) });
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 500, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: f } });
        expect(eu(p).energias).toEqual([]);
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).not.toMatch(/recuperou/);
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).toContain('Heroi: nada');
    });
    it('quem esta ACIMA do teto nao e baixado nem aparece', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 500, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, TETO * 2) }) } });
        expect(eu(p).energias).toEqual([]);
    });
    it('so as energias que mudam ficam (lista mista)', () => {
        const f = ficha({ mana: vital(1e8, TETO), aura: vital(1e8, 0) });
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 50, energias: ['mana', 'aura'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: f } });
        expect(eu(p).energias.map(e => e.key)).toEqual(['aura']);
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).toContain('recuperou 50 de Aura');
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).not.toContain('Mana');
    });
    it('texto do Feed lista varias energias com rotulo', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 1234, energias: ['mana', 'corpo'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).toContain('recuperou 1.234 de Mana, 1.234 de Corpo');
    });
    it('cada destinatario tem seu proprio teto e estado', () => {
        const aliado = ficha({ mana: vital(1e8, TETO - 20 * F) });
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 100, energias: ['mana'] }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, 0) }), Ana: aliado }, aliados: ['Ana'] });
        expect(eu(p).energias[0].exibido).toBe(100);
        expect(p.receptores.find(r => r.nome === 'Ana').energias[0]).toMatchObject({ novo: TETO, exibido: 20 });
    });
    it('aliado sem o campo da energia ou sem teto: ignorado sem quebrar', () => {
        const semMana = ficha(); delete semMana.mana;
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 100, energias: ['mana', 'aura'] }), meuNome: 'Heroi', fichas: { Heroi: ficha(), Ana: semMana }, aliados: ['Ana'] });
        expect(p.erro).toBeUndefined();
        expect(p.receptores.find(r => r.nome === 'Ana').energias.map(e => e.key)).toEqual(['aura']);
        const zerada = ficha({ aura: vital(0, 0) });
        const q = planejarUsoSuporte({ item: itemEnergia({ fixo: 100, energias: ['aura'] }), meuNome: 'Heroi', fichas: { Heroi: ficha(), Ana: zerada }, aliados: ['Ana'] });
        expect(q.receptores.find(r => r.nome === 'Ana').energias).toEqual([]);
    });
    it('atual invalido (undefined/NaN/texto) conta como 0', () => {
        [undefined, NaN, 'abc', null].forEach((a) => {
            const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 5, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, a) }) } });
            expect(eu(p).energias[0]).toMatchObject({ atual: 0, novo: 5 * F });
        });
    });
    it('quem usa paga custo com a mesma energia: primeiro gasta, depois recupera', () => {
        const f = ficha({ mana: vital(1e8, 10_000 * F) });
        const item = itemEnergia({ fixo: 100, energias: ['mana'] }, { alvos: 'si', custoPercentual: 10, energia: 'mana' });
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas: { Heroi: f } });
        const custo = Math.floor(getVitalMxDisplay('mana', f) * 0.1);
        expect(p.custo.valor).toBe(custo);
        expect(eu(p).energias[0].novo).toBe(10_000 * F - custo + 100 * F);
        expect(eu(p).energias[0].exibido).toBe(100);
    });
    it('custo com outra energia nao interfere', () => {
        const item = itemEnergia({ fixo: 100, energias: ['mana'] }, { alvos: 'si', custoPercentual: 10, energia: 'aura' });
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(eu(p).energias[0].novo).toBe(10_100 * F);
    });
    it('custo so vale para quem usa, nao para o aliado', () => {
        const item = itemEnergia({ fixo: 100, energias: ['mana'] }, { custoPercentual: 10, energia: 'mana' });
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas: { Heroi: ficha(), Ana: ficha() }, aliados: ['Ana'] });
        expect(p.receptores.find(r => r.nome === 'Ana').energias[0].novo).toBe(10_100 * F);
    });
    it('usuario cheio que paga custo na mesma energia recupera o que gastou (exibido reflete so o que voltou)', () => {
        const f = ficha({ mana: vital(1e8, TETO) });
        const item = itemEnergia({ fixo: 100_000, energias: ['mana'] }, { alvos: 'si', custoPercentual: 10, energia: 'mana' });
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas: { Heroi: f } });
        expect(eu(p).energias[0].novo).toBe(TETO);
        expect(eu(p).energias[0].exibido).toBe(p.custo.valor / F);
    });
    it('passivo com restaura e ignorado (erro de passivo / sem restaura)', () => {
        const p = planejarUsoSuporte({ item: { id: 'x', nome: 'P', suporte: { modo: 'passivo', restaura: { fixo: 5, energias: ['mana'] } } }, meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(p.erro).toBeTruthy();
        const q = planejarUsoSuporte({ item: { id: 'x', nome: 'P', suporte: { modo: 'passivo', cura: { fixo: 5 }, restaura: { fixo: 5, energias: ['mana'] } } }, meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(q.erro).toMatch(/passivo/);
    });
    it('restaura junto com cura e escudo: tudo no mesmo receptor', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 10, energias: ['mana'] }, { alvos: 'si', cura: { fixo: 5 }, escudo: { valor: 20 } }), meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        const r = eu(p);
        expect(r.cura && r.escudo && r.energias.length).toBeTruthy();
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).toMatch(/curou 5 \+ recuperou 10 de Mana \+ escudo de 20/);
    });
    it('fixo enorme nao produz NaN/Infinity', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ fixo: 1e300, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(Number.isFinite(eu(p).energias[0].novo)).toBe(true);
        expect(eu(p).energias[0].novo).toBe(TETO);
    });
});

describe('compatibilidade: suporte sem restaura', () => {
    it('receptores trazem energias vazias e texto do Feed identico ao de antes', () => {
        const item = { id: 'i', nome: 'Hino', suporte: { cura: { fixo: 5 }, alvos: 'si', acao: 'nenhuma' } };
        const p = planejarUsoSuporte({ item, meuNome: 'Heroi', fichas: { Heroi: ficha() } });
        expect(eu(p).energias).toEqual([]);
        expect('restaura' in p.suporte).toBe(false);
        expect(descreverUsoSuporte(p, 'Hino', 'Heroi')).toBe('✨ Heroi usou Hino! Heroi: curou 5');
    });
    it('usarSuporte sem restaura nao grava campos de energia no aliado', () => {
        const ctx = { meuNome: 'Heroi', minhaFicha: ficha(), personagens: { Ana: ficha() }, updateFicha: vi.fn(), salvarFichaSilencioso: vi.fn() };
        usarSuporte({ item: { id: 'i', nome: 'Hino', suporte: { cura: { fixo: 5 }, alvos: 'aliados', acao: 'nenhuma' } }, aliados: ['Ana'], ctx });
        const campos = salvarCamposPersonagem.mock.calls[0][1];
        expect(Object.keys(campos).filter(k => /atual$/.test(k))).toEqual(['vida/atual']);
    });
});

describe('usarSuporte com restaura', () => {
    const montarCtx = (minha, personagens = {}) => {
        const ref = { ficha: JSON.parse(JSON.stringify(minha)) };
        return { ref, ctx: { meuNome: 'Heroi', minhaFicha: minha, personagens, updateFicha: vi.fn((fn) => fn(ref.ficha)), salvarFichaSilencioso: vi.fn() } };
    };
    it('grava em mim pela ficha local e no aliado so os campos que mudam', () => {
        const { ref, ctx } = montarCtx(ficha({ mana: vital(1e8, 0) }), { Ana: ficha({ aura: vital(1e8, 0) }) });
        const r = usarSuporte({ item: itemEnergia({ fixo: 100, energias: ['mana', 'aura'] }), aliados: ['Ana'], ctx });
        expect(r.erro).toBeUndefined();
        expect(ref.ficha.mana.atual).toBe(100 * F);
        expect(ref.ficha.aura.atual).toBe(10_100 * F);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Ana', expect.objectContaining({ 'mana/atual': 10_100 * F, 'aura/atual': 100 * F }));
        expect(r.texto).toContain('recuperou 100 de Mana, 100 de Aura');
        expect(enviarParaFeed).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'sistema', nome: 'Heroi', texto: r.texto }));
    });
    it('energia que nao muda nao grava nada no aliado', () => {
        const { ctx } = montarCtx(ficha(), { Ana: ficha({ mana: vital(1e8, TETO) }) });
        usarSuporte({ item: itemEnergia({ fixo: 100, energias: ['mana'] }, { alvos: 'aliados' }), aliados: ['Ana'], ctx });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('custo e recuperacao na mesma energia: ficha final = antes - custo + ganho (nao passa do teto)', () => {
        const { ref, ctx } = montarCtx(ficha({ mana: vital(1e8, 10_000 * F) }));
        const item = itemEnergia({ fixo: 100, energias: ['mana'] }, { alvos: 'si', custoPercentual: 10, energia: 'mana' });
        const r = usarSuporte({ item, aliados: [], ctx });
        const custo = Math.floor(getVitalMxDisplay('mana', ctx.minhaFicha) * 0.1);
        expect(r.erro).toBeUndefined();
        expect(ref.ficha.mana.atual).toBe(10_000 * F - custo + 100 * F);
    });
    it('cheio, custo na mesma energia e recuperacao pequena: fica teto - custo + ganho', () => {
        const { ref, ctx } = montarCtx(ficha({ aura: vital(1e8, TETO) }));
        usarSuporte({ item: itemEnergia({ fixo: 100, energias: ['aura'] }, { alvos: 'si', custoPercentual: 10, energia: 'aura' }), aliados: [], ctx });
        const custo = Math.floor(getVitalMxDisplay('aura', ctx.minhaFicha) * 0.1);
        expect(ref.ficha.aura.atual).toBe(TETO - custo + 100 * F);
    });
});

describe('Consumivel em usarSuporte', () => {
    const consumivel = (extra = {}) => ({ id: 'p1', nome: 'Pocao', tipo: 'consumivel', quantidade: 2, suporte: { restaura: { fixo: 10, energias: ['mana'] }, alvos: 'si', acao: 'nenhuma' }, ...extra });
    const montar = (invItem, resto = {}) => {
        const minha = ficha({ mana: vital(1e8, 0), inventario: invItem ? [invItem] : [], ...resto });
        const ref = { ficha: JSON.parse(JSON.stringify(minha)) };
        return { ref, ctx: { meuNome: 'Heroi', minhaFicha: minha, personagens: {}, updateFicha: vi.fn((fn) => fn(ref.ficha)), salvarFichaSilencioso: vi.fn() } };
    };
    it('gasta 1 e informa quantos restam', () => {
        const item = consumivel();
        const { ref, ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toBeUndefined();
        expect(ref.ficha.inventario[0].quantidade).toBe(1);
        expect(r.texto).toContain('(resta 1)');
        expect(ref.ficha.mana.atual).toBe(10 * F);
    });
    it.each([[undefined, 0], [null, 0], ['', 0], ['3', 2], [2.7, 1], [1, 0]])('quantidade %p => fica %p', (q, esperado) => {
        const item = consumivel({ quantidade: q });
        if (q === undefined) delete item.quantidade;
        const { ref, ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toBeUndefined();
        expect(ref.ficha.inventario[0].quantidade).toBe(esperado);
    });
    it.each([[0], ['0'], [-3], [-0.5], ['abc'], [NaN]])('quantidade %p: recusa sem aplicar nada', (q) => {
        const item = consumivel({ quantidade: q });
        const { ref, ctx } = montar(item);
        const antes = JSON.stringify(ref.ficha);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toMatch(/Acabou/);
        expect(ctx.updateFicha).not.toHaveBeenCalled();
        expect(ctx.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(JSON.stringify(ref.ficha)).toBe(antes);
    });
    it('item removido da mochila: erro sem aplicar nada', () => {
        const { ref, ctx } = montar(null);
        const r = usarSuporte({ item: consumivel(), aliados: [], ctx });
        expect(r.erro).toMatch(/mochila/);
        expect(ctx.updateFicha).not.toHaveBeenCalled();
        expect(ref.ficha.mana.atual).toBe(0);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('mochila ausente ou id com tipo diferente (numero x texto)', () => {
        const { ctx } = montar(null, { inventario: undefined });
        expect(usarSuporte({ item: consumivel(), aliados: [], ctx }).erro).toMatch(/mochila/);
        const item = consumivel({ id: 7 });
        const m = montar({ ...item, id: '7' });
        expect(usarSuporte({ item, aliados: [], ctx: m.ctx }).erro).toBeUndefined();
        expect(m.ref.ficha.inventario[0].quantidade).toBe(1);
    });
    it('usa a quantidade da MOCHILA, nao a da copia recebida', () => {
        const item = consumivel({ quantidade: 5 });
        const { ref, ctx } = montar({ ...item, quantidade: 0 });
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toMatch(/Acabou/);
        expect(ref.ficha.inventario[0].quantidade).toBe(0);
    });
    it('nunca passivo: gravado passivo e equipado ainda e usado como uso ativo', () => {
        const item = consumivel({ equipado: true, suporte: { modo: 'passivo', restaura: { fixo: 10, energias: ['mana'] }, cura: { fixo: 5 }, alvos: 'si' } });
        const { ref, ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toBeUndefined();
        expect(ref.ficha.inventario[0].quantidade).toBe(1);
    });
    it('plano invalido (suporte vazio) nao gasta o consumivel', () => {
        const item = consumivel({ suporte: { restaura: { fixo: 0, energias: [] } } });
        const { ref, ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.erro).toBeTruthy();
        expect(ref.ficha.inventario[0].quantidade).toBe(2);
        expect(ctx.updateFicha).not.toHaveBeenCalled();
    });
    it('item nao consumivel nao tem quantidade mexida nem sufixo "resta"', () => {
        const item = { id: 'a', nome: 'Anel', tipo: 'arma', quantidade: 3, suporte: { restaura: { fixo: 10, energias: ['mana'] }, alvos: 'si', acao: 'nenhuma' } };
        const { ref, ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(ref.ficha.inventario[0].quantidade).toBe(3);
        expect(r.texto).not.toContain('resta');
    });
    it('consumivel sem nome: texto e erro sem "undefined"', () => {
        const item = consumivel({ nome: undefined });
        const { ctx } = montar(item);
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.texto).not.toContain('undefined');
    });
    it('resta N usa a quantidade da mochila (copia desatualizada do item)', () => {
        const item = consumivel({ quantidade: 9 });
        const { ctx } = montar({ ...item, quantidade: 2 });
        const r = usarSuporte({ item, aliados: [], ctx });
        expect(r.texto).toContain('(resta 1)');
    });
});

describe('ganho pequeno demais para aparecer', () => {
    it('ganho menor que 1 ponto exibido nao deveria aparecer como "recuperou 0 de Mana"', () => {
        const p = planejarUsoSuporte({ item: itemEnergia({ perc: 0.0001, energias: ['mana'] }, { alvos: 'si' }), meuNome: 'Heroi', fichas: { Heroi: ficha({ mana: vital(1e8, 0) }) } });
        expect(descreverUsoSuporte(p, 'Elixir', 'Heroi')).not.toMatch(/recuperou 0 de/);
    });
});
