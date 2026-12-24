import { describe, it, expect, vi } from 'vitest';
import { aplicarInicioDeTurno } from './MapaFormContext';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

const F = 1000;
const energia = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const ignora = [{ atributo: 'ignora_contrato', propriedade: 'base', valor: 1 }];
const ficha = (restantes, extra = {}) => ({
    iniciativa: 10, vida: energia(F), mana: energia(F), aura: energia(F), chakra: energia(F), corpo: energia(F),
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    combate: { fadigaTurnos: 0 }, poderes: [], ataquesElementais: [], passivas: [],
    armaEspiritual: { nome: 'Lamina', contrato: true, acessoArma: true, equipada: true },
    inventario: [{ id: 1, tipo: 'arma', nome: 'Espada', equipado: true }],
    buffsTemporarios: [{ id: 'b', nome: 'Conversao', efeitos: ignora, restantes }],
    ...extra,
});

describe('aplicarInicioDeTurno e o contrato', () => {
    it('buff que acaba no turno tira a arma comum, avisa e entra nos caminhos', () => {
        const f = ficha(1);
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.buffsTemporarios).toHaveLength(0);
        expect(f.inventario[0].equipado).toBe(false);
        expect(r.gatilhos.caminhos).toContain('inventario/0/equipado');
        expect(r.gatilhos.textos.join(' ')).toContain('guardou Espada');
    });
    it('buff que ainda dura não mexe na arma', () => {
        const f = ficha(3);
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.inventario[0].equipado).toBe(true);
        expect(r.gatilhos.caminhos.filter(c => c.startsWith('inventario'))).toEqual([]);
    });
    it('Poder que ignora desligado por falta de energia: a arma sai e entra nos caminhos', () => {
        const f = ficha(0, {
            buffsTemporarios: [],
            poderes: [{ id: 'c', nome: 'Conversao', ativa: true, efeitos: ignora, custoPorTurno: { modo: 'fixo', valor: 999999, energia: 'mana' } }],
        });
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.inventario[0].equipado).toBe(false);
        expect(r.gatilhos.caminhos).toContain('inventario/0/equipado');
    });
});
