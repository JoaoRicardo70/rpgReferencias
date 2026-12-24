import { describe, it, expect } from 'vitest';
import { normalizarAcaoGatilho, normalizarGatilhos, descreverAcaoGatilho, descreverEventoGatilho, FALHA_CRITICA } from './gatilhos';
import { dispararEventoNaFicha } from './gatilhosAplicar';

const acao = (a) => normalizarAcaoGatilho(a, { eventoTipo: 'inimigoErrou' });
const G = (evento, acoes) => ({ id: 'g', nome: 'Aparar', evento, acoes });
const ficha = (g) => ({ poderes: [{ id: 'p', nome: 'P', ativa: true, gatilhos: [g] }], inventario: [], passivas: [] });

describe('normalizar novas acoes', () => {
    it('debuffNoAtacante: padroes e limites', () => {
        expect(acao({ tipo: 'debuffNoAtacante', valor: 5 })).toEqual({ tipo: 'debuffNoAtacante', atributo: 'evasiva', valor: 5, duracao: 1 });
        expect(acao({ tipo: 'debuffNoAtacante', atributo: 'cd', valor: '5000', duracao: 99 })).toEqual({ tipo: 'debuffNoAtacante', atributo: 'cd', valor: 1000, duracao: 20 });
        expect(acao({ tipo: 'debuffNoAtacante', atributo: 'forca', valor: 2, duracao: -3 })).toEqual({ tipo: 'debuffNoAtacante', atributo: 'evasiva', valor: 2, duracao: 1 });
    });
    it.each([0, -1, '', 'x', undefined, null])('debuffNoAtacante valor %o descartado', (valor) => expect(acao({ tipo: 'debuffNoAtacante', valor })).toBeNull());
    it('estadoNoAtacante', () => {
        expect(acao({ tipo: 'estadoNoAtacante', estado: 'membroinutil', duracao: 3 })).toEqual({ tipo: 'estadoNoAtacante', estado: 'membroinutil', stacks: 1, duracao: 3 });
        expect(acao({ tipo: 'estadoNoAtacante', estado: 'queimado', stacks: 2 })).toEqual({ tipo: 'estadoNoAtacante', estado: 'queimado', stacks: 2 });
        expect(acao({ tipo: 'estadoNoAtacante', estado: 'inexistente' })).toBeNull();
        expect(acao({ tipo: 'estadoNoAtacante' })).toBeNull();
    });
    it('nivel falha_critica so em errou/inimigoErrou; outros niveis saem', () => {
        const n = (evento) => normalizarGatilhos([G(evento, [{ tipo: 'mensagem', texto: 'm' }])]).gatilhos[0].evento;
        expect(n({ tipo: 'errou', nivel: FALHA_CRITICA })).toEqual({ tipo: 'errou', nivel: FALHA_CRITICA });
        expect(n({ tipo: 'inimigoErrou', nivel: FALHA_CRITICA })).toEqual({ tipo: 'inimigoErrou', nivel: FALHA_CRITICA });
        expect(n({ tipo: 'errou', nivel: 'critico' })).toEqual({ tipo: 'errou' });
        expect(n({ tipo: 'inimigoErrou' })).toEqual({ tipo: 'inimigoErrou' });
    });
    it('descricoes', () => {
        expect(descreverAcaoGatilho({ tipo: 'estadoNoAtacante', estado: 'queimado', stacks: 2, duracao: 3 })).toContain('no atacante');
        expect(descreverAcaoGatilho({ tipo: 'debuffNoAtacante', atributo: 'resistencia', valor: 5, duracao: 2 })).toBe('-5 de Resistência no atacante por 2 turno(s) dele');
        expect(descreverEventoGatilho({ tipo: 'errou', nivel: FALHA_CRITICA })).toContain('falha crítica');
        expect(descreverEventoGatilho({ tipo: 'inimigoErrou', nivel: FALHA_CRITICA })).toContain('falha crítica');
        expect(descreverEventoGatilho({ tipo: 'inimigoErrou' })).not.toContain('falha');
    });
});

describe('disparo', () => {
    const g = () => G({ tipo: 'inimigoErrou', nivel: FALHA_CRITICA }, [{ tipo: 'debuffNoAtacante', valor: 5 }, { tipo: 'estadoNoAtacante', estado: 'queimado' }]);
    it('so com falhaCritica; devolve externos com atacante', () => {
        expect(dispararEventoNaFicha(ficha(g()), { tipo: 'inimigoErrou' }, { atacante: { nome: 'Vilao' } }).disparou).toBe(false);
        const r = dispararEventoNaFicha(ficha(g()), { tipo: 'inimigoErrou', falhaCritica: true }, { atacante: { nome: 'Vilao' } });
        expect(r.externos.map(e => e.tipo)).toEqual(['debuffNoAtacante', 'estadoNoAtacante']);
        expect(r.externos[0]).toMatchObject({ atacante: { nome: 'Vilao' }, gatilhoNome: 'Aparar' });
    });
    it('sem atacante: avisa e nao gera externos', () => {
        const r = dispararEventoNaFicha(ficha(g()), { tipo: 'inimigoErrou', falhaCritica: true }, {});
        expect(r.externos || []).toEqual([]);
        expect(r.textos.join()).toContain('ignorado');
    });
});
