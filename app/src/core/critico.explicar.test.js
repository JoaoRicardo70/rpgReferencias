import { describe, it, expect } from 'vitest';
import { explicarCritico, calcularFaixasCritico } from './critico.js';
import { fontesDoEfeito, valoresDeEfeitos } from './efeitosCondicionais.js';

const padrao = calcularFaixasCritico();
const ef = (atributo, valor, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });

describe('explicarCritico', () => {
    it('forcado tem prioridade', () => {
        expect(explicarCritico({ fatal: false, forcado: true, automatico: true })).toBe('Crítico porque "Forçar Ativação" está marcado na aba de Ataque.');
    });
    it('automatico lista as fontes', () => {
        expect(explicarCritico({ fatal: true, automatico: true, fontes: ['A', 'B'] })).toBe('Crítico Fatal automático por efeito: A, B.');
    });
    it('sem fontes cita efeito de fora', () => {
        expect(explicarCritico({ fatal: false, automatico: true })).toMatch(/um efeito de fora/);
    });
    it('faixa da ficha', () => {
        expect(explicarCritico({ fatal: false, dado: 17, faixas: padrao, faixasDaFicha: padrao })).toBe('Crítico: d20 17, faixa de 16 a 18 (faixa configurada na ficha).');
    });
    it('faixa baixada por efeito', () => {
        const f = calcularFaixasCritico({}, null, 15);
        expect(explicarCritico({ fatal: true, dado: 15, faixas: f, faixasDaFicha: padrao, fontes: ['Olho'] })).toBe('Crítico Fatal: d20 15, faixa de 15 a 20 (na ficha começaria em 19; baixada por: Olho).');
    });
    it('dado ausente ou 0 vira "?" e sem faixasDaFicha nao acusa efeito', () => {
        [null, 0, undefined].forEach(dado => expect(explicarCritico({ fatal: false, dado, faixas: padrao })).toBe('Crítico: d20 ?, faixa de 16 a 18 (faixa configurada na ficha).'));
    });
    it('sem faixas e sem forcado/automatico, ou sem argumentos, devolve vazio', () => {
        expect(explicarCritico({ fatal: true })).toBe('');
        expect(explicarCritico()).toBe('');
    });
});

describe('fontesDoEfeito', () => {
    it('ficha ausente ou vazia', () => {
        [null, undefined, {}].forEach(f => expect(fontesDoEfeito(f, 'margem_critico')).toEqual([]));
    });
    it('lista nomes de Poderes ativos, Passivas e Itens equipados, sem repetir', () => {
        const f = {
            poderes: [{ nome: 'Poder A', ativa: true, efeitos: [ef('margem_critico', 14)] }, { nome: 'Desligado', ativa: false, efeitos: [ef('margem_critico', 14)] }, null],
            passivas: [{ nome: 'Passiva B', efeitos: [ef('margem_critico', 15)] }, { nome: 'Passiva B', efeitos: [ef('margem_critico', 15)] }],
            inventario: [{ nome: 'Item C', equipado: true, efeitos: [ef('margem_critico', 13)] }, { nome: 'Guardado', equipado: false, efeitos: [ef('margem_critico', 13)] }],
        };
        expect(fontesDoEfeito(f, 'margem_critico')).toEqual(['Poder A', 'Passiva B', 'Item C']);
    });
    it('efeitosPassivos de poder desligado contam', () => {
        expect(fontesDoEfeito({ poderes: [{ nome: 'P', ativa: false, efeitosPassivos: [ef('critico_automatico', 1)] }] }, 'critico_automatico')).toEqual(['P']);
    });
    it('ignora outro atributo, valor <= 0 e propriedade diferente de base', () => {
        const f = { passivas: [{ nome: 'X', efeitos: [ef('acerto', 5), ef('margem_critico', 0), ef('margem_critico', -1), { atributo: 'margem_critico', propriedade: 'mbase', valor: 3 }] }] };
        expect(fontesDoEfeito(f, 'margem_critico')).toEqual([]);
    });
    it('respeita a condicao com o contexto (defesa escolhida)', () => {
        const f = { passivas: [{ nome: 'Y', efeitos: [ef('critico_automatico', 1, { quando: 'alvo_defende_com:resistencia' })] }] };
        expect(fontesDoEfeito(f, 'critico_automatico')).toEqual([]);
        expect(fontesDoEfeito(f, 'critico_automatico', { alvoDefesa: 'evasiva' })).toEqual([]);
        expect(fontesDoEfeito(f, 'critico_automatico', { alvoDefesa: 'resistencia' })).toEqual(['Y']);
    });
    it('entidade sem nome', () => {
        expect(fontesDoEfeito({ passivas: [{ efeitos: [ef('critico_automatico', 1)] }] }, 'critico_automatico')).toEqual(['sem nome']);
    });
    it('efeito escalado por contador da ficha tambem aparece como fonte', () => {
        const f = { contadores: [{ id: 'c1', valor: 2 }], poderes: [{ nome: 'Escalado', ativa: true, efeitos: [ef('critico_automatico', '0', { escalaContador: { contadorId: 'c1', fator: 1 } })] }] };
        expect(valoresDeEfeitos(f, 'critico_automatico')).toEqual([2]); // o efeito vale no calculo
        expect(fontesDoEfeito(f, 'critico_automatico')).toEqual(['Escalado']);
    });
});
