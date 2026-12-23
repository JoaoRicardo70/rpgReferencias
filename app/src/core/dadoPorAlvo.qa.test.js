// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { dadosPorAlvosAtingidos, resumirFormulaDeDano, LIMITES_DANO_DADOS, dadosExtraDaFonte } from './danoDados';
import { montarHabilidadesDoGolpe } from './configGolpe';
import { calcularDano } from './engine';
import { blocosDaTecnica, blocosDoPoder } from './fichaTecnica';
import { normalizarPoder, normalizarMagia } from './sextaFeiraCriacao';
import { prepararTecnicaImportada } from './importadorTecnicas';
import { prepararItemImportado } from './importadorIA';

const poder = (extra = {}) => ({ id: 'p1', nome: 'Golpe', ativa: true, ...extra });
const tecnica = (extra = {}) => ({ id: 'm1', nome: 'Bola', equipado: true, elemento: 'Neutro', ...extra });
const montar = (p, atingidos, extra = {}) => montarHabilidadesDoGolpe({ ficha: {}, poderes: p ? [p] : [], magias: extra.magias || [], atingidos, ...extra });

describe('dadosPorAlvosAtingidos', () => {
    const f = { dadoPorAlvo: { qtd: 2, faces: 6 } };
    it.each([[0, null], [1, null], [2, { qtd: 2, faces: 6 }], [3, { qtd: 4, faces: 6 }], [5, { qtd: 8, faces: 6 }]])('%s atingidos -> %j', (n, esperado) => {
        expect(dadosPorAlvosAtingidos(f, n)).toEqual(esperado);
    });
    it('aceita texto "2d6" e objeto', () => {
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: '2d6' }, 3)).toEqual({ qtd: 4, faces: 6 });
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: ' 1 D 8 ' }, 2)).toEqual({ qtd: 1, faces: 8 });
    });
    it.each([[undefined], [null], [''], ['abc'], ['0d6'], ['2d0'], [{}], [{ qtd: 2 }], [{ qtd: 1.5, faces: 6 }], [true], [[]], [{ qtd: -1, faces: 6 }]])('valor invalido %j -> null', (v) => {
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: v }, 4)).toBeNull();
    });
    it('fonte nula/sem campo -> null', () => {
        expect(dadosPorAlvosAtingidos(null, 4)).toBeNull();
        expect(dadosPorAlvosAtingidos({}, 4)).toBeNull();
        expect(dadosPorAlvosAtingidos(undefined, 4)).toBeNull();
    });
    it.each([[undefined], [null], ['x'], [NaN], [-3], [Infinity]])('atingidos invalido %j -> null (ou finito)', (n) => {
        const r = dadosPorAlvosAtingidos(f, n);
        if (n === Infinity) { expect(r.qtd).toBeLessThanOrEqual(LIMITES_DANO_DADOS.qtdMax); } else expect(r).toBeNull();
    });
    it('atingidos fracionario arredonda para baixo; string numerica vale', () => {
        expect(dadosPorAlvosAtingidos(f, 3.9)).toEqual({ qtd: 4, faces: 6 });
        expect(dadosPorAlvosAtingidos(f, '3')).toEqual({ qtd: 4, faces: 6 });
    });
    it('teto de 1000 dados', () => {
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: '600d6' }, 3).qtd).toBe(1000);
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: '1d6' }, 5000).qtd).toBe(1000);
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: '1d6' }, 1001).qtd).toBe(1000);
        expect(dadosPorAlvosAtingidos({ dadoPorAlvo: '1d6' }, 1000).qtd).toBe(999);
    });
});

describe('resumirFormulaDeDano com dadoPorAlvo', () => {
    it('acrescenta "por alvo extra" ao fim', () => {
        expect(resumirFormulaDeDano({ dadosQtd: 3, dadosFaces: 8, dadosExtra: [{ qtd: 1, faces: 4 }], dadoPorAlvo: '2d6' })).toBe('3d8 + 1d4 + 2d6 por alvo extra');
    });
    it('sozinho e invalido', () => {
        expect(resumirFormulaDeDano({ dadoPorAlvo: { qtd: 2, faces: 6 } })).toBe('2d6 por alvo extra');
        expect(resumirFormulaDeDano({ dadosQtd: 1, dadosFaces: 6, dadoPorAlvo: 'lixo' })).toBe('1d6');
        expect(resumirFormulaDeDano()).toBe('');
    });
});

describe('montarHabilidadesDoGolpe com atingidos', () => {
    const variantes = [
        poder(), poder({ dadosQtd: 3, dadosFaces: 6 }), poder({ dadosExtra: [{ qtd: 1, faces: 4 }], statusFatores: { destreza: 2 } }),
        poder({ dadoPorAlvo: '2d6', dadosQtd: 3, dadosFaces: 6 }),
    ];
    it('sem o campo, qualquer numero de atingidos = saida identica a de antes (Poder)', () => {
        for (const p of [variantes[0], variantes[1], variantes[2]]) {
            const antes = montarHabilidadesDoGolpe({ ficha: {}, poderes: [p] });
            [0, 1, 2, 5].forEach(n => expect(montar(p, n)).toEqual(antes));
        }
    });
    it('com o campo e 0/1 atingido = saida identica a de antes', () => {
        const p = variantes[3];
        const antes = montarHabilidadesDoGolpe({ ficha: {}, poderes: [p] });
        expect(montar(p, 0)).toEqual(antes);
        expect(montar(p, 1)).toEqual(antes);
        expect(antes[0]).not.toHaveProperty('dadosExtra');
    });
    it('sem o campo a Tecnica tambem nao muda; com o campo e 1 atingido idem', () => {
        const antes = montarHabilidadesDoGolpe({ ficha: {}, magias: [tecnica({ dadosExtraQtd: 3, dadosExtraFaces: 6 })] });
        expect(montar(null, 4, { magias: [tecnica({ dadosExtraQtd: 3, dadosExtraFaces: 6 })] })).toEqual(antes);
        expect(montar(null, 1, { magias: [tecnica({ dadosExtraQtd: 3, dadosExtraFaces: 6, dadoPorAlvo: '2d6' })] })).toEqual(antes);
    });
    it('Poder: 3 atingidos soma +4d6 na frente dos dadosExtra proprios', () => {
        const [h] = montar(poder({ dadosQtd: 3, dadosFaces: 6, dadoPorAlvo: '2d6', dadosExtra: [{ qtd: 1, faces: 4 }] }), 3);
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 6 }, { qtd: 1, faces: 4 }]);
        expect(h.dadosQtd).toBe(3);
        expect(h.statusUsados).toEqual(['forca']);
    });
    it('Poder: dadosExtraDoPoder (reuso) e respeitado junto com o por alvo', () => {
        const [h] = montar(poder({ dadosQtd: 1, dadoPorAlvo: '1d4' }), 2, { dadosExtraDoPoder: () => [{ qtd: 2, faces: 8 }] });
        expect(h.dadosExtra).toEqual([{ qtd: 1, faces: 4 }, { qtd: 2, faces: 8 }]);
    });
    it('Poder com 8 tipos proprios: o por alvo entra sem expulsar o 8o dado proprio', () => {
        const oito = Array.from({ length: 8 }, (_, i) => ({ qtd: 1, faces: i + 2 }));
        const [h] = montar(poder({ dadosQtd: 1, dadosFaces: 6, dadoPorAlvo: '1d4', dadosExtra: oito }), 3);
        const efetivos = dadosExtraDaFonte(h); // o que o engine realmente rola
        expect(efetivos).toHaveLength(9);
        expect(efetivos).toContainEqual({ qtd: 2, faces: 4 });
        expect(efetivos).toContainEqual(oito[7]);
    });
    it('Tecnica: dadosExtra so com o por alvo; com 3 atingidos = 4d6; Status padrao mantido se ha dados proprios', () => {
        const [h] = montar(null, 3, { magias: [tecnica({ dadosExtraQtd: 3, dadosExtraFaces: 6, dadoPorAlvo: '2d6' })] });
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
        expect(h.dadosQtd).toBe(3);
        expect(h.statusUsados).toEqual(['inteligencia']);
    });
    it('Tecnica sem dado proprio (elemento de teto) + por alvo: statusUsados []', () => {
        const [h] = montar(null, 3, { magias: [tecnica({ dadoPorAlvo: '2d6' })] });
        expect(h.dadosQtd).toBe(0);
        expect(h.statusUsados).toEqual([]);
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
    });
    it('Tecnica sem dano e 1 atingido: continua com Inteligencia (comportamento antigo)', () => {
        const [h] = montar(null, 1, { magias: [tecnica({ dadoPorAlvo: '2d6' })] });
        expect(h.statusUsados).toEqual(['inteligencia']);
        expect(h).not.toHaveProperty('dadosExtra');
    });
    it('Poder SEM dano proprio: nao soma Forca padrao', () => {
        const [h] = montar(poder({ dadoPorAlvo: '2d6' }), 3);
        expect(h.statusUsados).toEqual([]);
        expect(h.dadosExtra).toEqual([{ qtd: 4, faces: 6 }]);
    });
    it('Poder sem dano proprio mas com 1 atingido: Forca padrao (como antes)', () => {
        expect(montar(poder({ dadoPorAlvo: '2d6' }), 1)[0].statusUsados).toEqual(['forca']);
    });
    it('Poder sem dano proprio mas COM dadosExtra proprios continua somando Status', () => {
        const [h] = montar(poder({ dadoPorAlvo: '2d6', dadosExtra: [{ qtd: 1, faces: 4 }] }), 3);
        expect(h.statusUsados).toEqual(['forca']);
    });
    it('Poder sem dano proprio mas com statusFatores: nao ganha Forca (ja era assim) e mantem fatores', () => {
        const [h] = montar(poder({ dadoPorAlvo: '2d6', statusFatores: { destreza: 3 } }), 3);
        expect(h.statusUsados).toEqual([]);
        expect(h.statusFatores).toEqual({ destreza: 3 });
    });
    it('Poder com dano proprio e por alvo mantem Forca', () => {
        expect(montar(poder({ dadosQtd: 2, dadoPorAlvo: '2d6' }), 3)[0].statusUsados).toEqual(['forca']);
    });
    it('skillCfg.statusUsados explicito de uma fonte sem dano proprio e descartado quando ha por alvo (documenta)', () => {
        const [h] = montar(poder({ dadoPorAlvo: '2d6' }), 3, { skillCfg: { p1: { statusUsados: ['carisma'] } } });
        expect(h.statusUsados).toEqual([]);
    });
    it('dadoPorAlvo invalido e ignorado', () => {
        const [h] = montar(poder({ dadosQtd: 1, dadoPorAlvo: 'xyz' }), 4);
        expect(h).not.toHaveProperty('dadosExtra');
    });
    it('nao muta o Poder da ficha', () => {
        const p = poder({ dadosQtd: 1, dadoPorAlvo: '2d6', dadosExtra: [{ qtd: 1, faces: 4 }] });
        const copia = JSON.parse(JSON.stringify(p));
        montar(p, 4);
        expect(p).toEqual(copia);
    });
});

// ---------- ponta a ponta com o engine ----------
const atributo = (nome, base) => ({ base, nome, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const fichaEngine = () => ({
    forca: atributo('Força', 100000), inteligencia: atributo('Inteligência', 50000),
    mana: { ...atributo('Mana', 50), atual: 1000 }, aura: { ...atributo('Aura', 50), atual: 1000 },
    dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
    poderes: [], inventario: [], ataquesElementais: [],
});
const rodar = (habs, extra = {}) => calcularDano({ minhaFicha: fichaEngine(), configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs, itensEquipados: [], ...extra });

describe('ponta a ponta com calcularDano (Math.random = 0.5: d6 = 4)', () => {
    let spy;
    beforeEach(() => { spy = vi.spyOn(Math, 'random').mockReturnValue(0.5); });
    afterEach(() => spy.mockRestore());
    const p = (extra) => poder({ dadosQtd: 3, dadosFaces: 6, ...extra });
    const total = (atingidos, extra) => rodar(montar(p({ dadoPorAlvo: '2d6', ...extra }), atingidos));

    it('1 atingido = 3d6 (12) + Forca 100', () => { expect(total(1).dano).toBe(12 + 100); });
    it('3 atingidos = 3d6 + 4d6 (28) + Forca 100, Forca uma vez so', () => { expect(total(3).dano).toBe(12 + 16 + 100); });
    it('2 atingidos = +2d6', () => { expect(total(2).dano).toBe(12 + 8 + 100); });
    it('sem o campo o total nao muda com atingidos', () => {
        expect(rodar(montar(p(), 5)).dano).toBe(rodar(montar(p(), 0)).dano);
    });
    it('texto do calculo mostra a rolagem dos dados somados', () => {
        const r = total(3);
        expect(r.rolagem).toMatch(/3d6/);
        expect(r.rolagem).toMatch(/4d6/);
        expect(r.rolagem).toContain('= 28');
    });
    it('fonte sem dano proprio: so o dado por alvo, sem Forca', () => {
        const r = rodar(montar(poder({ dadoPorAlvo: '2d6' }), 3));
        expect(r.dano).toBe(16);
        expect(r.rolagem).toMatch(/4d6/);
    });
    it('fonte sem dano proprio com 1 atingido: sem dados rolados (comportamento anterior), nao quebra', () => {
        const r = rodar(montar(poder({ dadoPorAlvo: '2d6' }), 1));
        expect(r.rolagem || '').not.toMatch(/d6/);
    });
    it('critico normal multiplica tambem os dados por alvo', () => {
        const normal = total(3).dano;
        const crit = rodar(montar(p({ dadoPorAlvo: '2d6' }), 3), { isCriticoNormal: true });
        expect(crit.dano).toBeGreaterThan(normal);
        const critSemAlvo = rodar(montar(p({ dadoPorAlvo: '2d6' }), 1), { isCriticoNormal: true });
        expect(crit.dano).toBeGreaterThan(critSemAlvo.dano);
    });
    it('Tecnica elemental: soma por alvo e Inteligencia (50) uma vez', () => {
        const hab = montar(null, 3, { magias: [tecnica({ dadosExtraQtd: 2, dadosExtraFaces: 6, dadoPorAlvo: '1d6' })] });
        const r = rodar(hab);
        expect(r.dano).toBe(8 + 8 + 50);
    });
    it('3 atingidos com dado igual para todos: a mesma chamada de calculo serve (um unico total)', () => {
        const hab = montar(p({ dadoPorAlvo: '2d6' }), 3);
        expect(rodar(hab).dano).toBe(rodar(hab).dano);
    });
});

// ---------- ficha tecnica ----------
describe('fichaTecnica com dadoPorAlvo', () => {
    it('blocosDaTecnica mostra "Por alvo extra" com +NdM', () => {
        const b = blocosDaTecnica({ dadoPorAlvo: { qtd: 2, faces: 6 } }).find(x => x.rotulo === 'Por alvo extra');
        expect(b.valor).toBe('+2d6');
        expect(b.dica).toBeTruthy();
    });
    it('blocosDaTecnica sem campo ou invalido nao mostra', () => {
        expect(blocosDaTecnica({}).some(x => x.rotulo === 'Por alvo extra')).toBe(false);
        expect(blocosDaTecnica({ dadoPorAlvo: 'lixo' }).some(x => x.rotulo === 'Por alvo extra')).toBe(false);
    });
    it('blocosDoPoder mostra no Dano', () => {
        const b = blocosDoPoder({ dadosQtd: 3, dadosFaces: 6, dadoPorAlvo: '2d6' }).find(x => x.rotulo === 'Dano');
        expect(b.valor).toBe('3d6 + 2d6 por alvo extra');
    });
});

// ---------- Sexta-Feira / importadores ----------
describe('normalizarPoder / normalizarMagia', () => {
    it('Poder: valido entra normalizado (texto -> objeto)', () => {
        const r = normalizarPoder({ nome: 'X', dadosQtd: 1, dadosFaces: 6, dadoPorAlvo: '2D6' });
        expect(r.objeto.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        expect(r.avisos.join(' ')).not.toMatch(/Dado por alvo/);
    });
    it('Poder: objeto {qtd,faces} entra', () => {
        expect(normalizarPoder({ nome: 'X', dadoPorAlvo: { qtd: 3, faces: 8 } }).objeto.dadoPorAlvo).toEqual({ qtd: 3, faces: 8 });
    });
    it.each([['lixo'], ['0d6'], ['2d0'], [{ qtd: 'a', faces: 6 }], [true], [5000000]])('Poder: invalido %j sai com aviso', (v) => {
        const r = normalizarPoder({ nome: 'X', dadosQtd: 1, dadosFaces: 6, dadoPorAlvo: v });
        expect(r.objeto).not.toHaveProperty('dadoPorAlvo');
        expect(r.avisos.join(' ')).toMatch(/Dado por alvo inválido/);
    });
    it.each([[undefined], [null], ['']])('Poder: ausente %j nao gera campo nem aviso', (v) => {
        const r = normalizarPoder({ nome: 'X', dadoPorAlvo: v });
        expect(r.objeto).not.toHaveProperty('dadoPorAlvo');
        expect(r.avisos.join(' ')).not.toMatch(/Dado por alvo/);
    });
    it('Poder com dano so em dadosExtra: o dadoPorAlvo continua separado', () => {
        const r = normalizarPoder({ nome: 'X', dadosExtra: [{ qtd: 5, faces: 8 }], dadoPorAlvo: '1d4' });
        expect(r.objeto.dadosQtd).toBe(5);
        expect(r.objeto.dadoPorAlvo).toEqual({ qtd: 1, faces: 4 });
    });
    it('Tecnica: valido entra, invalido sai com aviso', () => {
        const ok = normalizarMagia({ nome: 'T', elemento: 'Neutro', dadoPorAlvo: '2d6' });
        expect(ok.objeto.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        const ruim = normalizarMagia({ nome: 'T', elemento: 'Neutro', dadoPorAlvo: 'x' });
        expect(ruim.objeto).not.toHaveProperty('dadoPorAlvo');
        expect(ruim.avisos.join(' ')).toMatch(/Dado por alvo inválido/);
    });
    it('Tecnica sem o campo nao muda', () => {
        const r = normalizarMagia({ nome: 'T', elemento: 'Neutro' });
        expect(r.objeto).not.toHaveProperty('dadoPorAlvo');
    });
});

describe('importadores', () => {
    it('importador de Habilidade (prepararItemImportado) aceita e rejeita', () => {
        const ok = prepararItemImportado({ nome: 'H', danoQtd: 2, danoFaces: 6, dadoPorAlvo: '2d6' });
        expect(ok.objeto.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        const ruim = prepararItemImportado({ nome: 'H', danoQtd: 2, danoFaces: 6, dadoPorAlvo: 'muito' });
        expect(ruim.objeto).not.toHaveProperty('dadoPorAlvo');
        expect(ruim.avisos.join(' ')).toMatch(/Dado por alvo/);
    });
    const op = { elementos: ['Fogo', 'Neutro'], elementoPadrao: 'Neutro' };
    it('importador de Tecnica: valido entra como objeto', () => {
        expect(prepararTecnicaImportada({ nome: 'T', dadoPorAlvo: '2d6' }, op).objeto.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        expect(prepararTecnicaImportada({ nome: 'T', dadoPorAlvo: { qtd: 1, faces: 4 } }, op).objeto.dadoPorAlvo).toEqual({ qtd: 1, faces: 4 });
    });
    it('importador de Tecnica: invalido ou ausente sai sem campo', () => {
        ['lixo', '', null, undefined, 0, '0d6'].forEach(v => {
            expect(prepararTecnicaImportada({ nome: 'T', dadoPorAlvo: v }, op).objeto).not.toHaveProperty('dadoPorAlvo');
        });
    });
    it('importador de Tecnica: invalido sai com aviso', () => {
        const r = prepararTecnicaImportada({ nome: 'T', dadoPorAlvo: 'lixo' }, op);
        expect(r.avisos.join(' ')).toMatch(/Dado por alvo/);
        expect(r.objeto.dadoPorAlvo).toBeUndefined();
    });
});
