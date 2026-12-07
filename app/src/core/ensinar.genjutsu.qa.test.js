import { describe, it, expect } from 'vitest';
import { montarOferta, aceitarOferta, TIPO_PODER, TIPO_TECNICA } from './ensinar';
import { montarItemConcedido } from './concessaoCapacidades';
import { limparParaModelo, montarModelo } from './modelosCapacidade';
import { listarGenjutsus } from './ilusoes';

const tecnica = () => ({ id: 31, nome: 'Miragem', elemento: 'Fogo', genjutsu: { rank: 7, sentidos: ['tato'], maestria: 90 } });
const poder = () => ({ id: 2, nome: 'Máscara', categoria: 'habilidade', maestria: 80, formaAtivaId: 22, formas: [{ id: 22, nome: 'Eco', genjutsu: { rank: 3, sentidos: ['visao'] } }] });

function ensinar(item, tipo, nivel) {
    const m = montarOferta({ professor: 'Aria', tipo, item, nivel });
    const f = { ensinamentos: { [m.id]: m.oferta } };
    return aceitarOferta(f, m.oferta, 500, {});
}

describe('ensinar/dar Genjutsu de Técnica', () => {
    it.each([[40, 40], [0, 0], [100, 100], [250, 100], [-3, 0], ['', 0]])('nível %j vira maestria %j', (nivel, e) => {
        const novo = ensinar(tecnica(), TIPO_TECNICA, nivel);
        expect(novo.genjutsu).toEqual({ rank: 7, sentidos: ['tato'], maestria: e });
    });
    it('não altera o original e técnica comum não ganha genjutsu', () => {
        const t = tecnica();
        ensinar(t, TIPO_TECNICA, 10);
        expect(t.genjutsu.maestria).toBe(90);
        expect('genjutsu' in ensinar({ id: 1, nome: 'Chama' }, TIPO_TECNICA, 10)).toBe(false);
    });
    it('Dar grava a maestria do nível', () => {
        const r = montarItemConcedido({ item: tecnica(), tipo: TIPO_TECNICA, dono: 'Aria', fichaDono: {}, ficha: {}, nivel: 25, id: 9 });
        expect(r.ok).toBe(true);
        expect(r.item.genjutsu.maestria).toBe(25);
    });
    it('Forma com Genjutsu viaja com o Poder e chega desligada', () => {
        const novo = ensinar(poder(), TIPO_PODER, 50);
        expect(novo.formas[0].genjutsu).toEqual({ rank: 3, sentidos: ['visao'] });
        const [g] = listarGenjutsus({ poderes: [novo] });
        expect(g.ligado).toBe(false);
        expect(g.maestria).toBe(50);
    });
});

describe('modelos genéricos', () => {
    it('tira genjutsu.maestria sem mexer no original', () => {
        const t = tecnica();
        expect(limparParaModelo(t, TIPO_TECNICA).genjutsu).toEqual({ rank: 7, sentidos: ['tato'] });
        expect(t.genjutsu.maestria).toBe(90);
        const m = montarModelo({ item: t, tipo: TIPO_TECNICA, modelos: {} });
        expect('maestria' in m.modelo.item.genjutsu).toBe(false);
    });
    it('sem genjutsu não cria o campo; genjutsu de Forma é mantido', () => {
        expect('genjutsu' in limparParaModelo({ nome: 'Chama' }, TIPO_TECNICA)).toBe(false);
        expect(limparParaModelo(poder(), TIPO_PODER).formas[0].genjutsu.rank).toBe(3);
    });
    it('modelo dado a alguém recebe a maestria do nível', () => {
        const item = limparParaModelo(tecnica(), TIPO_TECNICA);
        const r = montarItemConcedido({ item, tipo: TIPO_TECNICA, dono: '📐 Modelo', ficha: {}, nivel: 15, id: 9, ehModelo: true });
        expect(r.item.genjutsu.maestria).toBe(15);
    });
});
