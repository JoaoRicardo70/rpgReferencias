// @vitest-environment node
// Premissa do services/auraTurno.js: com o SDK real, update() multi-caminho atualiza o listener (onValue) de forma SINCRONA,
// antes de a promessa resolver. Banco local falso (porta 9) e goOffline: nenhuma conexao e feita. Nunca usa services/firebase-config.
import { describe, it, expect, afterAll } from 'vitest';
import { initializeApp, deleteApp } from 'firebase/app';
import { getDatabase, ref, set, update, onValue, goOffline } from 'firebase/database';

const app = initializeApp({ databaseURL: 'http://127.0.0.1:9?ns=prova' }, 'prova-sincrono');
const db = getDatabase(app);
goOffline(db);

afterAll(async () => { await deleteApp(app); });

describe('SDK real do Realtime Database (offline): listener sincrono', () => {
    it('onValue recebe o valor de set() antes de qualquer await', () => {
        const visto = [];
        const off = onValue(ref(db, 'mesas/m1/personagens/Vilao'), (s) => visto.push(s.val()));
        set(ref(db, 'mesas/m1/personagens/Vilao'), { vida: { atual: 100 }, mana: { atual: 50 } });
        expect(visto[visto.length - 1]).toEqual({ vida: { atual: 100 }, mana: { atual: 50 } });
        off();
    });

    it('update() multi-caminho chama o listener na mesma pilha de execucao, com os campos ja aplicados', () => {
        const caminho = 'mesas/m1/personagens/Capanga';
        const visto = [];
        const off = onValue(ref(db, caminho), (s) => visto.push(s.val()));
        set(ref(db, caminho), { vida: { atual: 100 }, mana: { atual: 50, max: 80 } });
        const antes = visto.length;
        // Mesmo formato de salvarCamposPersonagem: `update(ref(db), { 'mesas/<id>/personagens/<nome>/<campo>': valor })`.
        const promessa = update(ref(db), { [`${caminho}/mana/atual`]: 20, [`${caminho}/vida/atual`]: 70 });
        // Nenhum await entre o update() e a leitura: se fosse assincrono, o listener ainda nao teria rodado.
        expect(visto.length).toBe(antes + 1);
        expect(visto[visto.length - 1]).toEqual({ vida: { atual: 70 }, mana: { atual: 20, max: 80 } });
        promessa.catch(() => {}); // offline: nunca resolve; nao ha servidor
        off();
    });

    it('um listener num campo filho tambem e chamado sincronamente e os irmaos nao mudam', () => {
        const base = 'mesas/m2/personagens/Heroi';
        set(ref(db, base), { mana: { atual: 10 }, corpo: { atual: 5 } });
        const mana = []; const corpo = [];
        const o1 = onValue(ref(db, `${base}/mana/atual`), (s) => mana.push(s.val()));
        const o2 = onValue(ref(db, `${base}/corpo/atual`), (s) => corpo.push(s.val()));
        const nCorpo = corpo.length;
        update(ref(db), { [`${base}/mana/atual`]: 99 }).catch(() => {});
        expect(mana[mana.length - 1]).toBe(99);
        expect(corpo.length).toBe(nCorpo); // campo nao tocado: sem novo disparo
        expect(corpo[corpo.length - 1]).toBe(5);
        o1(); o2();
    });

    it('null no update apaga o campo (como salvarCamposPersonagem faz com escudos)', () => {
        const base = 'mesas/m3/personagens/Vilao';
        set(ref(db, base), { escudos: [{ valor: 1 }], vida: { atual: 3 } });
        const visto = [];
        const off = onValue(ref(db, base), (s) => visto.push(s.val()));
        update(ref(db), { [`${base}/escudos`]: null }).catch(() => {});
        expect(visto[visto.length - 1]).toEqual({ vida: { atual: 3 } });
        off();
    });

    it('duas gravacoes seguidas: a segunda leitura ja enxerga a primeira (leitura fresca entre auras)', () => {
        const base = 'mesas/m4/personagens/Vilao';
        set(ref(db, base), { vida: { atual: 1000 } });
        let atual = null;
        const off = onValue(ref(db, base), (s) => { atual = s.val(); });
        update(ref(db), { [`${base}/vida/atual`]: atual.vida.atual - 100 }).catch(() => {});
        update(ref(db), { [`${base}/vida/atual`]: atual.vida.atual - 100 }).catch(() => {});
        expect(atual.vida.atual).toBe(800);
        off();
    });
});
