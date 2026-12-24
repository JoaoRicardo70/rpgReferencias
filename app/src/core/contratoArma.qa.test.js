import { describe, it, expect } from 'vitest';
import { contratoEmVigor, motivoContratoImpede, fotoDoEquipado, caminhosDoEquipado, cumprirContrato } from './contratoArma';
import { getTetoExibidoComFator } from './vitals';

const ignora = [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }];
const vital = (base, atual) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual });
const ficha = (extra = {}) => ({
    armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
    inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true }],
    poderes: [], ...extra,
});

describe('contratoEmVigor', () => {
    it('vale com arma em uso e contrato true', () => expect(contratoEmVigor(ficha())).toBe(true));
    it.each([
        ['sem acesso', { acessoArma: false }],
        ['desequipada', { equipada: false }],
        ['sem contrato', { contrato: false }],
        ['contrato como texto', { contrato: 'true' }],
    ])('não vale: %s', (_, patch) => {
        const f = ficha();
        Object.assign(f.armaEspiritual, patch);
        expect(contratoEmVigor(f)).toBe(false);
        expect(cumprirContrato(f)).toEqual([]);
        expect(f.inventario[0].equipado).toBe(true);
    });
    it('ficha nula ou sem arma espiritual', () => {
        expect(contratoEmVigor(null)).toBe(false);
        expect(contratoEmVigor({})).toBe(false);
    });
    it('Poder ligado com ignora_contrato suspende; desligado não', () => {
        const f = ficha({ poderes: [{ id: 'c', nome: 'Conversao', ativa: true, efeitos: ignora }] });
        expect(contratoEmVigor(f)).toBe(false);
        f.poderes[0].ativa = false;
        expect(contratoEmVigor(f)).toBe(true);
    });
    it('valor 0 não suspende', () => {
        const f = ficha({ poderes: [{ id: 'c', nome: 'C', ativa: true, efeitos: [{ ...ignora[0], valor: 0 }] }] });
        expect(contratoEmVigor(f)).toBe(true);
    });
    it('buff temporário com ignora_contrato suspende', () => {
        const f = ficha({ buffsTemporarios: [{ id: 'b', nome: 'B', efeitos: ignora, restantes: 1 }] });
        expect(contratoEmVigor(f)).toBe(false);
    });
});

describe('motivoContratoImpede', () => {
    it('recusa arma e artefato com armaTipo; usa o nome da arma espiritual', () => {
        const f = ficha();
        expect(motivoContratoImpede(f, { tipo: 'arma' })).toContain('contrato com Lamina');
        expect(motivoContratoImpede(f, { tipo: 'artefato', armaTipo: 'espada' })).not.toBe('');
        f.armaEspiritual.nome = '  ';
        expect(motivoContratoImpede(f, { tipo: 'arma' })).toContain('a Arma Espiritual');
    });
    it.each([['armadura'], ['acessorio'], ['consumivel']])('não afeta %s', (tipo) => {
        expect(motivoContratoImpede(ficha(), { tipo })).toBe('');
    });
    it('não afeta artefato sem armaTipo, nem item nulo', () => {
        expect(motivoContratoImpede(ficha(), { tipo: 'artefato', armaTipo: '  ' })).toBe('');
        expect(motivoContratoImpede(ficha(), null)).toBe('');
    });
});

describe('cumprirContrato e caminhos', () => {
    it('tira só as armas, limpa forma/config e devolve os nomes', () => {
        const f = ficha({
            inventario: [
                { id: 1, tipo: 'arma', nome: 'Espada', equipado: true, formaAtivaId: 'x', configAtivaId: 'y' },
                { id: 2, tipo: 'artefato', armaTipo: 'arco', equipado: true },
                { id: 3, tipo: 'armadura', equipado: true },
                { id: 4, tipo: 'acessorio', equipado: true },
                { id: 5, tipo: 'artefato', equipado: true },
            ],
        });
        const foto = fotoDoEquipado(f);
        expect(cumprirContrato(f)).toEqual(['Espada', 'Arma']);
        expect(f.inventario.map(i => i.equipado)).toEqual([false, false, true, true, true]);
        expect(f.inventario[0].formaAtivaId).toBeNull();
        expect(caminhosDoEquipado(foto, f)).toEqual([
            'inventario/0/equipado', 'inventario/0/formaAtivaId', 'inventario/0/configAtivaId',
            'inventario/1/equipado', 'inventario/1/formaAtivaId', 'inventario/1/configAtivaId',
        ]);
    });
    it('sem mudança não há caminhos; inventário ausente não quebra', () => {
        const f = ficha();
        expect(caminhosDoEquipado(fotoDoEquipado(f), f)).toEqual([]);
        expect(fotoDoEquipado({})).toEqual([]);
        expect(cumprirContrato({})).toEqual([]);
    });
    it('vitais ao guardar arma que aumentava o máximo: a energia não passa do novo teto', () => {
        const f = ficha({
            vida: vital(1000000, 0), mana: vital(100000000, 0), aura: vital(100000000, 0), chakra: vital(100000000, 0), corpo: vital(100000000, 0),
            inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true, efeitos: [{ atributo: 'mana', propriedade: 'mformas', valor: 3 }], efeitosPassivos: [] }],
        });
        const antes = getTetoExibidoComFator('mana', f);
        f.mana.atual = antes;
        cumprirContrato(f);
        const depois = getTetoExibidoComFator('mana', f);
        expect(depois).toBeLessThan(antes);
        expect(f.mana.atual).toBeLessThanOrEqual(depois);
        expect(f.mana.atual).toBeGreaterThan(0);
    });
});
