import { describe, it, expect } from 'vitest';
import { estaCego, percepcaoPelosEfeitos, percepcaoDoCego, textoDaPercepcao, AJUSTES_PERCEPCAO } from './percepcaoCega';
import { ATRIBUTOS_AGRUPADOS, getPropriedadesDoAtributo } from './efeitos-constants';
import { ATRIBUTOS_COM_QUANDO } from './efeitosCondicionais';
import { escalarPorFator } from './estagios';

const CEGO = [{ id: 'cego', stacks: 1 }];
const efeito = (valor, extra = {}) => ({ atributo: 'perceber_sem_visao', propriedade: 'base', valor, ...extra });
const ficha = (extra = {}) => ({ condicoes: CEGO, poderes: [], passivas: [], inventario: [], ...extra });

describe('estaCego', () => {
    it('vale para cego e para o Cego/Surdo antigo', () => {
        expect(estaCego(ficha())).toBe(true);
        expect(estaCego(ficha({ condicoes: [{ id: 'cegosurdo', stacks: 1 }] }))).toBe(true);
    });
    it.each([null, undefined, {}, { condicoes: [] }, { condicoes: [{ id: 'surdo', stacks: 1 }] }, { condicoes: [{ id: 'cego', stacks: 0 }] }, { condicoes: 'cego' }])('não vale para %j', (f) => {
        expect(estaCego(f)).toBe(false);
    });
});

describe('percepcaoPelosEfeitos', () => {
    it('sem ficha ou sem efeito = 0', () => {
        expect(percepcaoPelosEfeitos(null)).toBe(0);
        expect(percepcaoPelosEfeitos(ficha())).toBe(0);
    });
    it.each([[1, 1], ['1', 1], [0.5, 1], [2, 2], [3, 2], [999, 2], [0, 0], [-4, 0], ['abc', 0], ['', 0]])('valor %j = nível %i', (valor, nivel) => {
        expect(percepcaoPelosEfeitos(ficha({ passivas: [{ efeitos: [efeito(valor)] }] }))).toBe(nivel);
    });
    it('não soma: dois efeitos de vultos continuam vultos', () => {
        expect(percepcaoPelosEfeitos(ficha({ passivas: [{ efeitos: [efeito(1), efeito(1)] }] }))).toBe(1);
    });
    it('vale o maior entre as fontes', () => {
        expect(percepcaoPelosEfeitos(ficha({ passivas: [{ efeitos: [efeito(1)] }], poderes: [{ ativa: true, efeitos: [efeito(2)] }] }))).toBe(2);
    });
    it('poder desligado não vale; ligado vale', () => {
        expect(percepcaoPelosEfeitos(ficha({ poderes: [{ ativa: false, efeitos: [efeito(2)] }] }))).toBe(0);
        expect(percepcaoPelosEfeitos(ficha({ poderes: [{ ativa: true, efeitos: [efeito(2)] }] }))).toBe(2);
    });
    it('item só vale equipado', () => {
        expect(percepcaoPelosEfeitos(ficha({ inventario: [{ equipado: false, efeitos: [efeito(2)] }] }))).toBe(0);
        expect(percepcaoPelosEfeitos(ficha({ inventario: [{ equipado: true, efeitos: [efeito(2)] }] }))).toBe(2);
    });
    it('buff temporário vale', () => {
        expect(percepcaoPelosEfeitos(ficha({ buffsTemporarios: [{ id: '1', nome: 'Sexto sentido', restantes: 3, efeitos: [{ atributo: 'perceber_sem_visao', propriedade: 'base', valor: 1 }] }] }))).toBe(1);
    });
    it('só a propriedade BASE conta', () => {
        expect(percepcaoPelosEfeitos(ficha({ passivas: [{ efeitos: [efeito(2, { propriedade: 'mgeral' })] }] }))).toBe(0);
    });
    it('respeita a condição "quando"', () => {
        const f = ficha({ passivas: [{ efeitos: [efeito(2, { quando: 'em_combate' })] }] });
        expect(percepcaoPelosEfeitos(f)).toBe(0);
        expect(percepcaoPelosEfeitos({ ...f, iniciativa: 12 })).toBe(2);
    });
});

describe('percepcaoDoCego', () => {
    it('quem enxerga = null, mesmo com ajuste do Mestre ou efeito', () => {
        expect(percepcaoDoCego({ passivas: [{ efeitos: [efeito(2)] }] }, 'Alice', 'nada')).toBeNull();
        expect(percepcaoDoCego(null)).toBeNull();
    });
    it.each([['nada', 0], ['vultos', 1], ['distingue', 2]])('ajuste %s vale por cima dos efeitos', (ajuste, nivel) => {
        const f = ficha({ passivas: [{ efeitos: [efeito(ajuste === 'distingue' ? 0 : 2)] }] });
        expect(percepcaoDoCego(f, 'Alice', ajuste)).toBe(nivel);
    });
    it.each(['', undefined, null, 'lixo', 'toString', '__proto__'])('ajuste inválido %j cai no automático', (ajuste) => {
        expect(percepcaoDoCego(ficha({ passivas: [{ efeitos: [efeito(1)] }] }), 'Alice', ajuste)).toBe(1);
    });
});

describe('textos e cadastro do efeito', () => {
    it('um texto por nível e vazio para quem enxerga', () => {
        const textos = [0, 1, 2].map(textoDaPercepcao);
        expect(new Set(textos).size).toBe(3);
        textos.forEach(t => expect(t).toContain('Cego'));
        expect(textoDaPercepcao(null)).toBe('');
    });
    it('opções do Mestre', () => {
        expect(AJUSTES_PERCEPCAO.map(a => a.id)).toEqual(['', 'nada', 'vultos', 'distingue']);
    });
    it('o atributo aparece no editor, só com BASE, aceita "quando" e não escala com estágio', () => {
        expect(ATRIBUTOS_AGRUPADOS.some(g => g.options.includes('perceber_sem_visao'))).toBe(true);
        expect(getPropriedadesDoAtributo('perceber_sem_visao').map(p => (typeof p === 'string' ? p : p.value || p.id))).toEqual(['base']);
        expect(ATRIBUTOS_COM_QUANDO).toContain('perceber_sem_visao');
        expect(escalarPorFator([efeito(1)], 3)[0].valor).toBe(1);
    });
});
