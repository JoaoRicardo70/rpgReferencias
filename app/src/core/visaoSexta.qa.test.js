import { describe, it, expect } from 'vitest';
import {
    DECLARACAO_OLHAR_TELA, NOME_OLHAR_TELA, ficaForaDaFoto, escalaDaFoto, separarDataUrl, parteDeImagem,
    legendaDasFotos, adicionarImagensAoPedido, nomeDaAba, LARGURA_MAX_FOTO,
} from './visaoSexta';

const IMG = { mimeType: 'image/jpeg', data: 'AAAAAAAAAAAAAAAAAAAA', rotulo: 'tela do app' };

describe('DECLARACAO_OLHAR_TELA', () => {
    it('tem nome, descrição e parâmetros', () => {
        expect(DECLARACAO_OLHAR_TELA.name).toBe('olhar_a_tela');
        expect(NOME_OLHAR_TELA).toBe('olhar_a_tela');
        expect(DECLARACAO_OLHAR_TELA.description.length).toBeGreaterThan(20);
        expect(DECLARACAO_OLHAR_TELA.parameters.type).toBe('OBJECT');
        expect(DECLARACAO_OLHAR_TELA.parameters.properties.motivo.type).toBe('STRING');
    });
});

describe('ficaForaDaFoto', () => {
    const el = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
    it('exclui gaveta, botão e data-sem-captura', () => {
        expect(ficaForaDaFoto(el('<div class="sexta-gaveta"></div>'))).toBe(true);
        expect(ficaForaDaFoto(el('<button class="sexta-gaveta-botao"></button>'))).toBe(true);
        expect(ficaForaDaFoto(el('<div data-sem-captura></div>'))).toBe(true);
    });
    it('não exclui elementos comuns', () => {
        expect(ficaForaDaFoto(el('<div class="outra"></div>'))).toBe(false);
        expect(ficaForaDaFoto(el('<div class="sexta-gaveta-x"></div>'))).toBe(false);
    });
    it('nós que não são elementos / nulos / sem matches => false', () => {
        expect(ficaForaDaFoto(null)).toBe(false);
        expect(ficaForaDaFoto(undefined)).toBe(false);
        expect(ficaForaDaFoto(document.createTextNode('x'))).toBe(false);
        expect(ficaForaDaFoto({ nodeType: 1 })).toBe(false);
    });
    it('matches que lança não derruba', () => {
        expect(ficaForaDaFoto({ nodeType: 1, matches: () => { throw new Error('x'); } })).toBe(false);
    });
});

describe('escalaDaFoto', () => {
    it('nunca aumenta; reduz proporcional', () => {
        expect(escalaDaFoto(800)).toBe(1);
        expect(escalaDaFoto(LARGURA_MAX_FOTO)).toBe(1);
        expect(escalaDaFoto(2560)).toBe(0.5);
        expect(escalaDaFoto(2000, 1000)).toBe(0.5);
    });
    it('largura inválida => 1', () => {
        [0, -5, NaN, undefined, 'abc', null].forEach(v => expect(escalaDaFoto(v)).toBe(1));
    });
});

describe('separarDataUrl', () => {
    it('separa mime e dados', () => {
        expect(separarDataUrl('data:image/jpeg;base64,AAAAAAAAAAAAAAAAAAAA')).toEqual({ mimeType: 'image/jpeg', data: 'AAAAAAAAAAAAAAAAAAAA' });
        expect(separarDataUrl('data:IMAGE/PNG;base64,AAAAAAAAAAAAAAAAAAAA').mimeType).toBe('image/png');
        expect(separarDataUrl('data:image/svg+xml;base64,AAAAAAAAAAAAAAAAAAAA').mimeType).toBe('image/svg+xml');
    });
    it('rejeita inválidos, não-imagem, curtos demais', () => {
        [null, undefined, '', 'abc', 'data:text/plain;base64,AAAAAAAAAAAAAAAAAAAA', 'data:image/png;base64,', 'data:image/png;base64,AAAA',
            'data:image/png,AAAAAAAAAAAAAAAAAAAA', 123].forEach(v => expect(separarDataUrl(v)).toBeNull());
    });
});

describe('parteDeImagem', () => {
    it('monta inlineData', () => {
        expect(parteDeImagem(IMG)).toEqual({ inlineData: { mimeType: 'image/jpeg', data: IMG.data } });
    });
    it('null para incompletos', () => {
        [null, undefined, {}, { data: 'x' }, { mimeType: 'image/png' }].forEach(v => expect(parteDeImagem(v)).toBeNull());
    });
});

describe('legendaDasFotos', () => {
    it('lista as fotos numeradas e a aba', () => {
        const l = legendaDasFotos([IMG, { ...IMG, rotulo: 'cena do Mapa 3D' }], 'Grimório');
        expect(l).toContain('(aba: Grimório)');
        expect(l).toContain('1) tela do app; 2) cena do Mapa 3D');
    });
    it('sem aba omite; sem rótulo usa "tela"; vazio => ""', () => {
        expect(legendaDasFotos([{ data: 'x' }])).toBe('[Tela de quem fala: 1) tela. É o que a pessoa está vendo agora.]');
        expect(legendaDasFotos([])).toBe('');
        expect(legendaDasFotos(null)).toBe('');
        expect(legendaDasFotos([{ rotulo: 'a' }])).toBe('');
    });
});

describe('adicionarImagensAoPedido', () => {
    it('acrescenta legenda + imagem na última mensagem do usuário sem mutar o original', () => {
        const orig = [{ role: 'model', parts: [{ text: 'a' }] }, { role: 'user', parts: [{ text: 'oi' }] }];
        const copia = JSON.parse(JSON.stringify(orig));
        const r = adicionarImagensAoPedido(orig, [IMG], 'Mapa');
        expect(orig).toEqual(copia);
        expect(r).toHaveLength(2);
        expect(r[1].parts).toHaveLength(3);
        expect(r[1].parts[0]).toEqual({ text: 'oi' });
        expect(r[1].parts[1].text).toContain('aba: Mapa');
        expect(r[1].parts[2].inlineData.data).toBe(IMG.data);
        expect(r[1]).not.toBe(orig[1]);
        expect(r[1].parts[0]).not.toBe(orig[1].parts[0]);
    });
    it('última mensagem do modelo => cria um turno de usuário', () => {
        const r = adicionarImagensAoPedido([{ role: 'model', parts: [{ text: 'a' }] }], [IMG]);
        expect(r).toHaveLength(2);
        expect(r[1].role).toBe('user');
        expect(r[1].parts[1].inlineData).toBeTruthy();
    });
    it('sem imagens válidas devolve só a cópia', () => {
        const orig = [{ role: 'user', parts: [{ text: 'oi' }] }];
        const r = adicionarImagensAoPedido(orig, [{ rotulo: 'x' }]);
        expect(r).toEqual(orig);
        expect(r).not.toBe(orig);
        expect(adicionarImagensAoPedido(orig, null)).toEqual(orig);
    });
    it('contents nulo/vazio não lança', () => {
        expect(adicionarImagensAoPedido(null, [])).toEqual([]);
        expect(adicionarImagensAoPedido(undefined, [IMG])).toHaveLength(1);
    });
});

describe('nomeDaAba', () => {
    const destinos = { grimorio: { aba: 'aba-grimorio', rotulo: 'Grimório' }, ficha: { aba: 'aba-Ficha Def', rotulo: 'Ficha', paginaFicha: 1 }, ficha2: { aba: 'aba-Ficha Def', rotulo: 'Ficha geral' } };
    it('usa o rótulo do destino', () => {
        expect(nomeDaAba('aba-grimorio', destinos)).toBe('Grimório');
    });
    it('ignora destinos de página da ficha', () => {
        expect(nomeDaAba('aba-Ficha Def', destinos)).toBe('Ficha geral');
    });
    it('sem destino: tira o prefixo aba-', () => {
        expect(nomeDaAba('aba-mapa', destinos)).toBe('mapa');
        expect(nomeDaAba('aba-mapa')).toBe('mapa');
        expect(nomeDaAba('aba-mapa', null)).toBe('mapa');
    });
    it('vazio => ""', () => {
        expect(nomeDaAba('', destinos)).toBe('');
        expect(nomeDaAba(null)).toBe('');
        expect(nomeDaAba(undefined)).toBe('');
    });
});
