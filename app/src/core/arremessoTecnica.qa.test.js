import { describe, it, expect, vi } from 'vitest';
import {
    limitarImpacto, atendeRequisito, motivoDeNaoPerceber, podeDescreverTentativa, resolverTesteDeArremesso, trajetoriaAutomatica,
} from './arremessoAutomatico';
import { normalizarTecnica, descreverRequisito, maiorEmpurrao, DIFICULDADE_DE_TECNICA, DIFICULDADE_MAXIMA } from './empurrao';
import { normalizarHabilidade } from './habilidadesPoder';
import { rascunhoVazio, rascunhoDoPoder, completarRascunho } from './rascunhoPoder';

const ficha = (extra = {}) => ({ forca: { base: 1000000 }, constituicao: { base: 1000000 }, combate: {}, ...extra });
const com = (...ids) => ficha({ condicoes: ids.map(id => ({ id, stacks: 1 })) });
const dados = (...v) => { const fila = [...v]; return vi.fn(() => fila.shift()); };

describe('limitarImpacto', () => {
    it.each([
        [50, 0, 10], [50, 20, 10], [50, 30, 15], [50, 40, 20], [50, 60, 30], [80, 100, 30], [5, 100, 5], [0, 50, 0],
        [-4, 50, 0], ['abc', 50, 0], [20, undefined, 10], [17.77, 100, 17.8], [50, 25, 12.5],
    ])('impacto %s, golpe %s -> %s', (i, g, esperado) => expect(limitarImpacto(i, g)).toBe(esperado));
});

describe('normalizarTecnica / descreverRequisito', () => {
    it.each([[null], [undefined], ['x'], [{}], [{ puxa: false, atq: '', def: 'xyz', dif: '', req: null }]])('%j = tudo padrão (null)', (t) => expect(normalizarTecnica(t)).toBeNull());
    it('mantém só o que foi preenchido', () => {
        expect(normalizarTecnica({ puxa: true, atq: 'destreza', def: 'sabedoria', dif: '5', lixo: 1 })).toEqual({ puxa: true, atq: 'destreza', def: 'sabedoria', dif: 5 });
    });
    it('dificuldade: 0 é um valor; limites e fração', () => {
        expect(normalizarTecnica({ dif: 0 })).toEqual({ dif: 0 });
        expect(normalizarTecnica({ dif: -3 })).toEqual({ dif: 0 });
        expect(normalizarTecnica({ dif: 999 })).toEqual({ dif: DIFICULDADE_MAXIMA });
        expect(normalizarTecnica({ dif: 2.9 })).toEqual({ dif: 2 });
        expect(normalizarTecnica({ dif: 'abc' })).toBeNull();
    });
    it('requisitos válidos', () => {
        expect(normalizarTecnica({ req: { tipo: 'dominio', nome: ' Gelo ', valor: '' } }).req).toEqual({ tipo: 'dominio', nome: 'Gelo', valor: 1 });
        expect(normalizarTecnica({ req: { tipo: 'atributo', nome: 'forca', valor: '50' } }).req).toEqual({ tipo: 'atributo', nome: 'forca', valor: 50 });
        expect(normalizarTecnica({ req: { tipo: 'tecnica', nome: 'x'.repeat(100), valor: 4 } }).req).toEqual({ tipo: 'tecnica', nome: 'x'.repeat(60) });
    });
    it.each([
        [{ tipo: 'atributo', nome: 'forca', valor: '' }], [{ tipo: 'atributo', nome: 'sorte', valor: 5 }], [{ tipo: 'dominio', nome: '  ' }], [{ tipo: 'tecnica', nome: '' }], [{ tipo: 'outro', nome: 'a' }],
    ])('requisito incompleto %j é descartado', (req) => expect(normalizarTecnica({ req })).toBeNull());
    it('descreve', () => {
        expect(descreverRequisito(null)).toBe('');
        expect(descreverRequisito({ tipo: 'dominio', nome: 'Gelo', valor: 3 })).toBe('Domínio em Gelo 3+');
        expect(descreverRequisito({ tipo: 'atributo', nome: 'energiaEsp', valor: 10 })).toBe('Energia Esp. 10+');
        expect(descreverRequisito({ tipo: 'tecnica', nome: 'Âncora' })).toBe('Âncora');
    });
    it('maiorEmpurrao leva a técnica da fonte vencedora', () => {
        const r = maiorEmpurrao([{ nome: 'A', empurrao: 2, arremesso: { puxa: true } }, { nome: 'B', empurrao: 5, arremesso: { dif: 1 } }]);
        expect(r).toEqual({ casas: 5, nome: 'B', tecnica: { dif: 1 } });
    });
});

describe('atendeRequisito', () => {
    it('sem requisito sempre atende', () => expect(atendeRequisito(undefined, null)).toBe(true));
    it('domínio por nível mínimo', () => {
        const f = ficha({ dominios: { Gelo: { nivel: 3 } } });
        expect(atendeRequisito(f, { tipo: 'dominio', nome: 'gelo', valor: 3 })).toBe(true);
        expect(atendeRequisito(f, { tipo: 'dominio', nome: 'Gelo', valor: 4 })).toBe(false);
        expect(atendeRequisito(ficha(), { tipo: 'dominio', nome: 'Gelo', valor: 1 })).toBe(false);
    });
    it('atributo mínimo (valor base)', () => {
        expect(atendeRequisito(ficha(), { tipo: 'atributo', nome: 'forca', valor: 1000000 })).toBe(true);
        expect(atendeRequisito(ficha(), { tipo: 'atributo', nome: 'forca', valor: 1000001 })).toBe(false);
    });
    it.each([
        ['poderes', { poderes: [{ nome: 'Âncora de Ferro' }] }],
        ['habilidades dentro do Poder', { poderes: [{ nome: 'Arsenal', habilidades: [{ nome: 'ANCORA rápida' }] }] }],
        ['passivas', { passivas: [{ nome: 'Ancora' }] }],
        ['ataques elementais', { ataquesElementais: [{ nome: 'Grande âncora' }] }],
        ['lista vinda do Firebase como objeto', { poderes: { a: { nome: 'Ancora' } } }],
    ])('técnica em %s, variantes e acentos valem', (_, extra) => expect(atendeRequisito(ficha(extra), { tipo: 'tecnica', nome: 'Âncora' })).toBe(true));
    it('sem a técnica, ou sem ficha: não atende', () => {
        expect(atendeRequisito(ficha({ poderes: [{ nome: 'Voo' }, null, {}] }), { tipo: 'tecnica', nome: 'Âncora' })).toBe(false);
        expect(atendeRequisito(undefined, { tipo: 'tecnica', nome: 'Âncora' })).toBe(false);
    });
});

describe('motivoDeNaoPerceber', () => {
    it.each([
        [ficha(), com('surpreso'), 'Surpreso'], [ficha(), com('cego'), 'Cego'], [ficha(), com('cegosurdo'), 'Cego'],
        [com('invisivel'), ficha(), 'Atacante invisível'], [com('escondido'), ficha(), 'Atacante escondido'], [ficha(), ficha(), ''], [undefined, ficha(), ''],
    ])('caso %#', (a, d, esperado) => expect(motivoDeNaoPerceber(a, d)).toBe(esperado));
});

describe('podeDescreverTentativa', () => {
    const base = { fichaAtacante: ficha(), fichaAlvo: ficha() };
    it('caso fácil: só se o Mestre oferece sempre', () => {
        expect(podeDescreverTentativa(base)).toBe(false);
        expect(podeDescreverTentativa(base, { sempre: true })).toBe(true);
    });
    it('atacante somando 5 ou mais é difícil; 4 não', () => {
        expect(podeDescreverTentativa({ ...base, tecnica: { dif: 4 } })).toBe(false);
        expect(podeDescreverTentativa({ ...base, tecnica: { dif: 5 } })).toBe(true);
    });
    it('falha automática por Poder ou requisito: pode descrever', () => {
        expect(podeDescreverTentativa({ ...base, vantagem: 2 })).toBe(true);
        expect(podeDescreverTentativa({ ...base, tecnica: { req: { tipo: 'tecnica', nome: 'Âncora' } } })).toBe(true);
    });
    it.each([['paralisado'], ['inconsciente'], ['surpreso'], ['cego']])('%s: não descreve, nem com "sempre"', (id) => {
        expect(podeDescreverTentativa({ ...base, fichaAlvo: com(id), vantagem: 2 }, { sempre: true })).toBe(false);
    });
    it('atacante invisível: não descreve', () => {
        expect(podeDescreverTentativa({ ...base, fichaAtacante: com('invisivel') }, { sempre: true })).toBe(false);
    });
});

describe('resolverTesteDeArremesso: técnica', () => {
    const atq = ficha({ destreza: { base: 8000000 } });
    const def = ficha({ sabedoria: { base: 3000000 } });
    it('usa os atributos e a dificuldade da técnica', () => {
        const r = resolverTesteDeArremesso({ fichaAtacante: atq, fichaAlvo: def, tecnica: { atq: 'destreza', def: 'sabedoria', dif: 2 }, rolar: dados(1, 20) });
        expect(r.atacante).toEqual({ dado: 1, mod: 82, total: 83, atributo: 'Destreza' });
        expect(r.alvo).toEqual({ dado: 20, mod: 30, total: 50, atributo: 'Sabedoria' });
    });
    it('golpe de técnica soma a dificuldade padrão; dif 0 explícito vale 0; golpe comum 0', () => {
        const mod = (extra) => resolverTesteDeArremesso({ fichaAtacante: ficha(), fichaAlvo: ficha(), rolar: dados(1, 1), ...extra }).atacante.mod;
        expect(mod({ deTecnica: true })).toBe(10 + DIFICULDADE_DE_TECNICA);
        expect(mod({ deTecnica: true, tecnica: { dif: 0 } })).toBe(10);
        expect(mod({})).toBe(10);
    });
    it('requisito não atendido: falha sem rolar', () => {
        const rolar = dados();
        const r = resolverTesteDeArremesso({ fichaAlvo: ficha(), tecnica: { req: { tipo: 'dominio', nome: 'Gelo', valor: 2 } }, rolar });
        expect(r).toEqual({ resistiu: false, automatico: 'Sem Domínio em Gelo 2+ para resistir', desvantagem: false });
        expect(rolar).not.toHaveBeenCalled();
    });
});

describe('resolverTesteDeArremesso: ajuda', () => {
    const base = { fichaAtacante: ficha(), fichaAlvo: ficha() };
    it('sucesso: segura sem rolar', () => {
        const rolar = dados();
        expect(resolverTesteDeArremesso({ ...base, ajuda: 'sucesso', rolar })).toEqual({ resistiu: true, automatico: null, desvantagem: false, ajuda: 'sucesso' });
        expect(rolar).not.toHaveBeenCalled();
    });
    it('vantagem: o maior de dois dados', () => {
        const r = resolverTesteDeArremesso({ ...base, ajuda: 'vantagem', rolar: dados(12, 3, 15) });
        expect(r).toMatchObject({ ajuda: 'vantagem', resistiu: true });
        expect(r.alvo).toMatchObject({ dado: 15, mod: 10 });
    });
    it('facilitar muito: vantagem e +10', () => {
        const r = resolverTesteDeArremesso({ ...base, ajuda: 'facil', rolar: dados(20, 3, 11) });
        expect(r.alvo).toMatchObject({ dado: 11, mod: 20, total: 31 });
        expect(r.resistiu).toBe(true);
    });
    it('abre um teste onde a falha seria automática, sem desvantagem', () => {
        const r = resolverTesteDeArremesso({ ...base, fichaAlvo: com('surpreso'), vantagem: 2, ajuda: 'vantagem', rolar: dados(10, 4, 19) });
        expect(r).toMatchObject({ automatico: null, desvantagem: false, resistiu: true });
        expect(r.alvo.dado).toBe(19);
    });
    it.each([['paralisado', 'Paralisado'], ['inconsciente', 'Inconsciente']])('%s não reage nem com vantagem concedida', (id, nome) => {
        expect(resolverTesteDeArremesso({ ...base, fichaAlvo: com(id), ajuda: 'facil', rolar: dados() })).toMatchObject({ resistiu: false, automatico: nome, ajuda: 'facil' });
    });
});

describe('trajetoriaAutomatica: puxão', () => {
    const p = (x, y, z = 0) => ({ x, y, z });
    const puxar = (a, alvo, n, escala = 1.5) => trajetoriaAutomatica(a, alvo, n, escala, true);
    it('aproxima pelas casas pedidas', () => expect(puxar(p(0, 0), p(10, 0), 4)).toEqual({ x: 6, y: 0, z: 0 }));
    it('para ao lado de quem puxa, sem ocupar a casa dele', () => {
        expect(puxar(p(0, 0), p(5, 0), 30)).toEqual({ x: 1, y: 0, z: 0 });
        for (let x = -6; x <= 6; x++) {
            for (let y = -6; y <= 6; y++) {
                const r = puxar(p(0, 0), p(x, y), 30);
                if (r) expect(r.x === 0 && r.y === 0).toBe(false);
            }
        }
    });
    it('já ao lado e no mesmo nível: null', () => {
        expect(puxar(p(0, 0), p(1, 0), 5)).toBeNull();
        expect(puxar(p(0, 0), p(1, 1), 5)).toBeNull();
        expect(puxar(p(0, 0, 1), p(1, 0), 5)).toBeNull();
    });
    it('vertical: ao lado mas muito abaixo ou acima', () => {
        expect(puxar(p(0, 0, 12), p(1, 0, 0), 4, 2)).toEqual({ x: 1, y: 0, z: 8 });
        expect(puxar(p(0, 0, 0), p(1, 0, 20), 4, 2)).toEqual({ x: 1, y: 0, z: 12 });
        expect(puxar(p(0, 0, 3), p(0, 0, 0), 30, 2)).toEqual({ x: 0, y: 0, z: 3 });
    });
    it('a altura acompanha a linha', () => expect(puxar(p(0, 0, 10), p(5, 0, 0), 2)).toEqual({ x: 3, y: 0, z: 4 }));
    it('sem posições ou sem casas: null', () => {
        expect(puxar(null, p(1, 1), 3)).toBeNull();
        expect(puxar(p(1, 1), p(5, 5), 0)).toBeNull();
    });
});

describe('campos da técnica: Habilidade e rascunho do Poder', () => {
    const arremesso = { puxa: true, atq: 'destreza', dif: '4', req: { tipo: 'tecnica', nome: 'Âncora', valor: '' } };
    const salvo = { puxa: true, atq: 'destreza', dif: 4, req: { tipo: 'tecnica', nome: 'Âncora' } };
    const hab = (extra) => normalizarHabilidade({ id: 'h', nome: 'Gancho', tipo: 'acao', ...extra });
    it('normalizarHabilidade grava a técnica junto do empurrão, e é estável ao recarregar', () => {
        const h = hab({ empurrao: 3, arremesso });
        expect(h.arremesso).toEqual(salvo);
        expect(normalizarHabilidade(h).arremesso).toEqual(salvo);
    });
    it('sem empurrão ou passiva: descarta a técnica', () => {
        expect(hab({ empurrao: 0, arremesso })).not.toHaveProperty('arremesso');
        expect(hab({ tipo: 'passiva', empurrao: 3, arremesso })).not.toHaveProperty('arremesso');
        expect(hab({ empurrao: 3, arremesso: { puxa: false } })).not.toHaveProperty('arremesso');
    });
    it('rascunho: vazio null, carrega do Poder e completa rascunho antigo', () => {
        expect(rascunhoVazio().arremesso).toBeNull();
        expect(rascunhoDoPoder({ id: 1, nome: 'x', empurrao: 2, arremesso: salvo }, []).arremesso).toEqual(salvo);
        expect(rascunhoDoPoder({ id: 1, nome: 'x' }, []).arremesso).toBeNull();
        expect(completarRascunho({}).arremesso).toBeNull();
        expect(completarRascunho({ arremesso: salvo }).arremesso).toEqual(salvo);
    });
});
