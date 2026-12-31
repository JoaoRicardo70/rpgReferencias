import { describe, it, expect } from 'vitest';
import {
    criarFusao, definirFusaoPerfeita, atualizarFusao, previaFusao, podeFundir, itensParaFundir, lerFusao,
    categoriasDaFusao, conflitoDeFusao, fusaoParaCopia,
} from './fusao.js';
import { efeitosPerfeitos, multiplicadoresDaFusao } from './fusaoConta.js';
import { efeitosDoEstagio } from './estagios.js';
import { resolverEfeitosEntidade } from './efeitos-resolver.js';
import { getPoderDiretoMultiplier } from './poder.js';
import { getBuffs, getMultiplicadorTotal } from './attributes.js';
import { ligarPoderNoRascunho, desligarPoderNoRascunho } from './custoPorTurno.js';
import { ligadosDoMesmoGrupo } from './grupoExclusivo.js';
import { prepararItemEnsinado, montarOferta, TIPO_PODER } from './ensinar.js';
import { renomearNasReferencias } from './requisitosHabilidade.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const ef = (propriedade, valor, extra = {}) => ({ atributo: 'poder_direto', propriedade, valor: String(valor), ...extra });
const st = (propriedade, valor, atributo = 'forca') => ({ atributo, propriedade, valor: String(valor) });
const poder = (id, nome, efeitos, extra = {}) => ({ id, nome, categoria: 'forma', ativa: false, efeitos, efeitosPassivos: [], ...extra });
const vital = () => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: 100 });
const fichaCom = (poderes, extra = {}) => ({
    poderes, forca: { base: 1000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    vida: vital(), mana: vital(), aura: vital(), chakra: vital(), corpo: vital(), combate: {}, iniciativa: 0, ...extra,
});
const fundir = (ficha, ids, nome = 'Mergulho Duplo', opts = {}) => criarFusao(ficha, { ids: ids.map(String), nome, agora: 900, ...opts });
const achar = (ficha, id) => ficha.poderes.find(p => p.id === id);
// Multiplicador real com só a Fusão ligada.
const multCom = (ficha, id = 900) => {
    const f = clone(ficha);
    f.poderes.forEach(p => { p.ativa = p.id === id; });
    return getPoderDiretoMultiplier(f);
};
const vento = (efs, extra) => poder(1, 'Espírito do Vento', efs, extra);
const gelo = (efs, extra) => poder(2, 'Espírito do Gelo', efs, extra);
const dois = (a = [ef('mformas', 50)], b = [ef('mformas', 50)], extra) => fichaCom([vento(a), gelo(b)], extra);
const estados = (ficha, ids = [1, 2]) => {
    expect(fundir(ficha, ids).ok).toBe(true);
    const imperfeita = multCom(ficha);
    expect(definirFusaoPerfeita(ficha, 900, true)).toBe(true);
    return { imperfeita, perfeita: multCom(ficha) };
};

describe('contas da Fusão (calculadas à mão)', () => {
    it('x50 + x50: 100 e 2500, sem reescrever poder.efeitos', () => {
        const f = dois();
        fundir(f, [1, 2]);
        const gravados = clone(achar(f, 900).efeitos);
        expect(gravados.map(e => e.origemFusao)).toEqual([1, 2]);
        expect(multCom(f)).toBe(100);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(2500);
        expect(achar(f, 900).efeitos).toEqual(gravados);
        expect(achar(f, 900).fusao).not.toHaveProperty('guardados');
        expect(resolverEfeitosEntidade(achar(f, 900)).efeitos).toEqual([expect.objectContaining({ valor: '2500', nome: 'Fusão Perfeita' })]);
        definirFusaoPerfeita(f, 900, false);
        expect(multCom(f)).toBe(100);
    });

    it('todos os grupos juntos: 146250 e 42187500', () => {
        const a = [ef('mbase', 50), ef('mgeral', 2), ef('mformas', 50), ef('mabs', 3), ef('munico', 1.5)];
        const b = [ef('mbase', 10), ef('mgeral', 0.5), ef('mformas', 50), ef('mabs', 0.25), ef('munico', 2)];
        // imperfeita: 60 * 2,5 * 100 * 3,25 * 3 | perfeita: 500 * (2*1,5) * 2500 * (3*1,25) * 3
        expect(estados(dois(a, b))).toEqual({ imperfeita: 146250, perfeita: 42187500 });
    });

    it.each([
        ['dois bônus 0,5', [ef('mformas', 0.5)], [ef('mformas', 0.5)], 2, 2.25],
        ['x50 com bônus 0,5', [ef('mformas', 50)], [ef('mformas', 0.5)], 50.5, 75],
        ['(10+5) x 4', [ef('mformas', 10), ef('mformas', 5)], [ef('mformas', 4)], 19, 60],
        ['munico (2*3) * 5', [ef('munico', 2), ef('munico', 3)], [ef('munico', 5)], 30, 30],
        ['só uma origem tem o grupo', [ef('mformas', 10), ef('mformas', 5)], [ef('mabs', 4)], 60, 60],
        ['penalidade em poder_direto não multiplica', [ef('mformas', 50)], [ef('mformas', -0.5)], 49.5, 49.5],
        ['penalidade no Único não multiplica', [ef('munico', 0.5)], [ef('munico', 5)], 2.5, 2.5],
        ['fator 1 não multiplica', [ef('mformas', 50)], [ef('mformas', 1)], 51, 51],
    ])('%s', (_n, a, b, imperfeita, perfeita) => {
        expect(estados(dois(a, b))).toEqual({ imperfeita, perfeita });
    });

    it('penalidade fica separada e só os fatores fortes multiplicam: 4*5 + (-0,5)', () => {
        const f = fichaCom([4, 5, -0.5].map((v, i) => poder(i + 1, `P${i + 1}`, [ef('mformas', v)])));
        expect(estados(f, [1, 2, 3])).toEqual({ imperfeita: 8.5, perfeita: 19.5 });
    });

    // Os multiplicadores de Força da Fusão (um Poder) valem como Poder direto, não no getBuffs.
    const forca = () => {
        const f = dois([st('mformas', 50), st('mgeral', 4)], [st('mformas', 50), st('mgeral', 5)]);
        fundir(f, [1, 2]);
        ligarPoderNoRascunho(f, 900);
        return f;
    };
    it('atributo: força Imperfeita 900 = (50 + 50) x (4 + 5)', () => {
        expect(getPoderDiretoMultiplier(forca())).toBe(900);
    });

    it('atributo: força Perfeita 50000 = (50 x 50) x (4 x 5)', () => {
        const f = forca();
        definirFusaoPerfeita(f, 900, true);
        expect(getPoderDiretoMultiplier(f)).toBe(50000);
        expect(getBuffs(f, 'forca')._hasBuff.mformas).toBe(false);
        expect(getBuffs(f, 'forca')._hasBuff.mgeral).toBe(false);
    });

    // Força mformas vale como Poder direto, então 0,5 é bônus (x1,5), como no Poder direto escrito à mão.
    it('atributo: mformas 50 e 0,5 (bônus x1,5): Imperfeita soma 50 + 0,5 = x50,5; Perfeita multiplica 50 x 1,5 = x75', () => {
        const g = dois([st('mformas', 50)], [st('mformas', 0.5)]);
        fundir(g, [1, 2]);
        ligarPoderNoRascunho(g, 900);
        expect(getPoderDiretoMultiplier(g)).toBe(50.5);
        definirFusaoPerfeita(g, 900, true);
        expect(getPoderDiretoMultiplier(g)).toBe(75);
    });

    // Ficha antiga (sem conversão): a conta da Fusão segue o motor, só o maior de cada tipo DENTRO de cada origem.
    it('duas origens como a Fênix Negra antiga (Poder x40 + Status x50 Absoluto): cada uma vale x50; Imperfeita 100, Perfeita 2500', () => {
        const origem = () => [{ nome: 'pd', atributo: 'poder_direto', propriedade: 'mabs', valor: 40 }, st('mabs', 50, 'todos_status')];
        const g = dois(origem(), origem());
        fundir(g, [1, 2]);
        ligarPoderNoRascunho(g, 900);
        expect(getPoderDiretoMultiplier(g)).toBe(100);
        definirFusaoPerfeita(g, 900, true);
        expect(getPoderDiretoMultiplier(g)).toBe(2500);
    });

    it('origem com 4 Status x32 Geral (como a Fênix Roxa antiga) e outra com Poder x2: vale 32 e 2; Imperfeita 34, Perfeita 64', () => {
        const g = dois(['inteligencia', 'sabedoria', 'stamina', 'energiaEsp'].map(a => st('mgeral', 32, a)), [{ nome: 'pd', atributo: 'poder_direto', propriedade: 'mgeral', valor: 2 }]);
        fundir(g, [1, 2]);
        ligarPoderNoRascunho(g, 900);
        expect(getPoderDiretoMultiplier(g)).toBe(34);
        expect(multiplicadoresDaFusao(g.poderes.find(p => p.fusao)).map(m => m.automatico)).toEqual([34]);
        definirFusaoPerfeita(g, 900, true);
        expect(getPoderDiretoMultiplier(g)).toBe(64);
    });

    it('atributo de Status e Poder direto do mesmo tipo entram no mesmo grupo da Perfeita: todos_status x50 e poder_direto x50 = x2500', () => {
        const g = dois([st('mabs', 50, 'todos_status')], [{ nome: 'pd', atributo: 'poder_direto', propriedade: 'mabs', valor: 50 }]);
        fundir(g, [1, 2]);
        ligarPoderNoRascunho(g, 900);
        expect(getPoderDiretoMultiplier(g)).toBe(100);
        definirFusaoPerfeita(g, 900, true);
        expect(getPoderDiretoMultiplier(g)).toBe(2500);
    });

    it('o que não é multiplicador (base) fica igual', () => {
        const f = dois([st('base', 30), st('mformas', 2)], [st('base', 30), st('mformas', 3)]);
        fundir(f, [1, 2]);
        definirFusaoPerfeita(f, 900, true);
        ligarPoderNoRascunho(f, 900);
        expect(getBuffs(f, 'forca').base).toBe(60);
        expect(getBuffs(f, 'forca')._hasBuff.mformas).toBe(false);
        expect(getPoderDiretoMultiplier(f)).toBe(6); // Perfeita: 2 x 3, agora no Poder direto
    });

    it('não altera as origens', () => {
        const f = dois();
        const antes = clone(f.poderes);
        estados(f);
        expect(f.poderes.slice(0, 2)).toEqual(antes);
    });

    it('efeito à mão (sem marca) vale nos dois estados: 107 e 2507', () => {
        const f = dois();
        fundir(f, [1, 2]);
        achar(f, 900).efeitos.push(ef('mformas', 7, { nome: 'À mão' }));
        expect(multCom(f)).toBe(107);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(2507);
    });

    it('lista congelada: a conta em cache é a mesma e não altera a lista', () => {
        const lista = Object.freeze([ef('mformas', 3, { origemFusao: 1 }), ef('mformas', 4, { origemFusao: 2 })]);
        expect(efeitosPerfeitos(lista)).toBe(efeitosPerfeitos(lista));
        expect(efeitosPerfeitos(lista).map(e => e.valor)).toEqual(['12']);
        expect(lista).toHaveLength(2);
    });
});

describe('condições, contador, estágio e sub-forma', () => {
    it('quando diferentes não se juntam: 50 fora e 100 em combate', () => {
        const f = dois([ef('mformas', 50, { quando: 'em_combate' })], [ef('mformas', 50)]);
        fundir(f, [1, 2]);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(50);
        f.iniciativa = 10;
        expect(multCom(f)).toBe(100);
    });

    it('o mesmo quando se junta e mantém a condição', () => {
        const q = { quando: 'em_combate' };
        const f = dois([ef('mformas', 50, q)], [ef('mformas', 50, q)]);
        fundir(f, [1, 2]);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(1);
        f.iniciativa = 10;
        expect(multCom(f)).toBe(2500);
    });

    it("quando 'sempre' é a mesma condição que sem quando: deve multiplicar", () => {
        const f = dois([ef('mformas', 50, { quando: 'sempre' })], [ef('mformas', 50)]);
        expect(estados(f)).toEqual({ imperfeita: 100, perfeita: 2500 });
    });

    it('escala por contador não se multiplica: (50*4) + 30 = 230', () => {
        const escalado = ef('mformas', 10, { escalaContador: { contadorId: 'c1', fator: 10 } });
        const f = fichaCom([vento([escalado]), gelo([ef('mformas', 50)]), poder(3, 'Terceiro', [ef('mformas', 4)])], { contadores: [{ id: 'c1', nome: 'Cargas', valor: 2 }] });
        expect(estados(f, [1, 2, 3])).toEqual({ imperfeita: 84, perfeita: 230 });
    });

    it('origem no Estágio 2: entra com 30', () => {
        const est = { estagios: { habilitado: true, maximo: 5, crescimento: 50 }, estagioAtual: 2 };
        const f = fichaCom([vento([ef('mformas', 20)], est), gelo([ef('mformas', 50)])]);
        expect(estados(f)).toEqual({ imperfeita: 80, perfeita: 1500 });
    });

    it('bônus da origem que passou de 1 pelo estágio continua bônus: 51,5 e 125', () => {
        const est = { estagios: { habilitado: true, maximo: 5, crescimento: 100 }, estagioAtual: 3 };
        const f = fichaCom([vento([ef('mformas', 0.5)], est), gelo([ef('mformas', 50)])]);
        expect(estados(f)).toEqual({ imperfeita: 51.5, perfeita: 125 });
    });

    it('Estágio NA Fusão: a Perfeita é calculada e depois cresce (150 e 3750)', () => {
        const f = dois();
        fundir(f, [1, 2]);
        Object.assign(achar(f, 900), { estagios: { habilitado: true, maximo: 5, crescimento: 50 }, estagioAtual: 2 });
        expect(multCom(f)).toBe(150);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(3750);
        expect(efeitosDoEstagio(achar(f, 900).efeitos, achar(f, 900)).map(e => e.valor)).toEqual([3750]);
    });

    it('marco na Fusão guarda a marca: estágio 3 dá 60 (imperfeita) e 400 (perfeita)', () => {
        const f = dois();
        fundir(f, [1, 2]);
        const efeitos = [ef('mformas', 10, { origemFusao: 1 }), ef('mformas', 20, { origemFusao: 2 }), ef('mabs', 2)];
        Object.assign(achar(f, 900), { estagios: { habilitado: true, maximo: 5, crescimento: 0, marcos: [{ estagio: 3, efeitos }] }, estagioAtual: 3 });
        expect(multCom(f)).toBe(60);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(400);
        achar(f, 900).estagioAtual = 1;
        expect(multCom(f)).toBe(2500);
    });

    it('sub-forma ativa que acumula ou substitui', () => {
        const sub = (acumula) => ({ formas: [{ id: 'f1', efeitos: [ef('mformas', 5)], efeitosPassivos: [], ...(acumula ? {} : { acumulaFormaBase: false }) }], formaAtivaId: 'f1' });
        expect(estados(fichaCom([vento([ef('mformas', 10)], sub(true)), gelo([ef('mformas', 4)])]))).toEqual({ imperfeita: 19, perfeita: 60 });
        expect(estados(fichaCom([vento([ef('mformas', 10)], sub(false)), gelo([ef('mformas', 4)])]))).toEqual({ imperfeita: 9, perfeita: 20 });
    });

    it('três e quatro origens: 60/6000 e 14/120', () => {
        const de = (vs) => fichaCom(vs.map((v, i) => poder(i + 1, `P${i + 1}`, [ef('mformas', v)])));
        expect(estados(de([10, 20, 30]), [1, 2, 3])).toEqual({ imperfeita: 60, perfeita: 6000 });
        expect(estados(de([2, 3, 4, 5]), [1, 2, 3, 4])).toEqual({ imperfeita: 14, perfeita: 120 });
    });
});

describe('quem pode entrar, criação e categorias', () => {
    it.each([
        ['uso direto', { uso: 'direto' }], ['ataque', { uso: 'ataque' }], ['infusão', { uso: 'infusao' }],
        ['Expansão', { categoria: 'expansao' }], ['Habilidade de Raça', { categoria: 'habilidadeRaca' }],
        ['Singularidade', { categoria: 'singularidade' }],
        ['sem efeito ativo', { efeitos: [], efeitosPassivos: [ef('mformas', 2)] }],
    ])('fica fora: %s', (_n, extra) => {
        const f = fichaCom([vento([ef('mformas', 2)]), gelo([ef('mformas', 2)], extra)]);
        expect(podeFundir(f.poderes[1])).toBe(false);
        expect(itensParaFundir(f).map(p => p.id)).toEqual([1]);
        expect(fundir(f, [1, 2]).ok).toBe(false);
        expect(previaFusao(f, ['1', '2']).motivo).toBeTruthy();
        expect(f.poderes).toHaveLength(2);
    });

    it.each(['infinity', 'ocular'])('origem %s: a Fusão fica nessa categoria mesmo pedindo Forma', (cat) => {
        const f = dois();
        f.poderes[0].categoria = cat;
        expect(categoriasDaFusao(f.poderes)).toEqual([cat]);
        fundir(f, [1, 2], 'X', { categoria: 'forma' });
        expect(achar(f, 900).categoria).toBe(cat);
        expect(achar(f, 900).fadigaPorUso).toBeUndefined();
    });

    it('Infinity + Ocular: só uma das duas', () => {
        expect(categoriasDaFusao([{ categoria: 'infinity' }, { categoria: 'ocular' }])).toEqual(['infinity', 'ocular']);
        expect(categoriasDaFusao([{ categoria: 'poder' }])).toEqual(['forma', 'poder']);
        expect(categoriasDaFusao([])).toEqual(['forma']);
    });

    it('nasce Imperfeita, desligada, com as origens', () => {
        const f = dois();
        expect(fundir(f, [1, 2])).toEqual({ ok: true, id: 900 });
        const n = achar(f, 900);
        expect(n).toMatchObject({ nome: 'Mergulho Duplo', categoria: 'forma', ativa: false, fadigaPorUso: 15 });
        expect(n.fusao).toEqual({ origens: [{ id: '1', nome: 'Espírito do Vento' }, { id: '2', nome: 'Espírito do Gelo' }], perfeita: false });
        expect(n).not.toHaveProperty('grupoExclusivo');
        expect(n).not.toHaveProperty('secreta');
    });

    it('herda o grupo só quando todas têm o mesmo', () => {
        const igual = dois();
        igual.poderes.forEach(p => { p.grupoExclusivo = 'Espíritos'; });
        fundir(igual, [1, 2]);
        expect(achar(igual, 900).grupoExclusivo).toBe('Espíritos');
        const um = dois();
        um.poderes[0].grupoExclusivo = 'Espíritos';
        fundir(um, [1, 2]);
        expect(achar(um, 900).grupoExclusivo).toBeUndefined();
    });

    it.each([['secreta', { secreta: true }], ['Genjutsu', { genjutsu: { ativo: true } }]])('origem %s deixa a Fusão secreta', (_n, extra) => {
        const f = dois();
        Object.assign(f.poderes[1], extra);
        fundir(f, [1, 2]);
        expect(achar(f, 900).secreta).toBe(true);
    });

    it.each([['vazio', ''], ['só espaços', '   '], ['ausente', undefined], ['repetido sem acento/caixa', 'ESPIRITO DO VENTO']])('recusa nome %s', (_n, nome) => {
        const f = dois();
        const r = criarFusao(f, { ids: ['1', '2'], nome });
        expect(r.ok).toBe(false);
        expect(r.motivo).toBeTruthy();
        expect(f.poderes).toHaveLength(2);
    });

    it('nome é limpo e cortado em 80', () => {
        const f = dois();
        fundir(f, [1, 2], `  A    ${'x'.repeat(200)}`);
        expect(achar(f, 900).nome).toHaveLength(80);
        expect(achar(f, 900).nome.startsWith('A x')).toBe(true);
    });

    it('recusa uma origem, cinco, nenhuma, id inexistente e repetida', () => {
        const f = fichaCom([1, 2, 3, 4, 5].map(i => poder(i, `P${i}`, [ef('mformas', 2)])));
        for (const ids of [[1], [1, 2, 3, 4, 5], [], [1, 99], [1, 1]]) expect(fundir(f, ids).ok).toBe(false);
        expect(criarFusao(f, { nome: 'x' }).ok).toBe(false);
        expect(previaFusao(f, undefined).motivo).toBeTruthy();
        expect(f.poderes).toHaveLength(5);
    });
});

describe('Imperfeita e Perfeita: troca', () => {
    it('ida e volta preserva as edições à mão', () => {
        const f = dois();
        fundir(f, [1, 2]);
        achar(f, 900).efeitos[0].valor = '70';
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(3500);
        definirFusaoPerfeita(f, 900, false);
        expect(multCom(f)).toBe(120);
        expect(achar(f, 900).efeitos.map(e => e.valor)).toEqual(['70', '50']);
    });

    it('pedir o mesmo estado, item comum ou id inexistente devolve false', () => {
        const f = dois();
        fundir(f, [1, 2]);
        expect(definirFusaoPerfeita(f, 900, false)).toBe(false);
        expect(definirFusaoPerfeita(f, 1, true)).toBe(false);
        expect(definirFusaoPerfeita(f, 12345, true)).toBe(false);
    });

    // Mesma regra de ligar/desligar qualquer Forma (core/vitals.js): o valor atual não é gasto, só reescrito se a notação mudar.
    it('ligada: trocar de estado não gasta Vida nem Energias', () => {
        const mana = (v) => ({ atributo: 'mana', propriedade: 'mbase', valor: String(v) });
        const vida = (v) => ({ atributo: 'vida', propriedade: 'mformas', valor: String(v) });
        const f = dois([mana(2), vida(2)], [mana(3), vida(3)]);
        fundir(f, [1, 2]);
        ligarPoderNoRascunho(f, 900);
        f.mana.atual = 1000;
        f.vida.atual = 50;
        definirFusaoPerfeita(f, 900, true);
        expect([f.mana.atual, f.vida.atual]).toEqual([1000, 50]);
        definirFusaoPerfeita(f, 900, false);
        expect([f.mana.atual, f.vida.atual]).toEqual([1000, 50]);
    });

    it('lerFusao tolera lixo e origens em forma de objeto', () => {
        for (const fusao of [undefined, null, 'x', {}, { origens: [] }, { origens: [null, {}] }]) expect(lerFusao({ fusao })).toBeNull();
        expect(lerFusao(null)).toBeNull();
        expect(lerFusao({ fusao: { origens: { a: { id: 1, nome: ' A ' } }, perfeita: 'sim' } })).toEqual({ origens: [{ id: '1', nome: 'A' }], perfeita: false });
    });
});

describe('refazer', () => {
    it.each([[false, 130], [true, 4000]])('usa os valores novos e mantém o efeito à mão (perfeita=%s)', (perfeita, semMao) => {
        const f = dois();
        fundir(f, [1, 2]);
        definirFusaoPerfeita(f, 900, perfeita);
        achar(f, 900).efeitos[0].valor = '9999';
        achar(f, 900).efeitos.push(ef('mformas', 7, { nome: 'À mão' }));
        f.poderes[0].efeitos[0].valor = '80';
        expect(atualizarFusao(f, 900)).toBe(true);
        expect(achar(f, 900).efeitos.map(e => e.valor)).toEqual(['80', '50', '7']);
        expect(achar(f, 900).fusao.perfeita).toBe(perfeita);
        expect(multCom(f)).toBe(semMao + 7);
    });

    it('origem apagada: false e nada muda', () => {
        const f = dois();
        fundir(f, [1, 2]);
        f.poderes.splice(1, 1);
        const antes = clone(f);
        expect(atualizarFusao(f, 900)).toBe(false);
        expect(f).toEqual(antes);
    });

    it('origem recriada com o mesmo nome é achada', () => {
        const f = dois();
        fundir(f, [1, 2]);
        f.poderes[1] = poder(77, 'Espírito do Gelo', [ef('mformas', 3)]);
        expect(atualizarFusao(f, 900)).toBe(true);
        expect(achar(f, 900).fusao.origens[1].id).toBe('77');
        expect(multCom(f)).toBe(53);
    });

    it('cópia cujas duas origens têm o mesmo nome: recusa', () => {
        const f = fichaCom([poder(1, 'Chama', [ef('mformas', 2)]), poder(2, 'Chama', [ef('mformas', 3)])]);
        expect(fundir(f, [1, 2]).ok).toBe(true);
        expect(atualizarFusao(f, 900)).toBe(true); // na própria ficha os ids resolvem
        const copia = { ...prepararItemEnsinado(achar(f, 900)), id: 900 };
        const alvo = fichaCom([...clone(f.poderes.slice(0, 2)), copia]);
        const antes = clone(alvo);
        expect(atualizarFusao(alvo, 900)).toBe(false);
        expect(alvo).toEqual(antes);
    });

    it('origem que virou Singularidade: não pode voltar para a Fusão (que é copiável)', () => {
        const f = dois();
        fundir(f, [1, 2]);
        f.poderes[0].categoria = 'singularidade';
        expect(atualizarFusao(f, 900)).toBe(false);
    });

    it('item comum devolve false', () => { expect(atualizarFusao(dois(), 1)).toBe(false); });
});

describe('Fusão de Fusão e origens em comum', () => {
    const montar = (liberar) => {
        const f = fichaCom([vento([ef('mformas', 50)]), gelo([ef('mformas', 50)]), poder(3, 'Terceiro', [ef('mformas', 5)])]);
        criarFusao(f, { ids: ['1', '2'], nome: 'F1', agora: 800 });
        if (liberar) definirFusaoPerfeita(f, 800, true);
        return f;
    };

    it.each([false, true])('F1 (perfeita=%s) + C entra Imperfeita: 105 e 500, sem o 2500 gravado nem copiado', (liberada) => {
        const f = montar(liberada);
        expect(fundir(f, [800, 3]).ok).toBe(true);
        expect(achar(f, 900).efeitos.map(e => e.valor)).toEqual(['50', '50', '5']);
        expect(achar(f, 900).efeitos.map(e => e.origemFusao)).toEqual([1, 1, 2]);
        expect(multCom(f)).toBe(105);
        definirFusaoPerfeita(f, 900, true);
        expect(multCom(f)).toBe(500);
        expect(JSON.stringify(achar(f, 900).efeitos)).not.toContain('2500');
        expect(JSON.stringify(prepararItemEnsinado(achar(f, 900)))).not.toContain('2500');
        expect(atualizarFusao(f, 900)).toBe(true);
        expect(achar(f, 900).efeitos.map(e => e.valor)).toEqual(['50', '50', '5']);
        expect(achar(f, 800).fusao.perfeita).toBe(liberada);
    });

    it.each([['com a origem', [800, 1]], ['duas Fusões da mesma origem', [800, 810]]])('não funde itens sobrepostos: %s', (_n, ids) => {
        const f = montar(false);
        criarFusao(f, { ids: ['1', '3'], nome: 'F2', agora: 810 });
        expect(previaFusao(f, ids.map(String)).motivo).toContain('origem em comum');
        expect(fundir(f, ids).ok).toBe(false);
    });

    it('duas Fusões com origem em comum não ficam ligadas juntas', () => {
        const f = montar(false);
        criarFusao(f, { ids: ['1', '3'], nome: 'F2', agora: 810 });
        expect(conflitoDeFusao(f, achar(f, 800), achar(f, 810))).toBe(true);
        ligarPoderNoRascunho(f, 800);
        ligarPoderNoRascunho(f, 810);
        expect(f.poderes.filter(p => p.ativa).map(p => p.id)).toEqual([810]);
        ligarPoderNoRascunho(f, 2);
        expect(f.poderes.filter(p => p.ativa).map(p => p.id).sort((a, b) => a - b)).toEqual([2, 810]);
    });

    it('não fica ligada com a avó nem com a F1', () => {
        const f = montar(false);
        fundir(f, [800, 3]);
        for (const id of [1, 2, 3, 800]) expect(conflitoDeFusao(f, achar(f, id), achar(f, 900))).toBe(true);
        ligarPoderNoRascunho(f, 1);
        ligarPoderNoRascunho(f, 900);
        expect(f.poderes.filter(p => p.ativa).map(p => p.id)).toEqual([900]);
    });

    it('referência circular gravada à mão não trava', () => {
        const a = poder(1, 'A', [], { fusao: { origens: [{ id: '2', nome: 'B' }] } });
        const b = poder(2, 'B', [], { fusao: { origens: [{ id: '1', nome: 'A' }] } });
        expect(conflitoDeFusao(fichaCom([a, b]), a, b)).toBe(true);
    });
});

describe('ligar e desligar por ligarPoderNoRascunho', () => {
    const montar = () => {
        const f = fichaCom([vento([ef('mformas', 50)]), gelo([ef('mformas', 50)]), poder(3, 'Outro', [ef('mabs', 2)])]);
        fundir(f, [1, 2]);
        return f;
    };
    const ligados = (f) => f.poderes.filter(p => p.ativa).map(p => p.id).sort((a, b) => a - b);

    it('Fusão desliga as origens e não mexe no resto', () => {
        const f = montar();
        [1, 2, 3].forEach(id => ligarPoderNoRascunho(f, id));
        const r = ligarPoderNoRascunho(f, 900);
        expect(r.trocados.map(t => t.id).sort()).toEqual(['1', '2']);
        expect(ligados(f)).toEqual([3, 900]);
        expect(getPoderDiretoMultiplier(f)).toBe(200);
    });

    it('origem desliga a Fusão; as origens voltam a conviver; desligar não religa', () => {
        const f = montar();
        ligarPoderNoRascunho(f, 3);
        ligarPoderNoRascunho(f, 900);
        ligarPoderNoRascunho(f, 1);
        ligarPoderNoRascunho(f, 2);
        expect(ligados(f)).toEqual([1, 2, 3]);
        ligarPoderNoRascunho(f, 900);
        desligarPoderNoRascunho(f, 900);
        expect(ligados(f)).toEqual([3]);
    });

    it('grupos exclusivos continuam iguais', () => {
        const f = fichaCom([
            poder(1, 'A', [], { grupoExclusivo: 'Espíritos', ativa: true }), poder(2, 'B', [], { grupoExclusivo: 'espiritos' }),
            poder(3, 'C', [], { grupoExclusivo: 'Posturas', ativa: true }), poder(4, 'D', [], { ativa: true }),
        ]);
        expect(ligadosDoMesmoGrupo(f, f.poderes[1]).map(p => p.id)).toEqual([1]);
        expect(ligadosDoMesmoGrupo(f, f.poderes[3])).toEqual([]);
        ligarPoderNoRascunho(f, 2);
        expect(ligados(f)).toEqual([2, 3, 4]);
    });
});

describe('cópia para outra ficha e nomes', () => {
    const montar = (perfeita) => {
        const f = dois();
        fundir(f, [1, 2]);
        definirFusaoPerfeita(f, 900, perfeita);
        return f;
    };

    it.each([false, true])('vai Imperfeita e sem ids (origem perfeita=%s), sem mexer no original', (perfeita) => {
        const f = montar(perfeita);
        const antes = clone(achar(f, 900));
        const c = prepararItemEnsinado(achar(f, 900));
        expect(achar(f, 900)).toEqual(antes);
        expect(c.id).toBeUndefined();
        expect(c.fusao).toEqual({ origens: [{ nome: 'Espírito do Vento' }, { nome: 'Espírito do Gelo' }], perfeita: false });
        expect(c.efeitos).toEqual(antes.efeitos);
        expect(getPoderDiretoMultiplier(fichaCom([{ ...c, id: 5, ativa: true }]))).toBe(100);
    });

    it('oferta de Ensinar leva a Fusão Imperfeita', () => {
        const f = montar(true);
        const r = montarOferta({ professor: 'Heroi', tipo: TIPO_PODER, item: achar(f, 900), nivel: 1 });
        expect(r.ok).toBe(true);
        expect(JSON.stringify(r.oferta)).not.toContain('"perfeita":true');
    });

    it('fusao inválida sai; item comum e null não quebram', () => {
        expect(fusaoParaCopia({ fusao: 'lixo' })).toEqual({});
        expect(fusaoParaCopia({ nome: 'x' })).toEqual({ nome: 'x' });
        expect(fusaoParaCopia(null)).toBeNull();
    });

    it('renomear a origem atualiza o nome na Fusão e na cópia', () => {
        const f = montar(false);
        renomearNasReferencias(f, 'poder', 1, 'Brisa', 'Espírito do Vento');
        f.poderes[0].nome = 'Brisa';
        expect(achar(f, 900).fusao.origens.map(o => o.nome)).toEqual(['Brisa', 'Espírito do Gelo']);
        expect(prepararItemEnsinado(achar(f, 900)).fusao.origens[0].nome).toBe('Brisa');
    });

    it('renomear um item que não é origem não mexe', () => {
        const f = montar(false);
        renomearNasReferencias(f, 'tecnica', 1, 'Brisa', 'Espírito do Vento');
        renomearNasReferencias(f, 'poder', 55, 'Brisa', 'Outro');
        expect(achar(f, 900).fusao.origens[0].nome).toBe('Espírito do Vento');
    });
});
