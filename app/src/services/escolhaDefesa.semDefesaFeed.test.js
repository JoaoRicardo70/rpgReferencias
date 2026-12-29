import { describe, it, expect } from 'vitest';
import { calcularAcerto, TEXTO_ACERTO_AUTOMATICO } from '../core/engine';
import { criarFusao } from '../core/fusao';

const base = { qD: 1, fD: 20, prof: 0, usarProf: false, energia: 0, bonus: 0, sels: ['destreza'], itensEquipados: [] };

describe('Indesviável: conta do Acerto e Fusão', () => {
    it('a caixa só deste golpe chega à conta, com o trecho que o pedido de defesa retira', () => {
        const r = calcularAcerto({ ...base, minhaFicha: {}, alvo: { tipoDefesa: 'evasiva' }, semDefesa: { indesviavel: true } });
        expect(r.acertoAutomatico).toBe(true);
        expect(r.profBonusTexto).toContain(TEXTO_ACERTO_AUTOMATICO);
        expect(r.profBonusTexto.replace(TEXTO_ACERTO_AUTOMATICO, '')).not.toContain('automático');
        expect(calcularAcerto({ ...base, minhaFicha: {}, alvo: { tipoDefesa: 'resistencia' }, semDefesa: { indesviavel: true } }).acertoAutomatico).toBeFalsy();
    });
    it('a Fusão herda as marcas de qualquer origem', () => {
        const item = (id, extra) => ({ id, nome: `Forma ${id}`, categoria: 'forma', efeitos: [{ nome: 'x', atributo: 'forca', propriedade: 'base', valor: '1' }], ...extra });
        const ficha = { poderes: [item(1, { indesviavel: true }), item(2, {})] };
        const r = criarFusao(ficha, { ids: [1, 2], nome: 'Fusão X' });
        expect(r.ok).toBe(true);
        expect(ficha.poderes[2].indesviavel).toBe(true);
        expect(ficha.poderes[2]).not.toHaveProperty('imbloqueavel');
    });
});
