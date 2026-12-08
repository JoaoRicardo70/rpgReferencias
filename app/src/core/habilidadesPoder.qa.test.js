import { describe, it, expect } from 'vitest';
import {
    normalizarDados, normalizarHabilidade, listarHabilidades, chaveDaHabilidade, motivoNaoPodeUsar, usarHabilidade,
    descreverLimites, rolarDados, habilidadeEhSecreta, recargaDaHabilidade, rotuloTipoHabilidade,
    LIMITE_NOME_HABILIDADE, LIMITE_DESCRICAO_HABILIDADE, LIMITE_EFEITO_MESA,
} from './habilidadesPoder';
import { passarTurnoDasRecargas, zerarRecargas } from './recargaPoder';
import { restaurarUsosPorCena, dispararEventoNaFicha, camposParaGravar } from './gatilhosAplicar';
import { descansarCompleto, FATOR_EXIBICAO_VITAIS } from './vitals';
import { listarGenjutsus, criarIlusao, ilusaoMantida, duraAteQuebrar, ORIGEM_PODER, ORIGEM_LIVRE } from './ilusoes';
import { apararCapacidade, montarItemConcedido } from './concessaoCapacidades';
import { calcularDiffFirebase, mesclarComRemoto } from './utils';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const hab = (extra = {}) => ({ id: 'h1', nome: 'Limbo', descricao: '', tipo: 'acao', ...extra });
const poder = (habs = [hab()], extra = {}) => ({ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: habs, ...extra });
const ficha = (poderes = [poder()], extra = {}) => ({
    vida: stat(1), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes, inventario: [], passivas: [], combate: {}, ...extra,
});

describe('normalizarDados / rolarDados', () => {
    it.each([['1d4', '1d4'], ['2D6+3', '2d6+3'], ['d20', '1d20'], [' 3 d 8 + 2 ', '3d8+2'], ['99d9999+99999', '99d9999+99999']])('aceita %s', (e, s) => {
        expect(normalizarDados(e)).toBe(s);
    });
    it.each(['', null, undefined, 'abc', '0d6', '1d1', '1d0', '100d6', '1d10000', '1d6-2', '1d6+', '<b>1d6</b>', 5, {}])('recusa %s', (e) => {
        expect(normalizarDados(e)).toBe('');
    });
    it('rola nos limites com rng injetado e soma o bonus', () => {
        expect(rolarDados('3d6+2', () => 0)).toEqual({ dados: '3d6+2', rolados: [1, 1, 1], total: 5 });
        expect(rolarDados('2d4', () => 0.999999)).toEqual({ dados: '2d4', rolados: [4, 4], total: 8 });
        expect(rolarDados('nada')).toBeNull();
        expect(rolarDados(undefined)).toBeNull();
    });
});

describe('normalizarHabilidade / listarHabilidades', () => {
    it('sem nome = null', () => {
        [null, undefined, {}, { nome: '   ' }].forEach(b => expect(normalizarHabilidade(b)).toBeNull());
    });
    it('minima: gera id, tipo padrao, sem chaves opcionais nem undefined', () => {
        const h = normalizarHabilidade({ nome: '  Limbo ', tipo: 'inventado', dados: 'x', usosMax: '0', recargaTurnos: -2, efeitoMesa: '  ', secreta: 'sim', semPoderLigado: 1, genjutsu: null });
        expect(Object.keys(h).sort()).toEqual(['descricao', 'id', 'nome', 'tipo']);
        expect(h.nome).toBe('Limbo');
        expect(h.tipo).toBe('acao');
        expect(h.id).toMatch(/^hb_/);
        expect(normalizarHabilidade({ nome: 'A' }).id).not.toBe(normalizarHabilidade({ nome: 'A' }).id);
    });
    it('completa: limites de texto, usos e recarga limitados a 99, custo unico vira objeto', () => {
        const h = normalizarHabilidade({
            id: 'x', nome: 'n'.repeat(200), descricao: 'd'.repeat(5000), tipo: 'reacao', dados: 'd6', efeitoMesa: 'e'.repeat(900),
            usosMax: '500', usosPor: 'cena', recargaTurnos: '500', semPoderLigado: true, secreta: true,
            custo: { valor: '3,5', modo: 'fixo', energia: 'mana' }, genjutsu: { rank: 99, sentidos: ['visao'] },
        });
        expect(h.nome).toHaveLength(LIMITE_NOME_HABILIDADE);
        expect(h.descricao).toHaveLength(LIMITE_DESCRICAO_HABILIDADE);
        expect(h.efeitoMesa).toHaveLength(LIMITE_EFEITO_MESA);
        expect(h).toMatchObject({ id: 'x', tipo: 'reacao', dados: '1d6', usosMax: 99, usosPor: 'cena', recargaTurnos: 99, semPoderLigado: true, secreta: true, custo: { valor: 3.5, modo: 'fixo', energia: 'mana' } });
        expect(h.genjutsu.rank).toBe(10);
        expect(JSON.stringify(h)).not.toContain('undefined');
    });
    it('lista aceita array, mapa do servidor e ignora lixo', () => {
        expect(listarHabilidades(null)).toEqual([]);
        expect(listarHabilidades({ habilidades: 'texto' })).toEqual([]);
        expect(listarHabilidades({ habilidades: [null, { id: 'a' }, { nome: 'sem id' }, hab()] })).toHaveLength(1);
        expect(listarHabilidades({ habilidades: { 0: hab(), 3: hab({ id: 'h2' }) } }).map(h => h.id)).toEqual(['h1', 'h2']);
    });
    it('chave nao tem caracteres proibidos no servidor', () => {
        expect(chaveDaHabilidade('p.1#', '$a[b]/c')).not.toMatch(/[.#$[\]/]/);
    });
    it('rotulo de tipo desconhecido cai em Acao', () => {
        expect(rotuloTipoHabilidade('zzz')).toBe('Ação');
    });
});

describe('motivoNaoPodeUsar / usarHabilidade', () => {
    it('passiva, Poder desligado e dispensa de ativacao', () => {
        const f = ficha([poder([hab()], { ativa: false })]);
        const p = f.poderes[0];
        expect(motivoNaoPodeUsar(f, p, hab({ tipo: 'passiva' }))).toMatch(/passiva/);
        expect(motivoNaoPodeUsar(f, p, hab())).toBe('Ative "Olho Rubro" primeiro.');
        expect(motivoNaoPodeUsar(f, p, hab({ semPoderLigado: true }))).toBe('');
        expect(motivoNaoPodeUsar(f, p, null)).toMatch(/não encontrada/);
        expect(motivoNaoPodeUsar(null, p, hab())).toMatch(/não encontrada/);
    });
    it('poder ou habilidade inexistente nao muda a ficha', () => {
        const f = ficha();
        const antes = JSON.stringify(f);
        expect(usarHabilidade(f, 999, 'h1').ok).toBe(false);
        expect(usarHabilidade(f, 7, 'zzz').ok).toBe(false);
        expect(usarHabilidade(null, 7, 'h1').ok).toBe(false);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('sem limites: usa sempre e nao cria contadores', () => {
        const f = ficha();
        expect(usarHabilidade(f, '7', 'h1').ok).toBe(true);
        expect(usarHabilidade(f, 7, 'h1').ok).toBe(true);
        expect(f.combate).toEqual({});
    });
    it('paga o custo, gasta o uso e comeca a recarga fora do Poder', () => {
        const h = hab({ custo: { valor: 10, modo: 'fixo', energia: 'mana' }, usosMax: 2, usosPor: 'descanso', recargaTurnos: 2 });
        const f = ficha([poder([h])]);
        const poderAntes = JSON.stringify(f.poderes[0]);
        const r = usarHabilidade(f, 7, 'h1', { cenaId: 'c1' });
        expect(r.ok).toBe(true);
        expect(r.textoCusto).toContain('mana');
        expect(r.gastos).toEqual([{ key: 'mana', valor: 10 * F }]);
        expect(f.mana.atual).toBe(90 * F);
        expect(f.combate.usosPoderes.hab_7_h1).toEqual({ n: 1, cena: 'c1' });
        expect(f.combate.recargasHab).toEqual({ hab_7_h1: 2 });
        expect(JSON.stringify(f.poderes[0])).toBe(poderAntes);
        const seg = usarHabilidade(f, 7, 'h1');
        expect(seg.ok).toBe(false);
        expect(seg.motivo).toBe('Em recarga: faltam 2 turnos.');
        expect(f.mana.atual).toBe(90 * F);
    });
    it('custo multiplo e tudo ou nada; falta de energia nao gasta uso nem recarga', () => {
        const h = hab({ custo: [{ valor: 10, modo: 'fixo', energia: 'mana' }, { valor: 500, modo: 'fixo', energia: 'aura' }], usosMax: 1, recargaTurnos: 3 });
        const f = ficha([poder([h])]);
        const antes = JSON.stringify(f);
        const r = usarHabilidade(f, 7, 'h1');
        expect(r).toMatchObject({ ok: false, motivo: 'Sem aura para o custo.' });
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('motivoNaoPodeUsar nao desconta energia ao simular', () => {
        const f = ficha([poder([hab({ custo: { valor: 10, modo: 'fixo', energia: 'mana' } })])]);
        expect(motivoNaoPodeUsar(f, f.poderes[0], f.poderes[0].habilidades[0])).toBe('');
        expect(f.mana.atual).toBe(100 * F);
    });
    it('usos por cena voltam em outra cena; por descanso nao', () => {
        const f = ficha([poder([hab({ usosMax: 1, usosPor: 'cena' }), hab({ id: 'h2', usosMax: 1, usosPor: 'descanso' })])]);
        usarHabilidade(f, 7, 'h1', { cenaId: 'a' });
        usarHabilidade(f, 7, 'h2', { cenaId: 'a' });
        expect(usarHabilidade(f, 7, 'h1', { cenaId: 'a' }).motivo).toBe('Sem usos: voltam ao trocar de cena ou descansar.');
        expect(usarHabilidade(f, 7, 'h2', { cenaId: 'b' }).motivo).toBe('Sem usos: voltam ao descansar.');
        expect(usarHabilidade(f, 7, 'h1', { cenaId: 'b' }).ok).toBe(true);
    });
    it('contadores sao independentes por Poder, mesmo com o mesmo id de habilidade', () => {
        const f = ficha([poder([hab({ usosMax: 1 })]), poder([hab({ usosMax: 1 })], { id: 8, nome: 'Infinito', categoria: 'infinity' })]);
        expect(usarHabilidade(f, 7, 'h1').ok).toBe(true);
        expect(usarHabilidade(f, 8, 'h1').ok).toBe(true);
    });
});

describe('secreta / selos', () => {
    it('secreta explicita ou Genjutsu', () => {
        expect(habilidadeEhSecreta(hab())).toBe(false);
        expect(habilidadeEhSecreta(hab({ secreta: true }))).toBe(true);
        expect(habilidadeEhSecreta(hab({ genjutsu: { rank: 2, sentidos: ['visao'] } }))).toBe(true);
        expect(habilidadeEhSecreta(null)).toBe(false);
    });
    it('selos mostram dado, custo, usos, recarga, genjutsu e dispensa de ativacao', () => {
        const h = hab({ tipo: 'reacao', dados: '1d4', custo: { valor: 5, modo: 'percMax', energia: 'chakra' }, usosMax: 2, usosPor: 'cena', recargaTurnos: 1, semPoderLigado: true, genjutsu: { rank: 3, sentidos: [] } });
        const f = ficha([poder([h])]);
        expect(descreverLimites(f, f.poderes[0], h, 'x')).toEqual(['Reação', '🎲 1d4', '🔋 5% de chakra', '2/2 usos (por cena)', '⏳ recarga de 1 turno', '🌀 Genjutsu Rank 3', 'sem precisar ativar']);
        f.combate.recargasHab = { hab_7_h1: 1 };
        expect(descreverLimites(f, f.poderes[0], h, 'x')).toContain('⏳ recarga 1');
        expect(motivoNaoPodeUsar(f, f.poderes[0], h)).toBe('Em recarga: falta 1 turno.');
    });
});

describe('recarga no turno, descanso e fim de combate', () => {
    it('cai 1 por turno e o mapa esvaziado permanece como {}', () => {
        const f = ficha();
        f.combate.recargasHab = { a: 2, b: 1, lixo: 'abc' };
        passarTurnoDasRecargas(f);
        expect(f.combate.recargasHab).toEqual({ a: 1 });
        passarTurnoDasRecargas(f);
        expect(f.combate.recargasHab).toEqual({});
        expect(passarTurnoDasRecargas(f)).toBe(0);
    });
    it('o mapa {} gera a limpeza no diff e a fusao nao ressuscita a recarga', () => {
        const base = { combate: { recargasHab: { a: 1 } } };
        expect(calcularDiffFirebase(base, { combate: { recargasHab: {} } })).toEqual({ 'combate/recargasHab/a': null });
        const fundida = mesclarComRemoto(base, structuredClone(base), { combate: {} });
        expect(fundida.combate.recargasHab?.a).toBeUndefined();
    });
    it('zerarRecargas e descansarCompleto limpam recargas e usos', () => {
        const f = ficha();
        f.combate.recargasHab = { a: 5 };
        zerarRecargas(f);
        expect('recargasHab' in f.combate).toBe(false);
        f.combate = { recargasHab: { a: 5 }, usosPoderes: { hab_7_h1: { n: 1, cena: 'default' } } };
        descansarCompleto(f);
        expect(f.combate.recargasHab).toBeUndefined();
        expect(f.combate.usosPoderes).toBeUndefined();
    });
    it('fim de combate devolve so os usos "por cena" (inclusive de Poder desligado)', () => {
        const f = ficha([poder([hab({ usosMax: 1, usosPor: 'cena', semPoderLigado: true }), hab({ id: 'h2', usosMax: 1, usosPor: 'descanso', semPoderLigado: true })], { ativa: false }), null]);
        usarHabilidade(f, 7, 'h1');
        usarHabilidade(f, 7, 'h2');
        expect(restaurarUsosPorCena(f)).toBe(true);
        expect(Object.keys(f.combate.usosPoderes)).toEqual(['hab_7_h2']);
    });
    it('evento fimDeLuta marca o caminho e grava null quando o mapa some', () => {
        const f = ficha([poder([hab({ usosMax: 1, usosPor: 'cena' })])]);
        usarHabilidade(f, 7, 'h1');
        const r = dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { nome: 'Aria' });
        expect(r.caminhos).toContain('combate/usosPoderes');
        expect(camposParaGravar(f, ['combate/usosPoderes'])).toEqual({ 'combate/usosPoderes': null });
    });
});

describe('Genjutsu de Habilidade nas ilusoes', () => {
    const G = { rank: 4, sentidos: ['visao'] };
    const base = (ativa) => ficha([poder([hab({ genjutsu: G }), hab({ id: 'h2', nome: 'Eco', genjutsu: G, semPoderLigado: true }), hab({ id: 'h3', nome: 'Comum' })], { ativa, maestria: 60 })]);

    it('lista so as habilidades Genjutsu, com origem e estado ligado', () => {
        const lista = listarGenjutsus(base(false));
        expect(lista.map(g => [g.chave, g.origem, g.ligado, g.nome])).toEqual([
            ['h:7:h1', ORIGEM_PODER, false, 'Olho Rubro › Limbo'],
            ['h:7:h2', ORIGEM_LIVRE, true, 'Olho Rubro › Eco'],
        ]);
        expect(lista[0].maestria).toBe(60);
    });
    it('aceita habilidades em formato de mapa', () => {
        const f = ficha([{ ...poder(), habilidades: { 2: hab({ genjutsu: G }) } }]);
        expect(listarGenjutsus(f)).toHaveLength(1);
    });
    it('presa ao Poder dura so enquanto ligado; livre dura ate quebrarem', () => {
        const ligada = base(true);
        const [presa, livre] = listarGenjutsus(ligada);
        const criar = (g) => criarIlusao({ usuario: 'Aria', poder: g, poderUsuario: 100, alvos: [{ nome: 'Borin', ciente: false, poder: 100, deteccoes: [] }] });
        const a = criar(presa);
        const b = criar(livre);
        expect(b.origem).toBe(ORIGEM_LIVRE);
        expect(ilusaoMantida(a, ligada)).toBe(true);
        expect(ilusaoMantida(a, base(false))).toBe(false);
        expect(ilusaoMantida(b, base(false))).toBe(true);
        expect(ilusaoMantida(b, undefined)).toBe(false);
        expect(duraAteQuebrar(ORIGEM_PODER)).toBe(false);
        expect(duraAteQuebrar('tecnica')).toBe(true);
    });
});

describe('Dar / Ensinar com habilidades', () => {
    const item = () => poder([hab(), hab({ id: 'h2', nome: 'Eco', secreta: true })], { categoria: 'habilidade' });
    it('deixa de fora so as escolhidas, sem mexer no original', () => {
        const original = item();
        expect(apararCapacidade(original, 'poder', { habilidadesFora: ['h1'] }).habilidades.map(h => h.id)).toEqual(['h2']);
        expect(original.habilidades).toHaveLength(2);
        expect(apararCapacidade(original, 'poder', { habilidadesFora: [] }).habilidades).toHaveLength(2);
        expect(apararCapacidade(original, 'poder', { habilidadesFora: ['h1', 'h2'] }).habilidades).toEqual([]);
        expect(apararCapacidade({ ...original, habilidades: { 0: hab(), 1: hab({ id: 'h2' }) } }, 'poder', { habilidadesFora: ['h2'] }).habilidades.map(h => h.id)).toEqual(['h1']);
        expect('habilidades' in apararCapacidade({ id: 1, nome: 'x' }, 'poder', { habilidadesFora: ['h1'] })).toBe(false);
    });
    it('a copia entregue leva as habilidades e nenhum contador', () => {
        const dono = ficha([item()]);
        usarHabilidade(dono, 7, 'h1');
        const r = montarItemConcedido({ item: dono.poderes[0], tipo: 'poder', dono: 'Aria', fichaDono: dono, ficha: ficha([]), nivel: 50, cenario: {}, id: 123, excecaoConfirmada: false });
        expect(r.ok).toBe(true);
        expect(r.item.id).toBe(123);
        expect(r.item.habilidades).toEqual(item().habilidades);
    });
});
