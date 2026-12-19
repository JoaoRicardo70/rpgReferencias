import { describe, it, expect, vi } from 'vitest';
import { CHAVE_AJUDA_3D, VERSAO_DA_AJUDA, jaViuAjuda, marcarAjudaVista, secoesDaAjuda } from './ajuda3D';
import { TECLAS_DE_MOVIMENTO } from './teclado3D';
import { teclaDaRegua } from './regua3D';
import { teclaDoPing } from './ping3D';

const falso = (inicial = {}) => {
    const d = { ...inicial };
    return { d, getItem: vi.fn(k => (k in d ? d[k] : null)), setItem: vi.fn((k, v) => { d[k] = String(v); }) };
};
const quebrado = () => ({ getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } });

describe('jaViuAjuda', () => {
    it('vazio → false', () => { expect(jaViuAjuda(falso())).toBe(false); });
    it('versão igual → true', () => { expect(jaViuAjuda(falso({ [CHAVE_AJUDA_3D]: VERSAO_DA_AJUDA }))).toBe(true); });
    it('versão antiga ou lixo → false', () => {
        expect(jaViuAjuda(falso({ [CHAVE_AJUDA_3D]: '0' }))).toBe(false);
        expect(jaViuAjuda(falso({ [CHAVE_AJUDA_3D]: '' }))).toBe(false);
        expect(jaViuAjuda(falso({ [CHAVE_AJUDA_3D]: 'true' }))).toBe(false);
    });
    it('sem armazenamento (null) → true', () => { expect(jaViuAjuda(null)).toBe(true); });
    it('armazenamento que lança → true', () => { expect(jaViuAjuda(quebrado())).toBe(true); });
    it('usa a chave certa', () => {
        const a = falso(); jaViuAjuda(a);
        expect(a.getItem).toHaveBeenCalledWith(CHAVE_AJUDA_3D);
    });
});

describe('marcarAjudaVista', () => {
    it('grava a versão e depois jaViuAjuda é true', () => {
        const a = falso(); marcarAjudaVista(a);
        expect(a.setItem).toHaveBeenCalledWith(CHAVE_AJUDA_3D, VERSAO_DA_AJUDA);
        expect(jaViuAjuda(a)).toBe(true);
    });
    it('engole erro e aceita null', () => {
        expect(() => marcarAjudaVista(quebrado())).not.toThrow();
        expect(() => marcarAjudaVista(null)).not.toThrow();
    });
    it('chave tem o prefixo rpg', () => { expect(CHAVE_AJUDA_3D.startsWith('rpg')).toBe(true); });
});

describe('secoesDaAjuda', () => {
    const teclasDe = (s) => s.flatMap(x => x.itens.flatMap(i => i.teclas));
    it('com personagem tem Câmera, Andar e voar, Ferramentas', () => {
        const s = secoesDaAjuda({ temPersonagem: true });
        expect(s).toHaveLength(3);
        expect(s.some(x => x.titulo.includes('Andar e voar'))).toBe(true);
        expect(teclasDe(s)).toEqual(expect.arrayContaining(['Livre', 'Seguir', '1ª pessoa']));
    });
    it('padrão = com personagem', () => {
        expect(secoesDaAjuda()).toEqual(secoesDaAjuda({ temPersonagem: true }));
    });
    it('sem personagem: sem Andar e voar e só "Livre" na câmera', () => {
        const s = secoesDaAjuda({ temPersonagem: false });
        expect(s.some(x => x.titulo.includes('Andar e voar'))).toBe(false);
        const cam = s.find(x => x.titulo.includes('Câmera'));
        expect(cam.itens.map(i => i.teclas.join())).toEqual(['Livre']);
        expect(teclasDe(s)).toEqual(expect.arrayContaining(['R', 'G']));
    });
    it('chaves únicas por item (React keys)', () => {
        for (const tp of [true, false]) {
            const s = secoesDaAjuda({ temPersonagem: tp });
            const ks = s.flatMap(x => x.itens.map(i => i.teclas.join('+') + i.texto));
            expect(new Set(ks).size).toBe(ks.length);
        }
    });
    it('teclas de movimento citadas existem em TECLAS_DE_MOVIMENTO com a ação certa', () => {
        const andar = secoesDaAjuda().find(x => x.titulo.includes('Andar e voar'));
        const item = (t) => andar.itens.find(i => i.teclas.includes(t));
        const codigos = { W: ['KeyW'], A: ['KeyA'], S: ['KeyS'], D: ['KeyD'], 'Espaço': ['Space'], Shift: ['ShiftLeft', 'ShiftRight'], C: ['KeyC'] };
        const acao = { W: 'frente', A: 'esquerda', S: 'tras', D: 'direita', 'Espaço': 'subir', Shift: 'descer', C: 'descer' };
        for (const [tecla, cs] of Object.entries(codigos)) {
            expect(item(tecla), tecla).toBeTruthy();
            for (const c of cs) expect(TECLAS_DE_MOVIMENTO[c], `${tecla}/${c}`).toBe(acao[tecla]);
        }
        expect(item('Espaço').texto).toMatch(/sobe/);
        expect(item('Shift').texto).toMatch(/desce/);
        expect(item('W').texto).toMatch(/setas/);
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].forEach(c => expect(TECLAS_DE_MOVIMENTO[c]).toBeTruthy());
    });
    it('todas as teclas de letra citadas são mesmo atribuídas (nenhuma tecla de movimento inventada)', () => {
        const andar = secoesDaAjuda().find(x => x.titulo.includes('Andar e voar'));
        const mencionadas = andar.itens.flatMap(i => i.teclas).filter(t => /^[A-Z]$/.test(t));
        for (const t of mencionadas) expect(TECLAS_DE_MOVIMENTO[`Key${t}`], t).toBeTruthy();
    });
    it('R e G correspondem à régua e ao ping', () => {
        const f = secoesDaAjuda().find(x => x.titulo.includes('Ferramentas'));
        const tem = (t) => f.itens.some(i => i.teclas.includes(t));
        expect(tem('R')).toBe(true); expect(tem('G')).toBe(true);
        const ev = (code) => ({ code, key: code, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, repeat: false });
        expect(teclaDaRegua(ev('KeyR'))).toBe(true);
        expect(teclaDoPing(ev('KeyG'))).toBe(true);
    });
});
