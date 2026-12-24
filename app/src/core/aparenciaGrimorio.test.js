import { describe, it, expect } from 'vitest';
import {
    contraste, garantirContraste, normalizarGrimorio, lerGrimorio, salvarGrimorio, variaveisDoGrimorio, aplicarVariaveisGrimorio,
    limparVariaveisGrimorio, normalizarCarta, cartaPersonalizada, calcularCoresCarta, corDaBarra, estiloDaBarra, textoSobre,
    PADRAO_GRIMORIO, CORES_BARRAS_PADRAO, CHAVE_GRIMORIO, PAGINAS_GRIMORIO, ENERGIAS_GRIMORIO
} from './aparenciaGrimorio';
import { aplicarTemaNoBody } from './temasApp';

const storage = (dados = {}) => ({ getItem: k => (k in dados ? dados[k] : null), setItem: (k, v) => { dados[k] = v; }, dados });

describe('proteção de contraste', () => {
    it('não mexe numa cor que já se destaca', () => {
        expect(garantirContraste('#ffffff', '#000000', 4.5)).toBe('#ffffff');
    });
    it('clareia uma cor escura sobre fundo escuro até o mínimo, mantendo o tom', () => {
        const nova = garantirContraste('#26105a', '#0e031f', 2.6, 'clarear');
        expect(contraste(nova, '#0e031f')).toBeGreaterThanOrEqual(2.6);
        expect(nova).not.toBe('#26105a');
    });
    it('escurece sobre fundo claro', () => {
        const nova = garantirContraste('#f5efe3', '#eadcc0', 3);
        expect(contraste(nova, '#eadcc0')).toBeGreaterThanOrEqual(3);
    });
    it('ignora valores que não são cores', () => {
        expect(garantirContraste('roxo', '#000000', 3)).toBe('roxo');
    });
});

describe('preferência do Grimório', () => {
    it('lê o padrão quando não há nada salvo ou o salvo é inválido', () => {
        expect(lerGrimorio(storage())).toEqual(PADRAO_GRIMORIO);
        expect(lerGrimorio(storage({ [CHAVE_GRIMORIO]: '{quebrado' }))).toEqual(PADRAO_GRIMORIO);
        expect(normalizarGrimorio({ energia: 'azul', pagina: '#121a2b' })).toEqual({ energia: PADRAO_GRIMORIO.energia, pagina: '#121a2b' });
    });
    it('salva e lê de volta', () => {
        const s = storage();
        salvarGrimorio({ energia: '#6b4fd8', pagina: '#121a2b' }, s);
        expect(lerGrimorio(s)).toEqual({ energia: '#6b4fd8', pagina: '#121a2b' });
    });
    it('cor livre clara para a página é escurecida até a letra clara ficar legível', () => {
        const { pagina } = normalizarGrimorio({ pagina: '#EADCC0' });
        expect(contraste('#ede4d6', pagina)).toBeGreaterThanOrEqual(7);
        const v = variaveisDoGrimorio({ energia: '#F5EFE3', pagina: '#EADCC0' });
        expect(contraste(v['--cor-primaria'], v['--grim-pagina'])).toBeGreaterThanOrEqual(3.2);
    });
    it('toda página da paleta fica legível: tinta na página, letra clara no fundo, destaque na página', () => {
        PAGINAS_GRIMORIO.forEach(p => ENERGIAS_GRIMORIO.forEach(e => {
            const v = variaveisDoGrimorio({ energia: e.cor, pagina: p.cor });
            expect(contraste(v['--grim-tinta'], p.cor)).toBeGreaterThanOrEqual(7);
            expect(contraste(v['--grim-tinta-fundo'], v['--grim-fundo'])).toBeGreaterThanOrEqual(7);
            expect(contraste(v['--cor-primaria'], p.cor)).toBeGreaterThanOrEqual(3.2);
            expect(contraste(v['--grim-energia-fundo'], v['--grim-fundo'])).toBeGreaterThanOrEqual(3.2);
        }));
    });
    it('aplica só com o estilo Grimório e limpa ao trocar de estilo', () => {
        const body = document.createElement('div');
        aplicarTemaNoBody('theme-grimorio', body);
        expect(body.classList.contains('theme-grimorio')).toBe(true);
        expect(body.style.getPropertyValue('--grim-pagina')).toBeTruthy();
        aplicarTemaNoBody('theme-medieval', body);
        expect(body.style.getPropertyValue('--grim-pagina')).toBe('');
        aplicarVariaveisGrimorio(PADRAO_GRIMORIO, body);
        limparVariaveisGrimorio(body);
        expect(body.style.getPropertyValue('--grim-energia')).toBe('');
    });
});

describe('cores da carta', () => {
    it('sem escolha a carta fica como veio', () => {
        expect(normalizarCarta(undefined)).toMatchObject({ moldura: 'classica', metal: 'prata', estrelas: 'metal' });
        expect(cartaPersonalizada(undefined)).toBe(false);
        expect(cartaPersonalizada({ metal: 'ouro' })).toBe(true);
    });
    it('cor própria tinge o painel; prata padrão não brilha a menos', () => {
        const c = calcularCoresCarta({ moldura: 'propria', corPropria: '#d9534f' });
        expect(c.tingirPainel).toBe(true);
        expect(c.corPainel).toBe('#d9534f');
        expect(c.metalBrilho).toBe('#ffffff');
    });
    it('ônix limita o brilho para não estourar em branco', () => {
        const c = calcularCoresCarta({ metal: 'onix' });
        expect(c.metalBrilho).not.toBe('#ffffff');
    });
    it('estrelas escuras sobre moldura escura são clareadas e avisadas', () => {
        const c = calcularCoresCarta({ moldura: 'propria', corPropria: '#22084a', estrelas: 'propria', estrelaLivre: '#26105a' });
        expect(c.estrelaAjustada).toBe(true);
        expect(c.corEstrela).not.toBe('#26105a');
    });
    it('valores estranhos voltam ao padrão', () => {
        expect(normalizarCarta({ moldura: 'x', metal: 'platina', estrelas: 'neon', corPropria: 'vermelho' }))
            .toMatchObject({ moldura: 'classica', metal: 'prata', estrelas: 'metal', corPropria: '#7B3FE4' });
    });
});

describe('cores das barras', () => {
    it('sem escolha usa as cores de sempre com texto branco', () => {
        expect(corDaBarra(null, 'mana')).toBe(CORES_BARRAS_PADRAO.mana);
        expect(estiloDaBarra(undefined, 'corpo')).toEqual({ cor: '#000000', texto: '#fff' });
    });
    it('cor escolhida ganha texto legível', () => {
        expect(estiloDaBarra({ vida: '#f39a1e' }, 'vida')).toEqual({ cor: '#f39a1e', texto: '#1c140a' });
        expect(textoSobre('#2f5bff')).toBe('#fff');
    });
    it('ignora cor inválida', () => {
        expect(corDaBarra({ aura: 'roxo' }, 'aura')).toBe(CORES_BARRAS_PADRAO.aura);
    });
});
