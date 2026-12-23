import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { ajudarAliado, gastarAjudas, configDeAjudar, motivoNaoPodeAjudar } from './ajudar';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn() }));

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const em = (x, y, extra = {}) => ({ posicao: { x, y, cenaId: 'default' }, ...extra });
const comBonus = (alcance, extra = {}) => ficha({ passivas: [{ nome: 'Tatica', efeitos: [{ atributo: 'ajudar_bonus', propriedade: 'base', valor: alcance }] }], ...extra });
const cenario = { ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [] };

function preparar(over = {}) {
    useStore.setState({
        meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario,
        minhaFicha: ficha(em(5, 5)),
        personagens: { Aliado: ficha(em(4, 5)), Vilao: ficha(em(5, 6, { isNPC: true })) },
        ...over,
    });
}
const gastar = () => vi.fn();
const base = (over = {}) => ({ nome: 'Heroi', ficha: useStore.getState().minhaFicha, aliado: 'Aliado', alvo: 'Vilao', gastar: gastar(), ...over });

beforeEach(() => { vi.clearAllMocks(); preparar(); });
afterEach(() => { vi.restoreAllMocks(); });

describe('configDeAjudar', () => {
    it('padrao: Acao e alcance 1', () => {
        expect(configDeAjudar(ficha())).toEqual({ tipo: 'padrao', alcance: 1 });
    });
    it('com ajudar_bonus: Acao Bonus e alcance do efeito', () => {
        expect(configDeAjudar(comBonus(6))).toEqual({ tipo: 'bonus', alcance: 6 });
    });
    it('varios efeitos: o maior alcance', () => {
        const f = ficha({ passivas: [3, 8, 5].map((v, i) => ({ nome: `T${i}`, efeitos: [{ atributo: 'ajudar_bonus', propriedade: 'base', valor: v }] })) });
        expect(configDeAjudar(f).alcance).toBe(8);
    });
    it('valor 0, negativo ou lixo continua padrao', () => {
        [0, -3, 'abc'].forEach(v => expect(configDeAjudar(comBonus(v))).toEqual({ tipo: 'padrao', alcance: 1 }));
    });
});

describe('motivoNaoPodeAjudar', () => {
    it('sem inimigo mirado pede para mirar', () => {
        expect(motivoNaoPodeAjudar({ ficha: ficha(), fichaAlvo: null, alcance: 1 })).toMatch(/Mire no Mapa/);
    });
    it('imobilizado ou incapacitado nao consegue', () => {
        ['imobilizado', 'incapacitado'].forEach((id) => {
            expect(motivoNaoPodeAjudar({ ficha: ficha({ condicoes: [{ id, stacks: 1 }], ...em(5, 5) }), fichaAlvo: ficha(em(5, 6)), alcance: 1 })).toMatch(/Você não consegue se mexer/);
        });
    });
    it('a 1 quadrado com alcance 1: pode (limite exato)', () => {
        expect(motivoNaoPodeAjudar({ ficha: ficha(em(5, 5)), fichaAlvo: ficha(em(5, 6)), alcance: 1 })).toBeNull();
    });
    it('a 2 quadrados com alcance 1: longe demais, com a distancia no texto', () => {
        const m = motivoNaoPodeAjudar({ ficha: ficha(em(5, 5)), fichaAlvo: ficha(em(5, 7)), alcance: 1 });
        expect(m).toMatch(/Longe demais/);
        expect(m).toMatch(/2 quadrado/);
    });
    it('alcance bonus 6 chega a 6 e nao a 7', () => {
        expect(motivoNaoPodeAjudar({ ficha: ficha(em(0, 0)), fichaAlvo: ficha(em(6, 0)), alcance: 6 })).toBeNull();
        expect(motivoNaoPodeAjudar({ ficha: ficha(em(0, 0)), fichaAlvo: ficha(em(7, 0)), alcance: 6 })).toMatch(/Longe demais/);
    });
    it('sem posicao de um dos dois, a distancia nao e cobrada', () => {
        expect(motivoNaoPodeAjudar({ ficha: ficha(), fichaAlvo: ficha(em(50, 50)), alcance: 1 })).toBeNull();
        expect(motivoNaoPodeAjudar({ ficha: ficha(em(0, 0)), fichaAlvo: ficha(), alcance: 1 })).toBeNull();
    });
    it('em cena diferente da ativa a distancia nao e cobrada', () => {
        const outra = { posicao: { x: 50, y: 50, cenaId: 'outra' } };
        expect(motivoNaoPodeAjudar({ ficha: ficha(em(0, 0)), fichaAlvo: ficha(outra), alcance: 1 })).toBeNull();
    });
});

describe('ajudarAliado', () => {
    it('sem aliado escolhido recusa e nao gasta nada', () => {
        const p = base({ aliado: '' });
        expect(ajudarAliado(p)).toMatchObject({ ok: false, erro: expect.stringMatching(/aliado/i) });
        expect(p.gastar).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('aliado inexistente recusa', () => {
        const p = base({ aliado: 'Fantasma' });
        expect(ajudarAliado(p).ok).toBe(false);
        expect(p.gastar).not.toHaveBeenCalled();
    });
    it('sem alvo mirado ou alvo desconhecido recusa sem gastar', () => {
        [undefined, '', 'Ninguem'].forEach((alvo) => {
            const p = base({ alvo });
            const r = ajudarAliado(p);
            expect(r).toMatchObject({ ok: false, erro: expect.stringMatching(/Mire no Mapa/) });
            expect(p.gastar).not.toHaveBeenCalled();
        });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('longe demais recusa sem gastar nem gravar', () => {
        preparar({ minhaFicha: ficha(em(0, 0)) });
        const p = base();
        const r = ajudarAliado(p);
        expect(r.ok).toBe(false);
        expect(r.erro).toMatch(/Longe demais/);
        expect(p.gastar).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Acao comum: gasta padrao, grava na ficha do aliado (remoto) e avisa o Feed', () => {
        const p = base();
        expect(ajudarAliado(p)).toEqual({ ok: true });
        expect(p.gastar).toHaveBeenCalledTimes(1);
        expect(p.gastar).toHaveBeenCalledWith('padrao');
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aliado', { 'combate/ajudas': [{ de: 'Heroi', alvo: 'Vilao', restam: 2 }] });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed.mock.calls[0][0]).toMatchObject({ tipo: 'sistema', nome: 'Heroi' });
        expect(enviarParaFeed.mock.calls[0][0].texto).toMatch(/Heroi ajuda Aliado contra Vilao/);
    });
    it('ajudar_bonus: gasta Acao Bonus e alcanca de longe', () => {
        const ficha1 = comBonus(6, em(0, 0));
        preparar({ minhaFicha: ficha1, personagens: { Aliado: ficha(em(1, 0)), Vilao: ficha(em(6, 0, { isNPC: true })) } });
        const p = base({ ficha: ficha1 });
        expect(ajudarAliado(p)).toEqual({ ok: true });
        expect(p.gastar).toHaveBeenCalledWith('bonus');
    });
    it('sem Acao: confirm recusado cancela sem gastar nem gravar', () => {
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const f = ficha({ acoes: { padrao: { atual: 0 } }, ...em(5, 5) });
        preparar({ minhaFicha: f });
        const p = base({ ficha: f });
        expect(ajudarAliado(p)).toEqual({ ok: false, cancelado: true });
        expect(confirmar).toHaveBeenCalledTimes(1);
        expect(confirmar.mock.calls[0][0]).toMatch(/Sem Ação/);
        expect(p.gastar).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('sem Acao: confirm aceito ajuda mesmo assim', () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        const f = ficha({ acoes: { padrao: { atual: 0 } }, ...em(5, 5) });
        preparar({ minhaFicha: f });
        const p = base({ ficha: f });
        expect(ajudarAliado(p)).toEqual({ ok: true });
        expect(p.gastar).toHaveBeenCalledWith('padrao');
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it('com Acao disponivel o confirm nem aparece', () => {
        const confirmar = vi.spyOn(window, 'confirm');
        ajudarAliado(base());
        expect(confirmar).not.toHaveBeenCalled();
    });
    it('Acao Bonus sem Bonus mas com Acao: paga com Acao, sem confirm', () => {
        const confirmar = vi.spyOn(window, 'confirm');
        const f = comBonus(1, { acoes: { bonus: { atual: 0 } }, ...em(5, 5) });
        preparar({ minhaFicha: f });
        expect(ajudarAliado(base({ ficha: f })).ok).toBe(true);
        expect(confirmar).not.toHaveBeenCalled();
    });
    it('renova a ajuda do mesmo ajudante contra o mesmo inimigo (nao empilha)', () => {
        preparar({ personagens: { Aliado: ficha({ ...em(4, 5), combate: { ajudas: [{ de: 'Heroi', alvo: 'Vilao', restam: 1 }] } }), Vilao: ficha(em(5, 6, { isNPC: true })) } });
        ajudarAliado(base());
        expect(salvarCamposPersonagem.mock.calls[0][1]['combate/ajudas']).toEqual([{ de: 'Heroi', alvo: 'Vilao', restam: 2 }]);
    });
    it('aliado que e a propria ficha deste aparelho: grava local com debounce e nao remoto', () => {
        const helper = ficha(em(5, 5));
        const r = ajudarAliado({ nome: 'Aliado', ficha: helper, aliado: 'Heroi', alvo: 'Vilao', gastar: gastar() });
        expect(r.ok).toBe(true);
        expect(useStore.getState().minhaFicha.combate.ajudas).toEqual([{ de: 'Aliado', alvo: 'Vilao', restam: 2 }]);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('nome do aliado com caixa diferente acha a mesma ficha', () => {
        expect(ajudarAliado(base({ aliado: 'aliado' })).ok).toBe(true);
        expect(salvarCamposPersonagem.mock.calls[0][0]).toBe('aliado');
    });
});

describe('gastarAjudas', () => {
    const comAjudas = (lista) => ficha({ ...em(5, 5), combate: { ajudas: lista } });
    it('consome so as ajudas daquele alvo (gravacao propria)', () => {
        const f = comAjudas([{ de: 'Aliado', alvo: 'Vilao', restam: 2 }, { de: 'Aliado', alvo: 'Outro', restam: 2 }]);
        preparar({ minhaFicha: f });
        gastarAjudas('Heroi', f, 'Vilao');
        expect(useStore.getState().minhaFicha.combate.ajudas).toEqual([{ de: 'Aliado', alvo: 'Outro', restam: 2 }]);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('gravacao remota quando o atacante nao e a ficha local', () => {
        const f = comAjudas([{ de: 'Aliado', alvo: 'Vilao', restam: 2 }]);
        gastarAjudas('Aliado', f, 'Vilao');
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aliado', { 'combate/ajudas': [] });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('sem ajuda contra o alvo ou sem alvo nao grava nada', () => {
        const f = comAjudas([{ de: 'Aliado', alvo: 'Outro', restam: 2 }]);
        gastarAjudas('Aliado', f, 'Vilao');
        gastarAjudas('Aliado', f, '');
        gastarAjudas('Aliado', f, undefined);
        gastarAjudas('Aliado', ficha(), 'Vilao');
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('alvo com caixa diferente tambem consome', () => {
        const f = comAjudas([{ de: 'Aliado', alvo: 'Vilao', restam: 2 }]);
        gastarAjudas('Aliado', f, 'vilao');
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
});
