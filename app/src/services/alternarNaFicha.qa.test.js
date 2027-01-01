import { describe, it, expect, vi, afterEach } from 'vitest';
vi.mock('./firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
import { alternarPoder, alternarItem, alternarTecnica } from './alternarNaFicha';
import { FATOR_EXIBICAO_VITAIS as F } from '../core/vitals';

const base = (extra = {}) => ({ vida: { base: 10000000, atual: 5000000 }, mana: { base: 1000000, atual: 100000 }, poderes: [], inventario: [], ataquesElementais: [], ...extra });
const poder = (id, nome, extra = {}) => ({ id, nome, ativa: false, efeitos: [], efeitosPassivos: [], ...extra });
const ligar = (ficha, id, extra = {}) => alternarPoder({ ficha, id, nome: 'Natsu', updateFicha: (m) => m(ficha), ...extra });
const equipar = (ficha, id) => alternarItem({ ficha, id, nome: 'Natsu', updateFicha: (m) => m(ficha) });
const tecnica = (ficha, id) => alternarTecnica({ id, updateFicha: (m) => m(ficha) });
afterEach(() => vi.restoreAllMocks());

describe('alternarPoder', () => {
    it('requisito: sem a base não liga; com ela liga; desligar a base derruba junto', () => {
        const f = base({ poderes: [poder(1, 'Base'), poder(2, 'Avançada', { requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 1, nome: 'Base' } }] })] });
        const r = ligar(f, 2);
        expect(r.gravou).toBe(false);
        expect(r.aviso).toContain('precisa de');
        expect(f.poderes[1].ativa).toBe(false);
        ligar(f, 1); ligar(f, 2);
        expect(f.poderes.map(p => p.ativa)).toEqual([true, true]);
        const d = ligar(f, 1);
        expect(f.poderes.map(p => p.ativa)).toEqual([false, false]);
        expect(d.feed.some(e => e.texto.includes('Desligou junto') && e.texto.includes('Avançada'))).toBe(true);
    });
    it('grupo exclusivo: ligar o segundo desliga o primeiro e avisa no feed', () => {
        const f = base({ poderes: [poder(1, 'Garça', { ativa: true, grupoExclusivo: 'Posturas' }), poder(2, 'Tigre', { grupoExclusivo: 'posturas ' })] });
        const r = ligar(f, 2);
        expect(f.poderes.map(p => p.ativa)).toEqual([false, true]);
        expect(r.feed.find(e => e.texto.startsWith('🔀')).texto).toBe('🔀 Natsu trocou: desligou Garça');
    });
    it('custo na ativação: cobra uma vez ao ligar, nada ao desligar', () => {
        const f = base({ poderes: [poder(1, 'Raio', { cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 100, energia: 'mana' } })] });
        const r = ligar(f, 1);
        expect(f.mana.atual).toBe(100000 - 100 * F);
        expect(r.feed.find(e => e.texto.startsWith('🔋')).texto).toContain('consumiu 100 de mana');
        ligar(f, 1);
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.mana.atual).toBe(100000 - 100 * F);
    });
    it('custo sem energia: não liga e não gasta', () => {
        const f = base({ mana: { base: 1000000, atual: 99 * F }, poderes: [poder(1, 'Raio', { cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 100, energia: 'mana' } })] });
        const r = ligar(f, 1);
        expect(r.gravou).toBe(false);
        expect(r.aviso).toContain('sem mana');
        expect(f.poderes[0].ativa).toBe(false);
        expect(f.mana.atual).toBe(99 * F);
    });
    it('usos: ligar gasta 1, desligar não; sem usos barra; outra cena renova', () => {
        const f = base({ poderes: [poder(1, 'Golpe', { usosMax: 1, usosPor: 'cena' })] });
        ligar(f, 1, { cenaId: 'a' }); ligar(f, 1, { cenaId: 'a' });
        expect(f.combate.usosPoderes[1].n).toBe(1);
        const r = ligar(f, 1, { cenaId: 'a' });
        expect(r.gravou).toBe(false);
        expect(r.aviso).toContain('já usou todos os usos');
        expect(ligar(f, 1, { cenaId: 'b' }).gravou).toBe(true);
        expect(f.poderes[0].ativa).toBe(true);
    });
    it('recarga: ligar inicia a contagem e barra religar', () => {
        const f = base({ poderes: [poder(1, 'Golpe', { recargaTurnos: 2 })] });
        ligar(f, 1); ligar(f, 1);
        expect(f.poderes[0].recargaRestante).toBe(2);
        expect(ligar(f, 1)).toMatchObject({ gravou: false, aviso: 'Golpe em recarga: faltam 2 turnos' });
        expect(f.poderes[0].ativa).toBe(false);
    });
    it('escudo: nasce ao ligar com o valor configurado e some ao desligar', () => {
        const f = base({ poderes: [poder(1, 'Casca', { escudoAoLigar: { nome: 'Casca', valor: 500, tipo: 'escudo' } })] });
        ligar(f, 1);
        expect(f.escudos).toMatchObject([{ nome: 'Casca', valor: 500 }]);
        ligar(f, 1);
        expect(f.escudos || []).toEqual([]);
    });
    it('teste de dado que passa: liga e publica o resultado', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.99);
        const f = base({ poderes: [poder(1, 'Risco', { testeAtivar: { teste: 'puro', cd: 11 } })] });
        const r = ligar(f, 1);
        expect(f.poderes[0].ativa).toBe(true);
        expect(r.aviso).toBe('');
        expect(r.feed[0]).toMatchObject({ tipo: 'skill', total: 20, nomeTeste: 'Ligar Risco' });
    });
    it('teste de dado que falha: não liga, não cobra nem gasta uso; em combate trava até o próximo turno', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        const f = base({ iniciativa: 10, poderes: [poder(1, 'Risco', { testeAtivar: { teste: 'puro', cd: 11 }, usosMax: 2, cobrarAoAtivar: true, custoPorTurno: { modo: 'fixo', valor: 100, energia: 'mana' } })] });
        const r = ligar(f, 1);
        expect(r.gravou).toBe(true);
        expect(r.aviso).toContain('tirou 1 e precisava de 11');
        expect(f.poderes[0]).toMatchObject({ ativa: false, recargaRestante: 1 });
        expect(f.mana.atual).toBe(100000);
        expect(f.combate).toBeUndefined();
    });
    it('uso direto não liga', () => {
        const f = base({ poderes: [poder(1, 'Raio', { uso: 'direto' })] });
        expect(ligar(f, 1).aviso).toContain('uso direto');
        expect(f.poderes[0].ativa).toBe(false);
    });
});

describe('alternarItem e alternarTecnica', () => {
    const itens = () => base({ inventario: [
        { id: 1, nome: 'Faca', tipo: 'arma', equipado: true, formaAtivaId: 'x' }, { id: 2, nome: 'Espada', tipo: 'arma', equipado: false },
        { id: 3, nome: 'Couro', tipo: 'armadura', equipado: true }, { id: 4, nome: 'Placas', tipo: 'armadura', equipado: false }, { id: 5, nome: 'Anel', tipo: 'acessorio', equipado: true },
    ] });
    it('arma troca só a arma', () => {
        const f = itens();
        expect(equipar(f, 2).gravou).toBe(true);
        expect(f.inventario.map(i => i.equipado)).toEqual([false, true, true, false, true]);
    });
    it('armadura troca só a armadura; desequipar zera a forma ativa', () => {
        const f = itens();
        equipar(f, 4);
        expect(f.inventario.map(i => i.equipado)).toEqual([true, false, false, true, true]);
        equipar(f, 1);
        expect(f.inventario[0]).toMatchObject({ equipado: false, formaAtivaId: null, configAtivaId: null });
    });
    it('item quebrado não equipa', () => {
        const f = base({ inventario: [{ id: 1, nome: 'Lança', tipo: 'arma', equipado: false, durabilidade: { atual: 0, max: 10 } }] });
        const r = equipar(f, 1);
        expect(r).toMatchObject({ gravou: false });
        expect(r.aviso).toContain('está quebrado');
        expect(f.inventario[0].equipado).toBe(false);
    });
    it('técnica: prepara e guarda; sem o requisito, barra', () => {
        const f = base({ poderes: [poder(9, 'Chama Viva')], ataquesElementais: [{ id: 1, nome: 'Bola', equipado: false }, { id: 2, nome: 'Inferno', equipado: false, requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 9, nome: 'Chama Viva' } }] }] });
        expect(tecnica(f, 1).gravou).toBe(true);
        expect(f.ataquesElementais[0].equipado).toBe(true);
        tecnica(f, 1);
        expect(f.ataquesElementais[0].equipado).toBe(false);
        const r = tecnica(f, 2);
        expect(r.gravou).toBe(false);
        expect(r.aviso).toContain('precisa de');
        expect(f.ataquesElementais[1].equipado).toBe(false);
    });
});
