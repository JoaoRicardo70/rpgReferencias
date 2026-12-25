import { describe, it, expect } from 'vitest';
import { estadoEfetivoDaArma, blocoDoEstado, efeitosDaArmaEspiritual } from './armaEspiritualEfeitos.js';
import { danoDaArmaEspiritual, armaVirtualDaArmaEspiritual } from './armaEspiritualDano.js';
import { contratoEmVigor, motivoContratoImpede, cumprirContrato } from './contratoArma.js';
import { getGlobalMultipliers } from './poder.js';

const montar = (fn = {}, ae = {}) => ({
    inventario: [],
    armaEspiritual: { acessoArma: true, equipada: false, nome: 'Merodarch', danoBase: '1d6', passivas: [{ id: 1, texto: 'MGERAL: +1' }], ...ae },
    fantasmaNobre: {
        acesso: true, equipada: true, nome: 'EA', danoBase: '10d8', danoBaseVerdadeira: '20d8', danoBaseFantasma: '30d8',
        estadoAtivo: 'fantasma', acessoFantasma: true, passivasFantasma: [{ id: 2, texto: 'MGERAL: +50' }],
        efeitosEstados: { fantasma: { efeitos: [{ atributo: 'forca', propriedade: 'base', valor: 5 }] } }, ...fn,
    },
});

describe('motor segue a relíquia em uso', () => {
    it.each([
        [{}, 'fantasma', 30],
        [{ acessoFantasma: false }, 'verdadeira', 20],
        [{ acessoFantasma: false, acessoVerdadeira: false }, 'base', 10],
    ])('cascata %j -> %s', (extra, estado, qtd) => {
        const f = montar(extra);
        expect(estadoEfetivoDaArma(f)).toBe(estado);
        expect(danoDaArmaEspiritual(f).qtd).toBe(qtd);
        expect(armaVirtualDaArmaEspiritual(f)).toMatchObject({ nome: 'EA', dadosQtd: qtd });
    });
    it('buffs e blocos vêm do FN; com chave explícita lê a pedida', () => {
        const f = montar();
        expect(efeitosDaArmaEspiritual(f)).toEqual([{ atributo: 'forca', propriedade: 'base', valor: 5, nome: 'EA' }]);
        expect(blocoDoEstado(f, 'fantasma', 'armaEspiritual')).toEqual({});
    });
    it('nenhuma em uso: null em tudo', () => {
        const f = montar({ equipada: false });
        expect(estadoEfetivoDaArma(f)).toBeNull();
        expect(danoDaArmaEspiritual(f)).toBeNull();
        expect(armaVirtualDaArmaEspiritual(f)).toBeNull();
    });
    it('FN selado devolve a vez à Arma equipada', () => {
        const f = montar({ acesso: false }, { equipada: true });
        expect(armaVirtualDaArmaEspiritual(f)).toMatchObject({ nome: 'Merodarch', dadosQtd: 1 });
    });
    it('Poder: só as passivas da relíquia em uso contam', () => {
        const comFN = getGlobalMultipliers(montar()).finalG;
        const comAE = getGlobalMultipliers(montar({ equipada: false }, { equipada: true })).finalG;
        const nenhuma = getGlobalMultipliers(montar({ equipada: false })).finalG;
        expect([comFN, comAE, nenhuma]).toEqual([51, 2, 1]);
    });
});

describe('contrato da relíquia em uso', () => {
    const comum = { id: 1, tipo: 'arma', nome: 'Faca', equipado: true };
    const gerada = { id: 2, tipo: 'arma', nome: 'Lâmina de Mana', equipado: true, geradaPorPoder: true };
    it('contrato do FN barra arma comum e tira da mão; gerada pelo poder é isenta', () => {
        const f = montar({ contrato: true });
        f.inventario = [{ ...comum }, { ...gerada }];
        expect(contratoEmVigor(f)).toBe(true);
        expect(motivoContratoImpede(f, comum)).toContain('EA');
        expect(motivoContratoImpede(f, gerada)).toBe('');
        expect(cumprirContrato(f)).toEqual(['Faca']);
        expect(f.inventario.map(i => i.equipado)).toEqual([false, true]);
    });
    it('geradaPorPoder precisa ser true de verdade', () => {
        expect(motivoContratoImpede(montar({ contrato: true }), { ...gerada, geradaPorPoder: 'sim' })).not.toBe('');
    });
    it('contrato da relíquia guardada não vale', () => {
        expect(contratoEmVigor(montar({}, { contrato: true }))).toBe(false);
    });
    it('FN sem nome usa o padrão', () => {
        expect(motivoContratoImpede(montar({ contrato: true, nome: '' }), comum)).toContain('o Fantasma Nobre');
    });
});
