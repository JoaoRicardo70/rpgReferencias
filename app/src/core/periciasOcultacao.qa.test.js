import { describe, it, expect, vi, afterEach } from 'vitest';
import { nivelDeProficiencia, preparoDoTeste } from './testesFicha';
import { montarContextoDeCombate, normalizarEscopo, passaQuando, normalizarQuando, valoresDeEfeitos } from './efeitosCondicionais';
import { desvantagemParaDetectar } from './deteccao';
import { fixarTestesResistidos, resolverEstadosNoAlvo } from './estadosGolpe';
import { separarEnergias, detalheDaEnergia, veEnergiaEscondida } from './energiaEscondida';
import { montarTextoIdentificacao } from './identificacao';
import { dificuldadeDoDesvio, tentarDesviar } from './desviarProjetil';
import { resolverPedido } from './escolhaDefesa';

afterEach(() => vi.restoreAllMocks());

const ef = (atributo, valor, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const passiva = (...efeitos) => ({ passivas: [{ nome: 'P', efeitos }] });
const ficha = (efeitos = [], extra = {}) => ({ poderes: [], inventario: [], passivas: [{ nome: 'P', efeitos }], ...extra });
const arco = { inventario: [{ id: 'a', tipo: 'arma', armaTipo: 'arco', equipado: true }] };

describe('nivelDeProficiencia / preparoDoTeste (expertise)', () => {
    it.each([['teste:furtividade'], ['teste:destreza'], ['teste'], ['']])('escopo "%s" vale em furtividade', (escopo) => {
        expect(nivelDeProficiencia(ficha([ef('expertise', 2, { escopo })]), 'furtividade')).toBe(2);
    });
    it('sem o campo escopo tambem vale', () => {
        expect(nivelDeProficiencia(ficha([ef('expertise', 1)]), 'furtividade')).toBe(1);
    });
    it('teste:<pericia> nao vaza para outra pericia; teste:<atributo> nao vaza para outro atributo', () => {
        expect(nivelDeProficiencia(ficha([ef('expertise', 2, { escopo: 'teste:furtividade' })]), 'acrobacia')).toBe(0);
        expect(nivelDeProficiencia(ficha([ef('expertise', 2, { escopo: 'teste:destreza' })]), 'percepcao')).toBe(0);
    });
    it.each([[1, 1], [2, 2], [7, 2], [-1, 0], [0, 0], [1.9, 1], ['2', 2], ['abc', 0]])('valor %o vira nivel %i', (valor, nivel) => {
        expect(nivelDeProficiencia(ficha([ef('expertise', valor)]), 'furtividade')).toBe(nivel);
    });
    it('vale o maior entre o marcado e o efeito (nao soma)', () => {
        expect(nivelDeProficiencia(ficha([ef('expertise', 1)], { proficiencias: { furtividade: 2 } }), 'furtividade')).toBe(2);
        expect(nivelDeProficiencia(ficha([ef('expertise', 2)], { proficiencias: { furtividade: 1 } }), 'furtividade')).toBe(2);
        expect(nivelDeProficiencia(ficha([ef('expertise', 1), ef('expertise', 1)]), 'furtividade')).toBe(1);
        expect(nivelDeProficiencia(ficha([ef('expertise', -5)], { proficiencias: { furtividade: 1 } }), 'furtividade')).toBe(1);
    });
    it('efeito de Poder desligado nao vale; ligado vale', () => {
        const poder = (ativa) => ({ poderes: [{ id: 'p', nome: 'X', ativa, efeitos: [ef('expertise', 2)] }] });
        expect(nivelDeProficiencia(poder(false), 'furtividade')).toBe(0);
        expect(nivelDeProficiencia(poder(true), 'furtividade')).toBe(2);
    });
    it('ficha nula e teste inexistente', () => {
        expect(nivelDeProficiencia(null, 'furtividade')).toBe(0);
        expect(nivelDeProficiencia(ficha([ef('expertise', 2)]), 'nao_existe')).toBe(0);
    });
    it('preparoDoTeste multiplica o nivel pelo bonus de proficiencia', () => {
        const f = ficha([ef('expertise', 2, { escopo: 'teste:furtividade' })], { proficienciaBase: 3 });
        expect(preparoDoTeste(f, 'furtividade').prof).toBe(6);
        expect(preparoDoTeste(f, 'acrobacia').prof).toBe(0);
    });
});

describe('normalizarEscopo para expertise', () => {
    it.each([['', ''], ['tudo', ''], ['Teste', 'teste'], ['teste:Furtividade', 'teste:furtividade'], ['teste:', 'teste'], ['ataque', null], ['lixo', null]])('%o -> %o', (entrada, saida) => {
        expect(normalizarEscopo(entrada, 'expertise')).toBe(saida);
    });
});

describe('deteccao e teste resistido', () => {
    const zetsu = ficha([ef('dificil_de_detectar', 1)]);
    it('so Percepcao; maior valor; limite 10; sem efeito 0', () => {
        expect(desvantagemParaDetectar(zetsu, 'percepcao')).toBe(1);
        expect(desvantagemParaDetectar(zetsu)).toBe(1);
        expect(desvantagemParaDetectar(zetsu, 'intuicao')).toBe(0);
        expect(desvantagemParaDetectar(ficha([ef('dificil_de_detectar', 2), ef('dificil_de_detectar', 3)]), 'percepcao')).toBe(3);
        expect(desvantagemParaDetectar(ficha([ef('dificil_de_detectar', 99)]), 'percepcao')).toBe(10);
        expect(desvantagemParaDetectar(ficha([ef('dificil_de_detectar', -2)]), 'percepcao')).toBe(0);
        expect(desvantagemParaDetectar(null)).toBe(0);
    });
    it('fixarTestesResistidos marca desvDetectar so quando quem resiste usa Percepcao', () => {
        const estados = [
            { id: 'surpreso', stacks: 1, teste: { atributo: 'percepcao', contra: 'furtividade' } },
            { id: 'lento', stacks: 1, teste: { atributo: 'destreza', contra: 'furtividade' } },
            { id: 'sangrando', stacks: 1, teste: { atributo: 'percepcao', cd: 10 } },
        ];
        const r = fixarTestesResistidos(estados, zetsu, () => 10);
        expect(r[0].teste.desvDetectar).toBe(1);
        expect('desvDetectar' in r[1].teste).toBe(false);
        expect('desvDetectar' in r[2].teste).toBe(false);
        expect('desvDetectar' in fixarTestesResistidos(estados, ficha([]), () => 10)[0].teste).toBe(false);
    });
    it('quem resiste com Percepcao fica com o MENOR dos dois dados', () => {
        const [estado] = fixarTestesResistidos([{ id: 'surpreso', stacks: 1, teste: { atributo: 'percepcao', contra: 'furtividade' } }], zetsu, () => 10);
        const dados = [18, 2];
        const r = resolverEstadosNoAlvo([estado], ficha([]), { rolar: () => dados.shift() });
        expect(r.aplicados.map(a => a.id)).toEqual(['surpreso']);
        expect(dados).toEqual([]);
        const [semDesv] = fixarTestesResistidos([{ id: 'surpreso', stacks: 1, teste: { atributo: 'percepcao', contra: 'furtividade' } }], ficha([]), () => 10);
        const um = [18, 2];
        expect(resolverEstadosNoAlvo([semDesv], ficha([]), { rolar: () => um.shift() }).resistidos).toHaveLength(1);
        expect(um).toEqual([2]);
    });
});

describe('energia escondida (core)', () => {
    const escondeAura = ficha([ef('esconder_aura', 1)]);
    it('separa so a energia escondida; sem efeito nada muda', () => {
        expect(separarEnergias(escondeAura, ['mana', 'aura'])).toEqual({ visiveis: ['mana'], escondidas: ['aura'] });
        expect(separarEnergias(ficha([]), ['mana', 'aura'])).toEqual({ visiveis: ['mana', 'aura'], escondidas: [] });
        expect(separarEnergias(null, ['aura'])).toEqual({ visiveis: ['aura'], escondidas: [] });
        expect(separarEnergias(escondeAura, undefined)).toEqual({ visiveis: [], escondidas: [] });
    });
    it('detalheDaEnergia e veEnergiaEscondida', () => {
        expect(detalheDaEnergia([], 'x')).toEqual({ detalheEnergia: 'x' });
        expect(detalheDaEnergia(['aura'], 'x')).toEqual({ detalheEnergia: '', detalheEnergiaOculta: 'x' });
        expect(detalheDaEnergia(['aura'], undefined).detalheEnergiaOculta).toBe('');
        expect(veEnergiaEscondida(ficha([ef('ver_energia_escondida', 1)]))).toBe(true);
        expect(veEnergiaEscondida(escondeAura)).toBe(false);
        expect(veEnergiaEscondida(null)).toBe(false);
    });
    it('montarTextoIdentificacao sem escondidas: igual a antes', () => {
        const ids = { tipo: true, energia: true };
        expect(montarTextoIdentificacao('Vilao', 'Físico', [], ids)).toBe(montarTextoIdentificacao('Vilao', 'Físico', [], ids, []));
        expect(montarTextoIdentificacao('Vilao', 'Físico', [], ids)).toContain('ataque Físico · Energia'.split(' · ')[0]);
        expect(montarTextoIdentificacao('Vilao', 'Físico', [], ids)).toContain('sem Energia');
        expect(montarTextoIdentificacao('Vilao', 'Físico', [], {})).toBeNull();
        expect(montarTextoIdentificacao('Vilao', 'Físico', [], undefined)).toBeNull();
    });
    it('com escondidas: identifica a energia mesmo sem outro efeito e corrige Fisico para Energetico', () => {
        const t = montarTextoIdentificacao('Vilao', 'Físico', [], { tipo: false, energia: false }, ['aura']);
        expect(t).toContain('Energia: Aura (escondida)');
        expect(t).not.toContain('ataque');
        const t2 = montarTextoIdentificacao('Vilao', 'Físico', ['mana'], { tipo: true }, ['aura']);
        expect(t2).toContain('ataque Energético');
        expect(t2).toContain('Mana + Aura (escondida)');
        expect(montarTextoIdentificacao('Vilao', 'Elemental (Fogo)', [], { tipo: true }, ['aura'])).toContain('ataque Elemental (Fogo)');
    });
});

describe('desviar de projetil', () => {
    const sentido = (cd, extra = {}) => ficha([ef('desviar_projetil', cd)], extra);
    it('menor dificuldade; valores invalidos ignorados', () => {
        expect(dificuldadeDoDesvio(ficha([ef('desviar_projetil', 18), ef('desviar_projetil', 12), ef('desviar_projetil', 0), ef('desviar_projetil', -4)]))).toBe(12);
        expect(dificuldadeDoDesvio(ficha([]))).toBe(0);
        expect(dificuldadeDoDesvio(null)).toBe(0);
    });
    it.each(['imobilizado', 'incapacitado'])('%s nao desvia', (id) => {
        expect(dificuldadeDoDesvio(sentido(5, { condicoes: [{ id, stacks: 1 }] }))).toBe(0);
        expect(tentarDesviar(sentido(5, { condicoes: [{ id, stacks: 1 }] }), arco, { rolar: () => 20 })).toBeNull();
    });
    it('so golpe a distancia; empate passa', () => {
        expect(tentarDesviar(sentido(10), { inventario: [] }, { rolar: () => 20 })).toBeNull();
        expect(tentarDesviar(sentido(10), null, { rolar: () => 20 })).toBeNull();
        expect(tentarDesviar(sentido(10), arco, { rolar: () => 10 })).toBe(true);
        expect(tentarDesviar(sentido(10), arco, { rolar: () => 9 })).toBe(false);
        expect(tentarDesviar(ficha([]), arco, { rolar: () => 20 })).toBeNull();
    });

    const pendente = (extra = {}) => ({ acertoTotal: 30, poderAtacante: null, alvos: [{ nome: 'Heroi', escolher: true, automatico: {} }], ...extra });
    const resolver = (p, escolha, def) => resolverPedido(p, { Heroi: { escolha } }, () => ({ defesa: 10, poderAlvo: null, ...def })).itens[0];
    it('atingido e desviou: acertou false, desviou true', () => {
        expect(resolver(pendente(), 'evasiva', { desviar: () => true })).toMatchObject({ acertou: false, desviou: true });
    });
    it('falhou no teste ou nao ha o que rolar: segue atingido', () => {
        for (const d of [() => false, () => null, null]) {
            const i = resolver(pendente(), 'evasiva', { desviar: d });
            expect(i.acertou).toBe(true);
            expect('desviou' in i).toBe(false);
        }
    });
    it('golpe que ja errou nao rola o desvio', () => {
        const d = vi.fn(() => true);
        expect(resolver(pendente({ acertoTotal: 1 }), 'evasiva', { desviar: d }).acertou).toBe(false);
        expect(d).not.toHaveBeenCalled();
    });
    it('acerto automatico nao rola', () => {
        const d = vi.fn(() => true);
        const p = pendente({ alvos: [{ nome: 'Heroi', escolher: true, automatico: { evasiva: true } }] });
        expect(resolver(p, 'evasiva', { desviar: d }).acertou).toBe(true);
        expect(d).not.toHaveBeenCalled();
    });
    it('com Evasao: desviar limpa a evasao', () => {
        const i = resolver(pendente(), 'evasiva', { evasao: 50, desviar: () => true });
        expect(i).toMatchObject({ acertou: false, desviou: true });
        expect('evasao' in i).toBe(false);
        expect(resolver(pendente(), 'evasiva', { evasao: 50, desviar: () => false }).evasao).toBe(50);
    });
    it('bloqueio parcial: desviar limpa bloqueado e evasao', () => {
        const p = pendente({ acertoTotal: 5, seBloqueado: { dano: 50 } });
        expect(resolver(p, 'resistencia', { desviar: () => false })).toMatchObject({ acertou: true, evasao: 50 });
        const i = resolver(p, 'resistencia', { desviar: () => true });
        expect(i).toMatchObject({ acertou: false, desviou: true });
        expect('bloqueado' in i).toBe(false);
        expect('evasao' in i).toBe(false);
    });
});

describe('nao_me_movi', () => {
    const vale = (f) => passaQuando({ quando: 'nao_me_movi' }, montarContextoDeCombate(f));
    it('normaliza', () => expect(normalizarQuando('Nao_Me_Movi')).toBe('nao_me_movi'));
    it('so em combate e sem ter andado', () => {
        expect(vale({ iniciativa: 10 })).toBe(true);
        expect(vale({ iniciativa: 10, combate: { quadradosNoTurno: 0 } })).toBe(true);
        expect(vale({ iniciativa: 10, combate: { quadradosNoTurno: 1 } })).toBe(false);
        expect(vale({ iniciativa: 0 })).toBe(false);
        expect(vale(null)).toBe(false);
        expect(passaQuando({ quando: 'nao_me_movi' }, {})).toBe(false);
    });
});

describe('sneak_attack: decifrado e imune_sneak', () => {
    const vale = (atacante, alvo, vantagem) => passaQuando({ quando: 'sneak_attack' }, montarContextoDeCombate(atacante, alvo, '', vantagem === undefined ? null : { vantagemLiquida: vantagem }));
    const decifrado = { condicoes: [{ id: 'decifrado', stacks: 1 }] };
    const assassino = { bio: { classe: 'assassin' } };
    const imune = passiva(ef('imune_sneak', 1));
    it('decifrado dispensa a vantagem, mas nao vale com desvantagem nem fora de golpe', () => {
        expect(vale({}, decifrado, 0)).toBe(true);
        expect(vale({}, decifrado, 1)).toBe(true);
        expect(vale({}, decifrado, -1)).toBe(false);
        expect(vale({}, decifrado, undefined)).toBe(false);
        expect(vale({}, {}, 0)).toBe(false);
    });
    it('imune_sneak barra Assassino, vantagem e decifrado', () => {
        expect(vale(assassino, {}, 0)).toBe(true);
        expect(vale(assassino, imune, 0)).toBe(false);
        expect(vale({}, imune, 2)).toBe(false);
        expect(vale({}, { ...imune, ...decifrado }, 0)).toBe(false);
    });
    it('atacante dificil_de_detectar fura a imunidade', () => {
        const zetsu = passiva(ef('dificil_de_detectar', 1));
        expect(vale(zetsu, imune, 1)).toBe(true);
        expect(vale({ ...zetsu, ...assassino }, imune, 0)).toBe(true);
        expect(vale(zetsu, imune, 0)).toBe(false);
    });
    it('alvo vindo como { isPersonagem, ficha }', () => {
        expect(vale(assassino, { isPersonagem: true, ficha: imune, nome: 'Vilao' }, 0)).toBe(false);
    });
    it('efeitos com "quando" nao entram em recursao infinita', () => {
        const a = passiva(
            ef('dificil_de_detectar', 1, { quando: 'sneak_attack' }),
            ef('imune_sneak', 1, { quando: 'sneak_attack' }),
            ef('expertise', 2, { quando: 'sneak_attack' }),
            ef('esconder_aura', 1, { quando: 'sneak_attack' }),
            ef('desviar_projetil', 10, { quando: 'sneak_attack' }),
        );
        const b = passiva(ef('imune_sneak', 1, { quando: 'sneak_attack' }), ef('imune_sneak', 1, { quando: 'nao_me_movi' }), ef('dificil_de_detectar', 1, { quando: 'alvo_com_estado:decifrado' }));
        expect(() => {
            vale(a, b, 1);
            vale(b, a, 1);
            nivelDeProficiencia(a, 'furtividade');
            separarEnergias(a, ['aura']);
            dificuldadeDoDesvio(a);
            desvantagemParaDetectar(a);
            valoresDeEfeitos(a, 'imune_sneak', { contexto: montarContextoDeCombate(a, b, '', { vantagemLiquida: 1 }) });
        }).not.toThrow();
        expect(vale(a, b, 1)).toBe(true);
    });
});
