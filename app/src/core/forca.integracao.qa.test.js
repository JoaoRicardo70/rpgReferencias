import { describe, it, expect } from 'vitest';
import { descansarCompleto } from './vitals';
import { dispararEventoNaFicha, camposParaGravar, camposDeGatilhosAlterados } from './gatilhosAplicar';
import { capitulosDaParte, LABEL_CAPITULO_CLASSIFICACAO } from './partesClassificacao';

const ficha = (energiaForca, extra = {}) => ({ vida: { atual: 100 }, poderes: [], inventario: [], passivas: [], contadores: [], energiaForca, ...extra });
const fim = (f) => dispararEventoNaFicha(f, { tipo: 'fimDeLuta' }, { cenaId: 'c1', nome: 'Eu' });

describe('QA integração da Força', () => {
    it('descansarCompleto restaura; quem nunca gastou não ganha campo novo', () => {
        const f = ficha({ max: 500, atual: 3 });
        descansarCompleto(f);
        expect(f.energiaForca.atual).toBe(500);
        const g = ficha(undefined);
        descansarCompleto(g);
        expect(g.energiaForca).toBeUndefined();
    });
    it('fimDeLuta restaura e devolve o caminho energiaForca/atual', () => {
        const f = ficha({ max: 500, atual: 3 });
        const r = fim(f);
        expect(f.energiaForca.atual).toBe(500);
        expect(r.caminhos).toContain('energiaForca/atual');
        expect(camposParaGravar(f, r.caminhos)['energiaForca/atual']).toBe(500);
        expect(fim(f).caminhos).not.toContain('energiaForca/atual');
    });
    it('outros eventos não restauram', () => {
        const f = ficha({ max: 500, atual: 3 });
        const r = dispararEventoNaFicha(f, { tipo: 'turnoInicio' }, { cenaId: 'c1' });
        expect(f.energiaForca.atual).toBe(3);
        expect(r.caminhos).not.toContain('energiaForca/atual');
    });
    it('camposDeGatilhosAlterados inclui energiaForca/atual só quando muda', () => {
        const antes = ficha({ max: 500, atual: 3 });
        expect(camposDeGatilhosAlterados(antes, ficha({ max: 500, atual: 500 }))).toEqual({ 'energiaForca/atual': 500 });
        expect(camposDeGatilhosAlterados(antes, ficha({ max: 500, atual: 3 }))).toEqual({});
    });
    it('"forca" no fim da parte comum para Mestre e para quem tem acesso', () => {
        const com = { hierarquia: {}, forcaConexao: { acesso: true } };
        expect(capitulosDaParte('comum', com).at(-1)).toBe('forca');
        expect(capitulosDaParte('comum', { hierarquia: {} }, true).at(-1)).toBe('forca');
        expect(capitulosDaParte('comum', { hierarquia: { realidadeTecnica: 1 }, forcaConexao: { acesso: true } }).slice(-2)).toEqual(['realidade', 'forca']);
        expect(capitulosDaParte('comum', { hierarquia: {} })).not.toContain('forca');
        expect(capitulosDaParte('comum', { hierarquia: {}, forcaConexao: { acesso: false, tecnicas: { x: {} } } })).not.toContain('forca');
        expect(LABEL_CAPITULO_CLASSIFICACAO.forca).toEqual({ label: 'A Força', icon: '🌌' });
    });
});
