import { describe, it, expect } from 'vitest';
import {
    FAIXAS_CUSTO, REGUA_PADRAO_SEM_NIVEL, faixaCustoDoElemento, custoPadraoDaTecnica, custoEfetivoPadrao,
    maxComMargem, aplicarCustoPadraoNaLista, contarForaDoPadrao, textoFaixa, textoFaixasCusto,
} from './custoPadrao';

const custo = (elemento, extra = {}) => custoPadraoDaTecnica({ elemento, ...extra })?.custo;
const dano = (d) => ({ dadosExtraQtd: d, dadosExtraFaces: 1 });

describe('faixas: mínimo, máximo e corte acima da régua', () => {
    it.each([
        ['Fogo', 50, 1, 10], ['Fogo Verdadeiro', 150, 10, 20], ['Gelo', 300, 20, 40], ['Gelo Verdadeiro', 750, 40, 60],
        ['Luz', 750, 30, 100], ['Celestial', 1250, 40, 100], ['Criacao', 1750, 60, 100], ['Vida', 2500, 1, 100],
        ['Morte', 2500, 1, 100], ['Vazio', 2500, 1, 100], ['Elemento Madeira', 400, 25, 35], ['Elemento Velocidade', 800, 45, 55],
        ['Magia de Sangue', 750, 20, 60], ['Ki', 750, 1, 80], ['Nen', 750, 30, 50], ['Respiração da Água', 750, 20, 60],
    ])('%s (régua %i): %i%% a %i%%', (elemento, regua, min, max) => {
        expect(custo(elemento)).toBe(min);
        expect(custo(elemento, dano(regua))).toBe(max);
        expect(custo(elemento, dano(regua * 3))).toBe(max);
    });
    it('Fogo 5d10 = 10%; metade do teto arredonda', () => {
        expect(custo('Fogo', { dadosExtraQtd: 5, dadosExtraFaces: 10 })).toBe(10);
        expect(custo('Fogo', dano(25))).toBe(5); // faixa de dano 5–50: (25-5)/45 → 5,0
    });
    it('aceita nomes do formulário (dadosQtd/dadosFaces) e strings; negativos/lixo = mínimo', () => {
        expect(custo('Fogo', { dadosQtd: '5', dadosFaces: '10' })).toBe(10);
        expect(custo('Fogo', { dadosExtraQtd: -5, dadosExtraFaces: 10 })).toBe(1);
        expect(custo('Fogo', { dadosExtraQtd: 'x', dadosExtraFaces: null })).toBe(1);
    });
    it('nas categorias com teto de nível, o limiteDados próprio não muda a régua', () => {
        expect(custo('Fogo', { ...dano(50), limiteDados: 500 })).toBe(10);
    });
    it('Ciclos 1..10 (comum 10-20, arcanas 20-70)', () => {
        for (let c = 1; c <= 10; c++) {
            expect(custo(`Magias de ${c}º Ciclo`)).toBe(Math.round(10 + 10 * (c - 1) / 9));
            expect(custo(`Magias Arcanas/Negra de ${c}º Ciclo`)).toBe(Math.round(20 + 50 * (c - 1) / 9));
        }
        expect(custo('Magias de 1º Ciclo')).toBe(10);
        expect(custo('Magias de 10º Ciclo', dano(9999))).toBe(20);
        expect(faixaCustoDoElemento('Magias de 11º Ciclo')).toBeNull();
    });
    it('Ancestral: limiteDados próprio é a régua; sem ele 750', () => {
        expect(REGUA_PADRAO_SEM_NIVEL).toBe(750);
        expect(custo('Magia de Osso', { ...dano(100), limiteDados: 100 })).toBe(60);
        expect(custo('Magia de Osso', { ...dano(375) })).toBe(40);
        expect(custo('Magia de Osso', { ...dano(375), limiteDados: 0 })).toBe(40);
        expect(custo('Magia de Osso', { ...dano(375), limiteDados: -10 })).toBe(40);
    });
    it('custos fixos e Portões pelo número', () => {
        expect(custo('Domínio Simples', dano(999))).toBe(40);
        expect(custo('Artes Marciais', dano(999))).toBe(10);
        expect(custo('Técnicas de Espada')).toBe(10);
        expect(custo('Zona', dano(999))).toBe(15);
        expect(custo('1º Portão')).toBe(10);
        expect(custo('5º Portão')).toBe(42); // do 1º ao 6º: 10% a 50% (a ficha: "até o 6")
        expect(custo('6º Portão')).toBe(50);
        expect(custo('9º Portão')).toBe(50);
    });
    it.each(['Neutro', '', undefined, 'Truques de Ciclo', 'Truques Ancestrais', 'Truques Arcanos/Negros', 'Aura Pura', 'Projeção de Aura', 'Reforço Físico', 'Fusões Básicas', 'Fusões Avançadas'])('sem faixa: %s', (e) => {
        expect(faixaCustoDoElemento(e)).toBeNull();
        expect(custoPadraoDaTecnica({ elemento: e })).toBeNull();
    });
});

describe('custoEfetivoPadrao / maxComMargem', () => {
    it('pula manual, energia livre, sem faixa e nulos', () => {
        expect(custoEfetivoPadrao({ elemento: 'Fogo' })).toBe(1);
        expect(custoEfetivoPadrao({ elemento: 'Fogo', custoManual: true })).toBeNull();
        expect(custoEfetivoPadrao({ elemento: 'Fogo', energiaCombustao: 'livre' })).toBeNull();
        expect(custoEfetivoPadrao({ elemento: 'Neutro' })).toBeNull();
        expect(custoEfetivoPadrao(null)).toBeNull();
    });
    it.each([
        [10, 1, 5, 14], [10, 0, 0, 0], [10, undefined, 30, 30], [10, 0, 10, 0], [10, 0, 5, 0], [10, 0, 500, 100],
        [10, 5, 5, 0], [10, 30, 20, 0], [10, 5, 0, 0], [99, 1, 5, 100], [60, 10, 90, 100], [10, 1.5, 3, 11.5], [10, '1', '5', 14],
    ])('maxComMargem(%s, %s, %s) = %s', (n, a, m, r) => expect(maxComMargem(n, a, m)).toBe(r));
});

describe('aplicar em massa', () => {
    const lista = () => [
        { id: 1, elemento: 'Fogo', custoValor: 1, custoValorMax: 5, dadoPorCusto: { dado: '1d10', cada: 1 }, dadosExtraQtd: 5, dadosExtraFaces: 10 },
        { id: 2, elemento: 'Fogo', custoValor: 33, custoManual: true },
        { id: 3, elemento: 'Fogo', custoValor: 33, energiaCombustao: 'livre' },
        { id: 4, elemento: 'Neutro', custoValor: 33 },
        { id: 5, elemento: 'Zona', custoValor: 15, custoValorMax: 20 },
        { id: 6, elemento: 'Zona', custoValor: 2 },
        null,
    ];
    it('só mexe nas fora do padrão, mantém margem e dadoPorCusto, é idempotente', () => {
        const l = lista();
        const intocadas = JSON.parse(JSON.stringify(l.slice(1, 5)));
        expect(contarForaDoPadrao(l)).toBe(2);
        expect(aplicarCustoPadraoNaLista(l)).toBe(2);
        expect(l[0]).toMatchObject({ custoValor: 10, custoValorMax: 14, dadoPorCusto: { dado: '1d10', cada: 1 } });
        expect(l.slice(1, 5)).toEqual(intocadas);
        expect(l[5].custoValor).toBe(15);
        expect('custoValorMax' in l[5]).toBe(false);
        expect(contarForaDoPadrao(l)).toBe(0);
        expect(aplicarCustoPadraoNaLista(l)).toBe(0);
    });
    it('margem inexistente zera o máximo antigo; lista ausente não quebra', () => {
        const l = [{ elemento: 'Zona', custoValor: 30, custoValorMax: 25 }];
        aplicarCustoPadraoNaLista(l);
        expect(l[0]).toMatchObject({ custoValor: 15, custoValorMax: 0 });
        expect(aplicarCustoPadraoNaLista(undefined)).toBe(0);
        expect(contarForaDoPadrao({})).toBe(0);
    });
});

describe('textos', () => {
    it('textoFaixa e tabela', () => {
        expect(textoFaixa(faixaCustoDoElemento('Fogo'))).toBe('1%–10%');
        expect(textoFaixa(faixaCustoDoElemento('Domínio Simples'))).toBe('40%');
        const t = textoFaixasCusto();
        FAIXAS_CUSTO.forEach(f => expect(t).toContain(`${f.rotulo} ${textoFaixa(f)}`));
    });
});
