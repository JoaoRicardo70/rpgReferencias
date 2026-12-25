import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), salvarFichaSilencioso: vi.fn() }));
vi.mock('./agarrao', () => ({ avisarAgarrao: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso } from './firebase-sync';
import { avisarAgarrao } from './agarrao';
import { resolverTentativa, enviarDica, limparRestosDePrisao } from './livrar';

const tent = { id: 'liv_1', estado: 'agarrado', teste: 'forca', total: 15 };
const preso = (extra = {}) => ({ condicoes: [{ id: 'agarrado', stacks: 1, fonte: 'Vilao' }], duracaoEstados: { agarrado: 3 }, combate: { tentativaLivrar: { ...tent } }, ...extra });
const resto = () => ({ condicoes: [], combate: { tentativaLivrar: { ...tent }, dicaInstinto: { prisoes: ['agarrado:Vilao'], texto: 'x' } } });
let aviso;
const montar = (estado) => useStore.setState({ meuNome: 'Mestre', isMestre: true, minhaFicha: {}, personagens: {}, adicionarAviso: aviso, ...estado });
const meu = () => useStore.getState().minhaFicha;
beforeEach(() => { vi.clearAllMocks(); aviso = vi.fn(); });

describe('resolverTentativa', () => {
    it('outro personagem, se soltou: grava tudo de uma vez e anuncia', async () => {
        montar({ personagens: { Heroi: preso() } });
        expect(await resolverTentativa('Heroi', true)).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Heroi', { 'combate/tentativaLivrar': null, condicoes: null, duracaoEstados: null });
        expect(avisarAgarrao.mock.calls[0][0]).toContain('Heroi se livrou');
        expect(useStore.getState().personagens.Heroi.condicoes).toHaveLength(1);
    });
    it('preserva os outros estados e prazos', async () => {
        montar({ personagens: { Heroi: preso({ condicoes: [{ id: 'agarrado', stacks: 1 }, { id: 'queimado', stacks: 2 }], duracaoEstados: { agarrado: 3, queimado: 2 } }) } });
        await resolverTentativa('Heroi', true);
        expect(salvarCamposPersonagem.mock.calls[0][1]).toMatchObject({ condicoes: [{ id: 'queimado', stacks: 2 }], duracaoEstados: { queimado: 2 } });
    });
    it('continua preso: só apaga a tentativa', async () => {
        montar({ personagens: { Heroi: preso() } });
        await resolverTentativa('Heroi', false);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Heroi', { 'combate/tentativaLivrar': null });
        expect(avisarAgarrao.mock.calls[0][0]).toContain('não conseguiu');
    });
    it('a própria ficha do Mestre', async () => {
        montar({ minhaFicha: preso() });
        expect(await resolverTentativa('Mestre', true)).toBe(true);
        expect(meu().condicoes).toBeUndefined();
        expect(meu().combate.tentativaLivrar).toBeUndefined();
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('jogador não decide, nem sobre a própria', async () => {
        montar({ isMestre: false, meuNome: 'Heroi', minhaFicha: preso(), personagens: { Aliado: preso() } });
        expect(await resolverTentativa('Heroi', true)).toBe(false);
        expect(await resolverTentativa('Aliado', true)).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(avisarAgarrao).not.toHaveBeenCalled();
    });
    it('sem tentativa ou personagem inexistente: nada', async () => {
        montar({ personagens: { Heroi: preso({ combate: {} }) } });
        expect(await resolverTentativa('Heroi', true)).toBe(false);
        expect(await resolverTentativa('Goblin', true)).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('servidor recusa: não anuncia e avisa o Mestre', async () => {
        salvarCamposPersonagem.mockResolvedValueOnce(false);
        montar({ personagens: { Heroi: preso() } });
        expect(await resolverTentativa('Heroi', true)).toBe(false);
        expect(avisarAgarrao).not.toHaveBeenCalled();
        expect(aviso.mock.calls[0][1]).toBe('alerta');
    });
});

describe('enviarDica', () => {
    const f = () => preso({ combate: {} });
    it('grava na ficha do outro; vazio apaga', () => {
        montar({ personagens: { Heroi: f() } });
        expect(enviarDica('Heroi', ' gire ')).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Heroi', { 'combate/dicaInstinto': { prisoes: ['agarrado:Vilao'], texto: 'gire' } });
        enviarDica('Heroi', '');
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith('Heroi', { 'combate/dicaInstinto': null });
    });
    it('na própria ficha, inclusive sem combate', () => {
        montar({ minhaFicha: { condicoes: f().condicoes } });
        enviarDica('Mestre', 'x');
        expect(meu().combate.dicaInstinto.texto).toBe('x');
        enviarDica('Mestre', '');
        expect(meu().combate.dicaInstinto).toBeUndefined();
    });
    it('jogador e personagem inexistente: nada', () => {
        montar({ isMestre: false, personagens: { Heroi: f() } });
        expect(enviarDica('Heroi', 'x')).toBe(false);
        montar({});
        expect(enviarDica('Goblin', 'x')).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('limparRestosDePrisao', () => {
    const chamar = () => { const s = useStore.getState(); limparRestosDePrisao({ meuNome: s.meuNome, minhaFicha: s.minhaFicha, personagens: s.personagens, isMestre: s.isMestre }); };
    it('jogador limpa a própria e não a dos outros', () => {
        montar({ isMestre: false, meuNome: 'Heroi', minhaFicha: resto(), personagens: { Aliado: resto() } });
        chamar();
        expect(meu().combate).toEqual({});
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Mestre limpa a de todos, sem repetir a própria pela lista', () => {
        montar({ minhaFicha: resto(), personagens: { Mestre: resto(), Goblin: resto(), Aliado: preso() } });
        chamar();
        expect(salvarCamposPersonagem.mock.calls).toEqual([['Goblin', { 'combate/tentativaLivrar': null, 'combate/dicaInstinto': null }]]);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('nada a limpar: nenhuma gravação', () => {
        montar({ minhaFicha: preso(), personagens: { Goblin: preso(), Vazio: null, Aliado: {} } });
        chamar();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
