import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { absorverGastoDoGolpe } from './absorverGasto';
import { salvarCamposPersonagem, enviarParaFeed } from './firebase-sync';

vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(), aplicarDanoDireto: vi.fn(),
}));

const vital = (atual) => ({ base: 1000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const pos = (x) => ({ posicoes: { c1: { x, y: 0, z: 0 } } });
const DS = (extra = {}) => ({ id: 'd', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 3, absorve: true }, ...extra });
const personagem = (x, extra = {}) => ({ ...pos(x), poderes: [], vida: vital(500000), mana: vital(1000), aura: vital(1000), chakra: vital(1000), corpo: vital(1000), ...extra });
const combate = { c1: { ativo: true, rodada: 1, iniciadoEm: 5 } };
let atacante;
const montar = ({ dono = {}, personagens = {}, tokensOcultos = [] } = {}) => {
    atacante = personagem(1);
    useStore.setState({ personagens: { Aliado: personagem(0, { poderes: [DS()], ...dono }), ...personagens }, cenario: { ativa: 'c1', combates: combate, tokensOcultos } });
};
const golpe = (drenos = [{ key: 'mana', valor: 5000 }], nome = 'Heroi') => absorverGastoDoGolpe(drenos, { atacante: nome, fichaAtacante: atacante });
const feed = () => enviarParaFeed.mock.calls[0][0];

beforeEach(() => { vi.clearAllMocks(); });

describe('absorverGastoDoGolpe', () => {
    it('grava so os campos na ficha do dono e anuncia no Feed', () => {
        montar();
        golpe([{ key: 'mana', valor: 5000 }, { key: 'aura', valor: 2000 }]);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aliado', { 'mana/atual': 6000, 'aura/atual': 3000, 'combate/absorveuGasto': 'c1:5:1' });
        expect(feed()).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA', texto: '🌀 Aliado absorveu 5 de Mana e 2 de Aura do golpe de Heroi (Barreira)' });
        expect(feed().textoMestre).toBeUndefined();
    });
    it('ganho menor que 1 ponto exibido: grava mas nao anuncia', () => {
        montar();
        golpe([{ key: 'mana', valor: 10 }]);
        expect(salvarCamposPersonagem).toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it.each([
        ['dono oculto', { tokensOcultos: ['Aliado'] }],
        ['atacante oculto', { tokensOcultos: ['Heroi'] }],
        ['Habilidade secreta', { dono: { poderes: [DS({ secreta: true })] } }],
    ])('segredo (%s): texto publico sem nomes, textoMestre completo', (_n, cfg) => {
        montar(cfg);
        golpe();
        expect(feed().texto).toBe('🌀 A energia do golpe foi absorvida por alguém.');
        expect(feed().textoMestre).toContain('Aliado absorveu 5 de Mana do golpe de Heroi');
        expect(salvarCamposPersonagem).toHaveBeenCalled();
    });
    it('atacante com chave sanitizada no store nao conta como outra pessoa', () => {
        montar({ personagens: { 'Dr_ Heroi': personagem(0, { poderes: [DS()] }) } });
        golpe(undefined, 'Dr. Heroi');
        expect(salvarCamposPersonagem.mock.calls.map(c => c[0])).toEqual(['Aliado']);
    });
    it('a ficha passada vale mais que a do store (posicao do atacante)', () => {
        montar({ personagens: { Heroi: personagem(50) } });
        golpe();
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it.each([[undefined], [null], [[]], ['mana']])('sem drenos (%s): nada', (d) => {
        montar();
        absorverGastoDoGolpe(d, { atacante: 'Heroi', fichaAtacante: atacante });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('sem contexto nao quebra', () => {
        montar();
        expect(() => absorverGastoDoGolpe([{ key: 'mana', valor: 5 }])).not.toThrow();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('erro ao gravar ou anunciar nunca sobe para o golpe', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        montar();
        salvarCamposPersonagem.mockImplementationOnce(() => { throw new Error('sem rede'); });
        expect(() => golpe()).not.toThrow();
        enviarParaFeed.mockImplementationOnce(() => { throw new Error('sem rede'); });
        expect(() => golpe()).not.toThrow();
        expect(erro).toHaveBeenCalled();
        erro.mockRestore();
    });
});
