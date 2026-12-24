import { describe, it, expect } from 'vitest';
import {
    corValida, rgbDe, hexDe, contraste, garantirContraste, normalizarGrimorio, salvarGrimorio, lerGrimorio, nomeDaCor,
    normalizarCarta, cartaPersonalizada, calcularCoresCarta, corDaBarra, estiloDaBarra, textoSobre, variaveisDoGrimorio,
    aplicarVariaveisGrimorio, limparVariaveisGrimorio, NOMES_VARIAVEIS_GRIMORIO, ENERGIAS_GRIMORIO, METAIS_CARTA,
    PADRAO_CARTA, PADRAO_GRIMORIO
} from './aparenciaGrimorio';

// Amostra determinística do cubo RGB (inclui os extremos).
const NIVEIS = ['00', '33', '66', '99', 'cc', 'ff'];
const CUBO = NIVEIS.flatMap(r => NIVEIS.flatMap(g => NIVEIS.map(b => `#${r}${g}${b}`)));

describe('cores básicas', () => {
    it('corValida só aceita #rrggbb', () => {
        ['#000000', '#AbCdEf', ' #123456 '].forEach(c => expect(corValida(c)).toBe(true));
        [null, undefined, 0, {}, '', '#fff', '#12345678', 'red', '#gggggg', '123456'].forEach(c => expect(corValida(c)).toBe(false));
    });
    it('rgbDe/hexDe: entrada vazia vira preto e valores fora da faixa são limitados', () => {
        expect(rgbDe(undefined)).toEqual([0, 0, 0]);
        expect(hexDe([-5, 127.6, 999])).toBe('#0080ff');
    });
    it('nomeDaCor ignora maiúsculas e devolve Livre para desconhecida/nula', () => {
        expect(nomeDaCor(ENERGIAS_GRIMORIO, '#e3b866')).toBe('Ouro');
        expect(nomeDaCor(ENERGIAS_GRIMORIO, null)).toBe('Livre');
    });
});

describe('contraste em todo o cubo de cores', () => {
    it('qualquer página livre fica escura o bastante e o destaque continua legível', () => {
        CUBO.forEach(cor => {
            const v = variaveisDoGrimorio({ pagina: cor, energia: cor });
            expect(contraste(v['--grim-tinta'], v['--grim-pagina'])).toBeGreaterThanOrEqual(7);
            expect(contraste(v['--grim-energia-texto'], v['--grim-pagina'])).toBeGreaterThanOrEqual(3.2);
            expect(contraste(v['--grim-energia-fundo'], v['--grim-fundo'])).toBeGreaterThanOrEqual(3.2);
        });
    });
    it('estrelas e metal continuam visíveis sobre o painel para qualquer cor', () => {
        CUBO.forEach(cor => {
            const c = calcularCoresCarta({ moldura: 'propria', corPropria: cor, metal: 'livre', metalLivre: cor, estrelas: 'propria', estrelaLivre: cor });
            [c.metalBase, c.metalBrilho, c.metalMeio, c.metalClaro, c.corEstrela].forEach(x => expect(corValida(x)).toBe(true));
            const painel = hexDe(rgbDe(cor).map(v => v * 0.42));
            expect(contraste(c.corEstrela, painel)).toBeGreaterThanOrEqual(2.6);
            expect(contraste(c.metalMeio, painel)).toBeGreaterThanOrEqual(1.3);
        });
    });
    it('garantirContraste com fundo inválido devolve a cor como veio', () => {
        expect(garantirContraste('#000000', 'nada', 7)).toBe('#000000');
        expect(garantirContraste(undefined, '#000000', 7)).toBeUndefined();
    });
});

describe('entradas malformadas', () => {
    it.each([null, undefined, 5, 'x', []])('normalizarGrimorio/normalizarCarta(%j) devolvem o padrão', (bruto) => {
        expect(normalizarGrimorio(bruto)).toEqual(PADRAO_GRIMORIO);
        expect(normalizarCarta(bruto)).toEqual(PADRAO_CARTA);
        expect(cartaPersonalizada(bruto)).toBe(false);
    });
    it('normalizarCarta rejeita valores desconhecidos e apara espaços', () => {
        const c = normalizarCarta({ moldura: 'neon', metal: 'cobre', estrelas: 'arco', corPropria: ' #112233 ', metalLivre: 'x' });
        expect(c).toEqual({ ...PADRAO_CARTA, corPropria: '#112233' });
    });
    it('cartaPersonalizada: só cor livre guardada (sem selecionar) não conta', () => {
        expect(cartaPersonalizada({ corPropria: '#000000', metalLivre: '#000000', estrelaLivre: '#000000' })).toBe(false);
        expect(cartaPersonalizada({ moldura: 'propria' })).toBe(true);
        expect(cartaPersonalizada({ estrelas: 'brancas' })).toBe(true);
        METAIS_CARTA.filter(m => m.id !== 'prata').forEach(m => expect(cartaPersonalizada({ metal: m.id })).toBe(true));
    });
    it('tingirPainel apenas com moldura própria', () => {
        expect(calcularCoresCarta({ metal: 'ouro' }).tingirPainel).toBe(false);
        expect(calcularCoresCarta({ moldura: 'propria' }).tingirPainel).toBe(true);
    });
    it('salvarGrimorio/lerGrimorio sobrevivem a storage que lança', () => {
        const ruim = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('quota'); } };
        expect(lerGrimorio(ruim)).toEqual(PADRAO_GRIMORIO);
        expect(salvarGrimorio({ energia: '#123456' }, ruim).energia).toBe('#123456');
    });
});

describe('barras vitais', () => {
    it('corDaBarra usa o padrão para escolha ausente/ inválida e cinza para id desconhecido', () => {
        expect(corDaBarra(null, 'vida')).toBe('#ff0000');
        expect(corDaBarra('x', 'mana')).toBe('#0000ff');
        expect(corDaBarra({ aura: 'roxo' }, 'aura')).toBe('#aa00ff');
        expect(corDaBarra({}, 'outra')).toBe('#888888');
    });
    it('sem escolha o texto segue branco; com escolha clara fica escuro', () => {
        expect(estiloDaBarra({}, 'chakra')).toEqual({ cor: '#00cc00', texto: '#fff' });
        expect(estiloDaBarra({ chakra: '#ffffff' }, 'chakra')).toEqual({ cor: '#ffffff', texto: '#1c140a' });
        expect(estiloDaBarra({ vida: '#000000' }, 'vida').texto).toBe('#fff');
        expect(textoSobre('#ffff00')).toBe('#1c140a');
    });
});

describe('variáveis no elemento', () => {
    it('aplica todas e limpa só as do Grimório', () => {
        const el = document.createElement('div');
        el.style.setProperty('--outra', '1px');
        aplicarVariaveisGrimorio(null, el);
        NOMES_VARIAVEIS_GRIMORIO.forEach(k => expect(el.style.getPropertyValue(k)).not.toBe(''));
        limparVariaveisGrimorio(el);
        NOMES_VARIAVEIS_GRIMORIO.forEach(k => expect(el.style.getPropertyValue(k)).toBe(''));
        expect(el.style.getPropertyValue('--outra')).toBe('1px');
    });
    it('alvo sem style não lança', () => {
        expect(() => { aplicarVariaveisGrimorio(null, {}); limparVariaveisGrimorio({}); }).not.toThrow();
    });
});
